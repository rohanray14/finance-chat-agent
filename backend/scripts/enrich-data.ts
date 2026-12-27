/**
 * Enrich the existing 200 students with realistic payment data.
 *
 * What this does:
 * - Upgrades some paid installments' payments to "in_the_bank" (confirmed)
 * - Adds reference IDs to payments that don't have them
 * - Adds received_at dates that make sense relative to due dates
 * - Creates a few more installments for students who only have 1
 * - Ensures a good mix: ~40% fully paid, ~25% partially paid, ~20% overdue, ~15% all upcoming
 * - Adds overdue_tracking entries (reminder counts, promises, notes) for some overdue families
 */

import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.join(__dirname, "../../data/finance.db");
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Helpers
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomDate(start: Date, end: Date): string {
  const d = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  return d.toISOString().split("T")[0];
}

function generateUTR(): string {
  // Realistic Indian UTR format: 16-digit alphanumeric
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const bank = randomChoice(["UTIB", "HDFC", "ICIC", "SBIN", "BARB", "KKBK", "PUNB"]);
  let rest = "";
  for (let i = 0; i < 12; i++) rest += chars[randomInt(0, chars.length - 1)];
  return bank + rest;
}

function generateRazorpayId(): string {
  return "pay_" + Math.random().toString(36).substring(2, 16);
}

function generateStripeId(): string {
  return "pi_" + Math.random().toString(36).substring(2, 26);
}

const sources = ["neft", "razorpay", "stripe", "payglocal", "neft", "neft", "razorpay"]; // weighted toward neft

// ── Step 1: Upgrade payment confirmations ──
// Move ~60% of screenshot_only → seen_by_gateway or in_the_bank
// Move ~70% of seen_by_gateway → in_the_bank

console.log("Step 1: Upgrading payment confirmations...");

const screenshotPayments = db.prepare(
  "SELECT id FROM payments WHERE confirmation = 'screenshot_only'"
).all() as Array<{ id: number }>;

for (const p of screenshotPayments) {
  const roll = Math.random();
  if (roll < 0.35) {
    db.prepare("UPDATE payments SET confirmation = 'in_the_bank' WHERE id = ?").run(p.id);
  } else if (roll < 0.6) {
    db.prepare("UPDATE payments SET confirmation = 'seen_by_gateway' WHERE id = ?").run(p.id);
  }
  // else stays screenshot_only
}

const gatewayPayments = db.prepare(
  "SELECT id FROM payments WHERE confirmation = 'seen_by_gateway'"
).all() as Array<{ id: number }>;

for (const p of gatewayPayments) {
  if (Math.random() < 0.7) {
    db.prepare("UPDATE payments SET confirmation = 'in_the_bank' WHERE id = ?").run(p.id);
  }
}

// ── Step 2: Add reference IDs to payments missing them ──

console.log("Step 2: Adding reference IDs...");

const noRefPayments = db.prepare(
  "SELECT id, source FROM payments WHERE reference_id IS NULL OR reference_id = ''"
).all() as Array<{ id: number; source: string }>;

for (const p of noRefPayments) {
  if (Math.random() < 0.85) { // 85% get a reference
    let ref: string;
    if (p.source === "razorpay") {
      ref = generateRazorpayId();
    } else if (p.source === "stripe") {
      ref = generateStripeId();
    } else {
      ref = generateUTR();
    }
    db.prepare("UPDATE payments SET reference_id = ? WHERE id = ?").run(ref, p.id);
  }
}

// ── Step 3: Fix received_at dates ──
// Payments should be received around or before the due date

console.log("Step 3: Fixing payment dates...");

const paymentsWithDues = db.prepare(`
  SELECT p.id, p.received_at, i.due_date, p.confirmation
  FROM payments p
  JOIN installments i ON p.installment_id = i.id
`).all() as Array<{ id: number; received_at: string; due_date: string; confirmation: string }>;

