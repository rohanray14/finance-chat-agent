/**
 * Import data from ENGG 119 project CSVs into our SQLite database.
 *
 * Maps:
 *   students.csv      → students + parents
 *   enrollments.csv   → fee_plans
 *   installments.csv  → installments
 *   payments_in.csv   → payments
 *   tracker.csv       → payment → installment matching
 *
 * Run: npx tsx scripts/import-engg119.ts
 */

import fs from "fs";
import path from "path";
import db from "../src/db/connection";

const DATA_DIR = path.join(__dirname, "../../../ENGG 119 - Final Project/data");

// Simple CSV parser (handles quoted fields with commas and escaped quotes)
function parseCSV(filePath: string): Record<string, string>[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  const headers = parseCSVLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => (row[h] = values[i] || ""));
    return row;
  });
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

// Map source values
function mapSource(source: string, method: string): string {
  if (method === "razorpay") return "razorpay";
  if (method === "payglocal") return "payglocal";
  if (method === "stripe") return "stripe";
  if (method === "neft") return "neft";
  if (method === "cash") return "cash";
  if (source === "bank") return "neft";
  if (source === "gateway") return "stripe";
  return "neft";
}

// Map confirmation values
function mapConfirmation(confirmation: string): string {
  if (confirmation === "in_the_bank") return "in_the_bank";
  if (confirmation === "seen_by_gateway") return "seen_by_gateway";
  if (confirmation === "screenshot_only") return "screenshot_only";
  return "screenshot_only";
}

console.log("Starting import from ENGG 119 data...\n");

// Clear existing data
db.pragma("foreign_keys = OFF");
db.exec("DELETE FROM audit_log");
db.exec("DELETE FROM chat_messages");
db.exec("DELETE FROM reminders");
db.exec("DELETE FROM overdue_notes");
db.exec("DELETE FROM payments");
db.exec("DELETE FROM installments");
db.exec("DELETE FROM fee_plans");
db.exec("DELETE FROM parents");
db.exec("DELETE FROM students");
db.pragma("foreign_keys = ON");

// 1. Import students
const studentsCSV = parseCSV(path.join(DATA_DIR, "students.csv"));
const insertStudent = db.prepare(
  "INSERT INTO students (id, name, course, status) VALUES (?, ?, ?, 'active')"
);
// We'll set course from the first enrollment later, use placeholder for now
const studentIds: number[] = [];
for (const row of studentsCSV) {
  const id = parseInt(row.id);
  insertStudent.run(id, row.name, "pending");
  studentIds.push(id);
}
console.log(`Imported ${studentsCSV.length} students`);

// 2. Import parents (from students.csv parent_name + payer_aliases)
const insertParent = db.prepare(
  "INSERT INTO parents (name, relationship, student_id, is_payer, notes) VALUES (?, ?, ?, ?, ?)"
);
let parentCount = 0;
for (const row of studentsCSV) {
  const studentId = parseInt(row.id);

  // Parent name
  if (row.parent_name) {
    insertParent.run(row.parent_name, "parent", studentId, 1, null);
    parentCount++;
  }

  // Payer aliases (additional known payer names)
  if (row.payer_aliases) {
    try {
      const aliases = JSON.parse(row.payer_aliases.replace(/""/g, '"'));
      for (const alias of aliases) {
        if (alias !== row.parent_name) {
          insertParent.run(alias, "payer", studentId, 1, `Alias for ${row.parent_name}`);
          parentCount++;
        }
      }
    } catch {}
  }
}
console.log(`Imported ${parentCount} parents/payers`);

// 3. Import enrollments → fee_plans
const enrollmentsCSV = parseCSV(path.join(DATA_DIR, "enrollments.csv"));
const insertFeePlan = db.prepare(
  "INSERT INTO fee_plans (id, student_id, course, total_paise, currency, gst_rate, is_standard_fee) VALUES (?, ?, ?, ?, ?, ?, 1)"
);
const updateStudentCourse = db.prepare(
  "UPDATE students SET course = ? WHERE id = ? AND course = 'pending'"
);
for (const row of enrollmentsCSV) {
  const gstRate = row.gst_applicable === "True" ? 18 : 0;
  insertFeePlan.run(
    parseInt(row.id),
    parseInt(row.student_id),
    row.program,
    parseInt(row.total_fee_paise),
    row.currency,
    gstRate
  );
  // Set the student's primary course from their first enrollment
  updateStudentCourse.run(row.program, parseInt(row.student_id));
}
console.log(`Imported ${enrollmentsCSV.length} fee plans (enrollments)`);