for (const p of paymentsWithDues) {
  const due = new Date(p.due_date);
  let received: Date;

  if (p.confirmation === "in_the_bank") {
    // Paid on time or slightly early/late
    const offset = randomInt(-30, 10); // days before/after due
    received = new Date(due.getTime() + offset * 86400000);
  } else if (p.confirmation === "seen_by_gateway") {
    // Recent — within last 2 weeks
    const daysAgo = randomInt(1, 14);
    received = new Date(Date.now() - daysAgo * 86400000);
  } else {
    // screenshot_only — very recent
    const daysAgo = randomInt(0, 7);
    received = new Date(Date.now() - daysAgo * 86400000);
  }

  // Don't set future dates
  if (received > new Date()) received = new Date();

  db.prepare("UPDATE payments SET received_at = ? WHERE id = ?")
    .run(received.toISOString(), p.id);
}

// ── Step 4: Add more installments for students with only 1 ──

console.log("Step 4: Adding installments for single-installment students...");

const singleInstStudents = db.prepare(`
  SELECT fp.id as fee_plan_id, fp.total_paise, fp.currency, fp.student_id,
         COUNT(i.id) as inst_count
  FROM fee_plans fp
  JOIN installments i ON i.fee_plan_id = fp.id
  GROUP BY fp.id
  HAVING inst_count = 1
`).all() as Array<{
  fee_plan_id: number;
  total_paise: number;
  currency: string;
  student_id: number;
  inst_count: number;
}>;

const today = new Date();

for (const fp of singleInstStudents) {
  if (Math.random() < 0.6) continue; // 40% get extra installments

  const numNew = randomInt(1, 3); // add 1-3 more
  const totalInst = 1 + numNew;
  const perInst = Math.floor(fp.total_paise / totalInst);

  // Update existing installment amount
  const existing = db.prepare(
    "SELECT id, due_date, status FROM installments WHERE fee_plan_id = ?"
  ).get(fp.fee_plan_id) as { id: number; due_date: string; status: string };

  db.prepare("UPDATE installments SET amount_paise = ? WHERE id = ?")
    .run(perInst, existing.id);

  // Also update the matched payment amount if any
  db.prepare("UPDATE payments SET amount_paise = ? WHERE installment_id = ?")
    .run(perInst, existing.id);

  const baseDate = new Date(existing.due_date);

  for (let n = 0; n < numNew; n++) {
    const monthsLater = (n + 1) * randomInt(2, 4); // 2-4 months apart
    const dueDate = new Date(baseDate);
    dueDate.setMonth(dueDate.getMonth() + monthsLater);
    const dueDateStr = dueDate.toISOString().split("T")[0];

    // Determine status based on due date
    const isPast = dueDate < today;
    let status: string;
    const roll = Math.random();

    if (isPast) {
      status = roll < 0.6 ? "paid" : "unpaid"; // 60% paid if past due
    } else {
      status = roll < 0.2 ? "paid" : "unpaid"; // 20% paid early if future
    }

    const instResult = db.prepare(
      "INSERT INTO installments (fee_plan_id, number, amount_paise, due_date, status) VALUES (?, ?, ?, ?, ?)"
    ).run(fp.fee_plan_id, n + 2, perInst, dueDateStr, status);

    // Create payment for paid installments
    if (status === "paid") {
      const payer = db.prepare(
        "SELECT name FROM parents WHERE student_id = ? AND is_payer = 1"
      ).get(fp.student_id) as { name: string } | undefined;

      const source = randomChoice(sources);
      const confirmation = randomChoice(["in_the_bank", "in_the_bank", "in_the_bank", "seen_by_gateway"]);
      const offset = randomInt(-15, 5);
      const receivedDate = new Date(dueDate.getTime() + offset * 86400000);
      if (receivedDate > today) receivedDate.setTime(today.getTime() - randomInt(1, 30) * 86400000);

      let ref: string | null = null;
      if (Math.random() < 0.85) {
        ref = source === "razorpay" ? generateRazorpayId()
            : source === "stripe" ? generateStripeId()
            : generateUTR();
      }

      db.prepare(`
        INSERT INTO payments (amount_paise, currency, payer_name, source, confirmation, reference_id, installment_id, match_method, match_reason, received_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'auto_known_payer', 'Matched by payer record', ?)
      `).run(
        perInst, fp.currency, payer?.name || null, source, confirmation,
        ref, instResult.lastInsertRowid, receivedDate.toISOString()
      );
    }
  }
}

// ── Step 5: Add overdue_tracking entries ──

console.log("Step 5: Adding overdue tracking data...");

const overdueInstallments = db.prepare(`
  SELECT i.id as installment_id, fp.student_id, i.due_date
  FROM installments i
  JOIN fee_plans fp ON fp.id = i.fee_plan_id
  WHERE i.status = 'unpaid' AND i.due_date < date('now')
`).all() as Array<{ installment_id: number; student_id: number; due_date: string }>;

const noteExamples = [
  "Called, no answer",
  "Spoke to mother, says will pay next week",
  "Father travelling, asked to follow up in 2 weeks",
  "Email sent, no reply yet",
  "WhatsApp message delivered, not read",
  "Parent requested extension until end of month",
  "Partial payment discussed, waiting for confirmation",
  "School receptionist relayed message",
  "Parent visited office, promised payment by Friday",
  "SMS reminder sent",
];

// Check if overdue_tracking table exists
const hasOverdueTable = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' AND name='overdue_tracking'"
).get();

if (hasOverdueTable) {
  for (const od of overdueInstallments) {
    if (Math.random() < 0.4) continue; // 60% get tracking

    const daysOverdue = Math.floor((today.getTime() - new Date(od.due_date).getTime()) / 86400000);
    const reminderCount = daysOverdue > 90 ? randomInt(3, 6) : daysOverdue > 30 ? randomInt(1, 3) : randomInt(0, 1);

    // Some have promises
    const hasPromise = Math.random() < 0.3;
    const promiseDate = hasPromise
      ? new Date(today.getTime() + randomInt(3, 30) * 86400000).toISOString().split("T")[0]
      : null;

    const note = randomChoice(noteExamples);

    const existing = db.prepare(
      "SELECT id FROM overdue_tracking WHERE student_id = ?"
    ).get(od.student_id);

    if (!existing) {
      db.prepare(`
        INSERT INTO overdue_tracking (student_id, reminder_count, last_reminder_at, promise_date, notes)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        od.student_id,
        reminderCount,
        reminderCount > 0
          ? new Date(today.getTime() - randomInt(1, 14) * 86400000).toISOString()
          : null,
        promiseDate,
        note
      );
    }
  }
}

// ── Step 6: Add payer_name to payments missing them ──

console.log("Step 6: Filling in payer names...");

const noPayer = db.prepare(`
  SELECT p.id, i.fee_plan_id
  FROM payments p
  JOIN installments i ON p.installment_id = i.id
  WHERE p.payer_name IS NULL OR p.payer_name = ''
`).all() as Array<{ id: number; fee_plan_id: number }>;

for (const p of noPayer) {
  const fp = db.prepare("SELECT student_id FROM fee_plans WHERE id = ?").get(p.fee_plan_id) as { student_id: number } | undefined;
  if (!fp) continue;

  const parent = db.prepare(
    "SELECT name FROM parents WHERE student_id = ? AND is_payer = 1"
  ).get(fp.student_id) as { name: string } | undefined;

  if (parent) {
    db.prepare("UPDATE payments SET payer_name = ? WHERE id = ?").run(parent.name, p.id);
  }
}

// ── Summary ──

const finalStats = {
  installments: db.prepare("SELECT status, COUNT(*) as c FROM installments GROUP BY status").all(),
  payments: db.prepare("SELECT confirmation, COUNT(*) as c FROM payments GROUP BY confirmation").all(),
  totalInstallments: (db.prepare("SELECT COUNT(*) as c FROM installments").get() as { c: number }).c,
  totalPayments: (db.prepare("SELECT COUNT(*) as c FROM payments").get() as { c: number }).c,
  overdueTracking: hasOverdueTable
    ? (db.prepare("SELECT COUNT(*) as c FROM overdue_tracking").get() as { c: number }).c
    : 0,
};

console.log("\n✓ Data enrichment complete!");
console.log(`  Installments: ${finalStats.totalInstallments}`);
console.log(`  Payments: ${finalStats.totalPayments}`);
console.log(`  Overdue tracking entries: ${finalStats.overdueTracking}`);
console.log(`  Installment breakdown:`, finalStats.installments);
console.log(`  Payment confirmation breakdown:`, finalStats.payments);

db.close();