// 4. Import installments
const installmentsCSV = parseCSV(path.join(DATA_DIR, "installments.csv"));
const insertInstallment = db.prepare(
  "INSERT INTO installments (id, fee_plan_id, number, amount_paise, due_date, status) VALUES (?, ?, ?, ?, ?, ?)"
);

// Track installment numbers per fee plan
const installmentNumbers: Record<number, number> = {};
for (const row of installmentsCSV) {
  const feePlanId = parseInt(row.enrollment_id);
  installmentNumbers[feePlanId] = (installmentNumbers[feePlanId] || 0) + 1;
  const status = row.status === "paid" ? "paid" : "unpaid";
  insertInstallment.run(
    parseInt(row.id),
    feePlanId,
    installmentNumbers[feePlanId],
    parseInt(row.amount_due_paise),
    row.due_date,
    status
  );
}
console.log(`Imported ${installmentsCSV.length} installments`);

// 5. Import payments
const paymentsCSV = parseCSV(path.join(DATA_DIR, "payments_in.csv"));
const insertPayment = db.prepare(
  "INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, received_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
);
for (const row of paymentsCSV) {
  const source = mapSource(row.source, row.method);
  const confirmation = mapConfirmation(row.confirmation);
  const payerName = row.payer_name || null;
  insertPayment.run(
    parseInt(row.id),
    parseInt(row.amount_paid_paise),
    row.currency,
    payerName,
    source,
    confirmation,
    row.date
  );
}
console.log(`Imported ${paymentsCSV.length} payments`);

// 6. Use tracker.csv to match payments to students/installments
const trackerCSV = parseCSV(path.join(DATA_DIR, "tracker.csv"));
const matchPayment = db.prepare(
  "UPDATE payments SET installment_id = ?, match_method = 'auto_known_payer', match_reason = ? WHERE id = ?"
);
const markInstallmentPaid = db.prepare(
  "UPDATE installments SET status = 'paid' WHERE id = ?"
);

// Build a lookup: student name → their installments
const studentInstallments = db.prepare(`
  SELECT i.id as installment_id, i.amount_paise, i.due_date, i.status, s.name as student_name, fp.id as fee_plan_id
  FROM installments i
  JOIN fee_plans fp ON fp.id = i.fee_plan_id
  JOIN students s ON s.id = fp.student_id
  ORDER BY i.due_date
`).all() as Array<{ installment_id: number; amount_paise: number; due_date: string; status: string; student_name: string; fee_plan_id: number }>;

let matchCount = 0;
for (const row of trackerCSV) {
  const paymentId = parseInt(row.payment_id);
  const studentName = row.student_name;
  if (!studentName) continue;

  // Find the payment amount
  const payment = db.prepare("SELECT amount_paise FROM payments WHERE id = ?").get(paymentId) as { amount_paise: number } | undefined;
  if (!payment) continue;

  // Find an unmatched installment for this student with matching amount
  const installment = studentInstallments.find(
    (i) => i.student_name === studentName && i.amount_paise === payment.amount_paise && i.status !== "paid"
  );

  if (installment) {
    matchPayment.run(installment.installment_id, `Matched from tracker: ${studentName}`, paymentId);
    markInstallmentPaid.run(installment.installment_id);
    // Mark as used so we don't double-match
    installment.status = "paid";
    matchCount++;
  }
}
console.log(`Matched ${matchCount} payments from tracker`);

// Count remaining unmatched
const unmatchedCount = (db.prepare("SELECT COUNT(*) as count FROM payments WHERE installment_id IS NULL").get() as { count: number }).count;
console.log(`\nDone! ${unmatchedCount} payments still unmatched (ready for review queue)`);

// Summary
const stats = {
  students: (db.prepare("SELECT COUNT(*) as c FROM students").get() as { c: number }).c,
  parents: (db.prepare("SELECT COUNT(*) as c FROM parents").get() as { c: number }).c,
  feePlans: (db.prepare("SELECT COUNT(*) as c FROM fee_plans").get() as { c: number }).c,
  installments: (db.prepare("SELECT COUNT(*) as c FROM installments").get() as { c: number }).c,
  payments: (db.prepare("SELECT COUNT(*) as c FROM payments").get() as { c: number }).c,
  matched: (db.prepare("SELECT COUNT(*) as c FROM payments WHERE installment_id IS NOT NULL").get() as { c: number }).c,
  unmatched: unmatchedCount,
};
console.log("\nDatabase summary:");
console.log(`  Students:     ${stats.students}`);
console.log(`  Parents:      ${stats.parents}`);
console.log(`  Fee plans:    ${stats.feePlans}`);
console.log(`  Installments: ${stats.installments}`);
console.log(`  Payments:     ${stats.payments} (${stats.matched} matched, ${stats.unmatched} unmatched)`);
