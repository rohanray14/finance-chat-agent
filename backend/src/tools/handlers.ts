import db from "../db/connection";
import { runAutoMatch, undoMatch, scorePayment } from "../services/matching";

// Format paise to display string: 13924000 → "₹139,240"
function formatMoney(paise: number, currency: string): string {
  const major = paise / 100;
  const symbol = currency === "INR" ? "₹" : currency;
  return `${symbol}${major.toLocaleString("en-US")}`;
}

// Format date from YYYY-MM-DD to dd/mm/yyyy
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

interface StudentRow {
  id: number;
  name: string;
  course: string;
  status: string;
}

interface PaymentRow {
  id: number;
  amount_paise: number;
  currency: string;
  payer_name: string | null;
  source: string;
  confirmation: string;
  match_method: string | null;
  received_at: string;
}

interface InstallmentRow {
  id: number;
  number: number;
  amount_paise: number;
  currency: string;
  due_date: string;
  status: string;
  payment_id: number | null;
  payment_confirmation: string | null;
  payment_amount_paise: number | null;
}

interface FeePlanRow {
  id: number;
  course: string;
  total_paise: number;
  currency: string;
  gst_rate: number;
  is_standard_fee: number;
  standard_paise: number | null;
}

interface ParentRow {
  id: number;
  name: string;
  relationship: string;
  student_id: number;
  student_name: string;
  student_course: string;
  is_payer: number;
  notes: string | null;
}

// Each handler receives the tool input and returns a result object.
// The result is sent back to Claude as the tool's output.
// All money formatting happens HERE, not in Claude.

export function lookupStudent(input: { name: string }) {
  const students = db
    .prepare(
      "SELECT id, name, course, status FROM students WHERE name LIKE ? COLLATE NOCASE"
    )
    .all(`%${input.name}%`) as StudentRow[];

  if (students.length === 0) {
    return { found: false, message: `No student found matching "${input.name}"` };
  }

  return {
    found: true,
    students: students.map((s) => ({
      id: s.id,
      name: s.name,
      course: s.course,
      status: s.status,
    })),
  };
}

export function getPaymentStatus(input: { student_id: number }) {
  const student = db
    .prepare("SELECT id, name, course, status FROM students WHERE id = ?")
    .get(input.student_id) as StudentRow | undefined;

  if (!student) {
    return { found: false, message: "Student not found" };
  }

  const feePlan = db
    .prepare(
      "SELECT id, course, total_paise, currency, gst_rate, is_standard_fee, standard_paise FROM fee_plans WHERE student_id = ?"
    )
    .get(input.student_id) as FeePlanRow | undefined;

  if (!feePlan) {
    return { found: true, student, message: "No fee plan found for this student" };
  }

  // Get installments with their matched payments
  const installments = db
    .prepare(
      `SELECT i.id, i.number, i.amount_paise, fp.currency, i.due_date, i.status,
              p.id as payment_id, p.confirmation as payment_confirmation, p.amount_paise as payment_amount_paise
       FROM installments i
       JOIN fee_plans fp ON fp.id = i.fee_plan_id
       LEFT JOIN payments p ON p.installment_id = i.id
       WHERE i.fee_plan_id = ?
       ORDER BY i.number`
    )
    .all(feePlan.id) as InstallmentRow[];

  const currency = feePlan.currency;

  // Calculate totals in code — not by Claude
  const totalPaid = installments
    .filter((i) => i.status === "paid" && i.payment_confirmation === "in_the_bank")
    .reduce((sum, i) => sum + i.amount_paise, 0);

  const totalOwed = feePlan.total_paise - totalPaid;

  return {
    found: true,
    student: {
      name: student.name,
      course: student.course,
    },
    feePlan: {
      totalFee: formatMoney(feePlan.total_paise, currency),
      currency,
      gstRate: `${feePlan.gst_rate}%`,
      isStandardFee: feePlan.is_standard_fee === 1,
      standardFee: feePlan.standard_paise
        ? formatMoney(feePlan.standard_paise, currency)
        : null,
    },
    installments: installments.map((i) => {
      let displayStatus: string;
      if (i.status === "paid" && i.payment_confirmation === "in_the_bank") {
        displayStatus = "Paid — in the bank";
      } else if (i.payment_confirmation === "screenshot_only") {
        displayStatus = "Being checked — screenshot received";
      } else if (i.payment_confirmation === "seen_by_gateway") {
        displayStatus = "Being checked — seen by gateway";
      } else {
        displayStatus = "Unpaid";
      }
      return {
        number: i.number,
        amount: formatMoney(i.amount_paise, currency),
        dueDate: formatDate(i.due_date),
        status: i.status,
        confirmation: i.payment_confirmation || null,
        displayStatus,
      };
    }),
    summary: {
      totalPaid: formatMoney(totalPaid, currency),
      totalOwed: formatMoney(totalOwed, currency),
      nextDueDate: installments.find((i) => i.status === "unpaid")
        ? formatDate(installments.find((i) => i.status === "unpaid")!.due_date)
        : null,
    },
  };
}

// Determine reminder tone based on how many days overdue
function reminderTone(daysOverdue: number): "gentle" | "firm" | "escalation" {
  if (daysOverdue <= 14) return "gentle";
  if (daysOverdue <= 30) return "firm";
  return "escalation";
}

export function getTopDebtors(input: { limit?: number }) {
  const limit = input.limit || 20;

  const rows = db
    .prepare(
      `SELECT s.id as student_id, s.name as student_name, s.course,
              SUM(i.amount_paise) as total_owed_paise, fp.currency,
              COUNT(i.id) as unpaid_count,
              MIN(i.due_date) as earliest_due,
              p.name as parent_name
       FROM installments i
       JOIN fee_plans fp ON fp.id = i.fee_plan_id
       JOIN students s ON s.id = fp.student_id
       LEFT JOIN parents p ON p.student_id = s.id AND p.is_payer = 1
       WHERE i.status = 'unpaid'
       GROUP BY s.id
       ORDER BY total_owed_paise DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    student_id: number;
    student_name: string;
    course: string;
    total_owed_paise: number;
    currency: string;
    unpaid_count: number;
    earliest_due: string;
    parent_name: string | null;
  }>;

  if (rows.length === 0) {
    return { found: false, message: "No unpaid balances found" };
  }

  return {
    found: true,
    families: rows.map((r, i) => ({
      rank: i + 1,
      studentId: r.student_id,
      studentName: r.student_name,
      course: r.course,
      totalOwed: formatMoney(r.total_owed_paise, r.currency),
      totalOwedPaise: r.total_owed_paise,
      currency: r.currency,
      unpaidInstallments: r.unpaid_count,
      earliestDue: formatDate(r.earliest_due),
      parentName: r.parent_name || "Unknown",
    })),
    count: rows.length,
  };
}

export function getOverdueFamilies() {
  const today = new Date().toISOString().split("T")[0];

  const overdue = db
    .prepare(
      `SELECT s.id as student_id, s.name as student_name, s.course,
              i.id as installment_id, i.amount_paise, fp.currency, i.due_date,
              julianday(?) - julianday(i.due_date) as days_overdue,
              p.name as parent_name
       FROM installments i
       JOIN fee_plans fp ON fp.id = i.fee_plan_id
       JOIN students s ON s.id = fp.student_id
       LEFT JOIN parents p ON p.student_id = s.id AND p.is_payer = 1
       WHERE i.status = 'unpaid' AND i.due_date < ?
         -- Exclude installments with an in-transit payment (seen_by_gateway)
         AND NOT EXISTS (
           SELECT 1 FROM payments pay
           WHERE pay.installment_id = i.id AND pay.confirmation = 'seen_by_gateway'
         )
       ORDER BY (i.amount_paise * (julianday(?) - julianday(i.due_date))) DESC`
    )
    .all(today, today, today) as Array<{
    student_id: number;
    student_name: string;
    course: string;
    installment_id: number;
    amount_paise: number;
    currency: string;
    due_date: string;
    days_overdue: number;
    parent_name: string | null;
  }>;

  if (overdue.length === 0) {
    return { found: false, message: "No overdue families" };
  }

  // For each overdue family, look up reminder history and notes
  const families = overdue.map((o) => {
    const daysOverdue = Math.floor(o.days_overdue);

    // Reminder history for this installment
    const reminders = db
      .prepare(
        "SELECT COUNT(*) as count, MAX(created_at) as last_sent FROM reminders WHERE installment_id = ?"
      )
      .get(o.installment_id) as { count: number; last_sent: string | null };

    // Latest note/promise for this student
    const latestNote = db
      .prepare(
        "SELECT note, promise_date, created_at FROM overdue_notes WHERE student_id = ? ORDER BY created_at DESC LIMIT 1"
      )
      .get(o.student_id) as { note: string; promise_date: string | null; created_at: string } | undefined;

    // If there's an active promise (promise_date in the future), hide from list
    if (latestNote?.promise_date && latestNote.promise_date >= today) {
      return null; // filtered out below
    }

    return {
      studentId: o.student_id,
      studentName: o.student_name,
      course: o.course,
      installmentId: o.installment_id,
      amountOwed: formatMoney(o.amount_paise, o.currency),
      dueDate: formatDate(o.due_date),
      daysOverdue,
      parentName: o.parent_name,
      reminderCount: reminders.count,
      lastReminderDate: reminders.last_sent ? formatDate(reminders.last_sent.split("T")[0].split(" ")[0]) : null,
      suggestedTone: reminderTone(daysOverdue),
      latestNote: latestNote?.note || null,
      promiseDate: latestNote?.promise_date ? formatDate(latestNote.promise_date) : null,
    };
  }).filter(Boolean);

  if (families.length === 0) {
    return { found: false, message: "No overdue families (all have active promises to pay)" };
  }

  return { found: true, families };
}

export function markReminderSent(input: { student_id: number; installment_id: number }) {
  // Determine tone from days overdue
  const installment = db
    .prepare("SELECT due_date FROM installments WHERE id = ?")
    .get(input.installment_id) as { due_date: string } | undefined;

  if (!installment) {
    return { success: false, message: "Installment not found" };
  }

  const today = new Date().toISOString().split("T")[0];
  const daysOverdue = Math.floor(
    (new Date(today).getTime() - new Date(installment.due_date).getTime()) / (1000 * 60 * 60 * 24)
  );
  const tone = reminderTone(daysOverdue);

  db.prepare(
    "INSERT INTO reminders (student_id, installment_id, tone, sent_by) VALUES (?, ?, ?, 'hod')"
  ).run(input.student_id, input.installment_id, tone);

  // Audit log
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'reminder_sent', ?, 'human')"
  ).run(JSON.stringify({ student_id: input.student_id, installment_id: input.installment_id, tone }));

  return { success: true, tone, message: `Reminder marked as sent (${tone} tone)` };
}

export function recordPromise(input: { student_id: number; note: string; promise_date: string }) {
  db.prepare(
    "INSERT INTO overdue_notes (student_id, note, promise_date, logged_by) VALUES (?, ?, ?, 'hod')"
  ).run(input.student_id, input.note, input.promise_date);

  // Audit log
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'promise_recorded', ?, 'human')"
  ).run(JSON.stringify({ student_id: input.student_id, note: input.note, promise_date: input.promise_date }));

  return { success: true, message: `Promise recorded. Family hidden from overdue list until ${formatDate(input.promise_date)}.` };
}

export function logOverdueNote(input: { student_id: number; note: string }) {
  db.prepare(
    "INSERT INTO overdue_notes (student_id, note, logged_by) VALUES (?, ?, 'hod')"
  ).run(input.student_id, input.note);

  // Audit log
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'overdue_note', ?, 'human')"
  ).run(JSON.stringify({ student_id: input.student_id, note: input.note }));

  return { success: true, message: "Note saved." };
}

export function getUnmatchedPayments() {
  const payments = db
    .prepare(
      `SELECT id, amount_paise, currency, payer_name, source, confirmation, received_at
       FROM payments
       WHERE installment_id IS NULL
       ORDER BY received_at DESC`
    )
    .all() as PaymentRow[];

  if (payments.length === 0) {
    return { found: false, message: "No unmatched payments" };
  }

  return {
    found: true,
    payments: payments.map((p) => ({
      id: p.id,
      amount: formatMoney(p.amount_paise, p.currency),
      payerName: p.payer_name || "(no payer name)",
      source: p.source,
      confirmation: p.confirmation,
      receivedAt: formatDate(p.received_at.split("T")[0]),
    })),
  };
}

export function searchByPayer(input: { payer_name: string }) {
  const parents = db
    .prepare(
      `SELECT p.id, p.name, p.relationship, p.student_id, s.name as student_name,
              s.course as student_course, p.is_payer, p.notes
       FROM parents p
       JOIN students s ON s.id = p.student_id
       WHERE p.name LIKE ? COLLATE NOCASE`
    )
    .all(`%${input.payer_name}%`) as ParentRow[];

  if (parents.length === 0) {
    return {
      found: false,
      message: `No payer found matching "${input.payer_name}"`,
    };
  }

  return {
    found: true,
    payers: parents.map((p) => ({
      payerName: p.name,
      relationship: p.relationship,
      studentName: p.student_name,
      studentCourse: p.student_course,
      isPayer: p.is_payer === 1,
      notes: p.notes,
    })),
  };
}

// =============================================================================
// FIN-48: New student setup
// =============================================================================

interface SetupInput {
  student_name: string;
  course: string;
  fee_amount: number;        // agreed fee in major units (e.g. 236000 for ₹236,000)
  currency: string;          // e.g. "INR", "AED"
  gst_rate: number;          // e.g. 18 for 18%, 0 for no GST
  num_installments: number;  // e.g. 2
  first_due_date: string;    // YYYY-MM-DD
  payer_name: string;
  payer_relationship: string; // e.g. "father", "mother", "company"
  standard_fee?: number;     // if different from fee_amount, the standard course price
}

export function setupStudent(input: SetupInput) {
  // Validation
  const missing: string[] = [];
  if (!input.student_name) missing.push("student_name");
  if (!input.course) missing.push("course");
  if (!input.fee_amount || input.fee_amount <= 0) missing.push("fee_amount");
  if (!input.currency) missing.push("currency");
  if (input.gst_rate === undefined || input.gst_rate === null) missing.push("gst_rate");
  if (!input.num_installments || input.num_installments <= 0) missing.push("num_installments");
  if (!input.first_due_date) missing.push("first_due_date");
  if (!input.payer_name) missing.push("payer_name");
  if (!input.payer_relationship) missing.push("payer_relationship");

  if (missing.length > 0) {
    return {
      success: false,
      message: `Missing required fields: ${missing.join(", ")}`,
      missing,
    };
  }

  // Calculate total with GST (all in paise)
  const feeBasePaise = input.fee_amount * 100;
  const gstPaise = Math.round(feeBasePaise * input.gst_rate / 100);
  const totalPaise = feeBasePaise + gstPaise;
  const installmentPaise = Math.round(totalPaise / input.num_installments);

  // Determine if non-standard fee
  const isStandardFee = !input.standard_fee || input.standard_fee === input.fee_amount;
  const standardPaise = input.standard_fee ? (input.standard_fee * 100 + Math.round(input.standard_fee * 100 * input.gst_rate / 100)) : null;

  // Run everything in a transaction
  const result = db.transaction(() => {
    // Create student
    const studentResult = db.prepare(
      "INSERT INTO students (name, course, status) VALUES (?, ?, 'active')"
    ).run(input.student_name, input.course);
    const studentId = studentResult.lastInsertRowid as number;

    // Create fee plan
    const feePlanResult = db.prepare(
      `INSERT INTO fee_plans (student_id, course, total_paise, currency, gst_rate, is_standard_fee, standard_paise)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      studentId,
      input.course,
      totalPaise,
      input.currency,
      input.gst_rate,
      isStandardFee ? 1 : 0,
      isStandardFee ? null : standardPaise
    );
    const feePlanId = feePlanResult.lastInsertRowid as number;

    // Create installments
    const installments: Array<{ number: number; amount: string; dueDate: string }> = [];
    for (let i = 0; i < input.num_installments; i++) {
      const dueDate = new Date(input.first_due_date);
      dueDate.setMonth(dueDate.getMonth() + i * 2); // 2 months apart
      const dueDateStr = dueDate.toISOString().split("T")[0];
      const amount = i === input.num_installments - 1
        ? totalPaise - installmentPaise * (input.num_installments - 1) // last installment gets remainder
        : installmentPaise;

      db.prepare(
        "INSERT INTO installments (fee_plan_id, number, amount_paise, due_date) VALUES (?, ?, ?, ?)"
      ).run(feePlanId, i + 1, amount, dueDateStr);

      installments.push({
        number: i + 1,
        amount: formatMoney(amount, input.currency),
        dueDate: formatDate(dueDateStr),
      });
    }

    // Create parent/payer
    db.prepare(
      "INSERT INTO parents (name, relationship, student_id, is_payer) VALUES (?, ?, ?, 1)"
    ).run(input.payer_name, input.payer_relationship, studentId);

    // Audit log
    db.prepare(
      "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'student_setup', ?, 'human')"
    ).run(JSON.stringify({
      student_id: studentId,
      student_name: input.student_name,
      course: input.course,
      total_fee: formatMoney(totalPaise, input.currency),
      payer: input.payer_name,
    }));

    return {
      studentId,
      feePlanId,
      installments,
    };
  })();

  return {
    success: true,
    student: {
      id: result.studentId,
      name: input.student_name,
      course: input.course,
    },
    feePlan: {
      totalFee: formatMoney(totalPaise, input.currency),
      baseFee: formatMoney(feeBasePaise, input.currency),
      gst: formatMoney(gstPaise, input.currency),
      gstRate: `${input.gst_rate}%`,
      isStandardFee,
      standardFee: standardPaise ? formatMoney(standardPaise, input.currency) : null,
    },
    installments: result.installments,
    payer: {
      name: input.payer_name,
      relationship: input.payer_relationship,
    },
  };
}

// =============================================================================
// Search/list students
// =============================================================================

export function searchStudents(input: { name?: string; sort?: string; limit?: number }) {
  const sort = input.sort || "recent";
  const orderBy = sort === "alphabetical" ? "s.name ASC" : "s.created_at DESC";

  let query = `
    SELECT s.id, s.name, s.course, s.status, s.created_at,
           fp.total_paise, fp.currency,
           COALESCE(SUM(CASE WHEN i.status = 'paid' AND p.confirmation = 'in_the_bank' THEN i.amount_paise ELSE 0 END), 0) as paid_paise,
           fp.total_paise - COALESCE(SUM(CASE WHEN i.status = 'paid' AND p.confirmation = 'in_the_bank' THEN i.amount_paise ELSE 0 END), 0) as owed_paise
    FROM students s
    LEFT JOIN fee_plans fp ON fp.student_id = s.id
    LEFT JOIN installments i ON i.fee_plan_id = fp.id
    LEFT JOIN payments p ON p.installment_id = i.id
  `;

  const params: unknown[] = [];
  if (input.name) {
    query += " WHERE s.name LIKE ? COLLATE NOCASE";
    params.push(`%${input.name}%`);
  }

  query += ` GROUP BY s.id ORDER BY ${orderBy}`;

  if (input.limit) {
    query += " LIMIT ?";
    params.push(input.limit);
  }

  const rows = db.prepare(query).all(...params) as Array<{
    id: number;
    name: string;
    course: string;
    status: string;
    created_at: string;
    total_paise: number | null;
    currency: string | null;
    paid_paise: number;
    owed_paise: number;
  }>;

  if (rows.length === 0) {
    return {
      found: false,
      message: input.name
        ? `No students found matching "${input.name}"`
        : "No students in the system",
    };
  }

  return {
    found: true,
    count: rows.length,
    students: rows.map((r) => ({
      id: r.id,
      name: r.name,
      course: r.course,
      status: r.status,
      enrolledAt: formatDate(r.created_at.split(" ")[0]),
      totalFee: r.total_paise ? formatMoney(r.total_paise, r.currency || "INR") : null,
      totalPaid: formatMoney(r.paid_paise, r.currency || "INR"),
      totalOwed: formatMoney(r.owed_paise, r.currency || "INR"),
      currency: r.currency || "INR",
    })),
  };
}

// Dispatch: given a tool name and input, run the right handler
export function runTool(name: string, input: Record<string, unknown>): unknown {
  switch (name) {
    case "lookup_student":
      return lookupStudent(input as { name: string });
    case "get_payment_status":
      return getPaymentStatus(input as { student_id: number });
    case "get_overdue_families":
      return getOverdueFamilies();
    case "get_unmatched_payments":
      return getReviewQueue();
    case "search_by_payer":
      return searchByPayer(input as { payer_name: string });
    case "mark_reminder_sent":
      return markReminderSent(input as { student_id: number; installment_id: number });
    case "record_promise":
      return recordPromise(input as { student_id: number; note: string; promise_date: string });
    case "log_overdue_note":
      return logOverdueNote(input as { student_id: number; note: string });
    case "run_auto_match":
      return runAutoMatchHandler();
    case "undo_match":
      return undoMatch((input as { payment_id: number }).payment_id);
    case "get_review_queue":
      return getReviewQueue();
    case "confirm_match":
      return confirmMatch(input as { payment_id: number; installment_id: number });
    case "add_payer_note":
      return addPayerNote(input as { payer_name: string; student_id: number; note: string });
    case "escalate_to_finance":
      return escalateToFinance(input as { payment_id: number; note: string });
    case "setup_student":
      return setupStudent(input as unknown as SetupInput);
    case "get_top_debtors":
      return getTopDebtors(input as { limit?: number });
    case "search_students":
      return searchStudents(input as { name?: string; sort?: string; limit?: number });
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

function runAutoMatchHandler() {
  const { matched, reviewQueue } = runAutoMatch();

  // After auto-matching, return the remaining review queue in grouped format
  // (same structure as getReviewQueue)
  const readyToConfirm: unknown[] = [];
  const needsIdentification: unknown[] = [];
  const noMatch: unknown[] = [];

  for (const r of reviewQueue) {
    const topScore = r.candidates.length > 0 ? r.candidates[0].score : 0;
    const confidence = confidenceLabel(topScore);
    const item = {
      paymentId: r.paymentId,
      amount: formatMoney(r.amount_paise, r.currency),
      payerName: r.payerName || null,
      confidence,
      suggestion: r.candidates.length > 0 ? {
        studentName: r.candidates[0].studentName,
        studentId: r.candidates[0].studentId,
        installmentId: r.candidates[0].installmentId,
        installmentNumber: r.candidates[0].installmentNumber,
        score: r.candidates[0].score,
        reason: friendlyReason(r.candidates[0].reason),
      } : null,
      otherCandidates: r.candidates.slice(1, 4).map((c) => ({
        studentName: c.studentName,
        studentId: c.studentId,
        installmentId: c.installmentId,
        installmentNumber: c.installmentNumber,
        score: c.score,
        reason: friendlyReason(c.reason),
      })),
    };
    if (confidence === "strong") readyToConfirm.push(item);
    else if (confidence === "possible") needsIdentification.push(item);
    else noMatch.push(item);
  }

  return {
    found: true,
    autoMatched: matched.length,
    summary: {
      total: reviewQueue.length,
      autoMatched: matched.length,
      readyToConfirm: readyToConfirm.length,
      needsIdentification: needsIdentification.length,
      noMatch: noMatch.length,
    },
    readyToConfirm,
    needsIdentification,
    noMatch,
  };
}

// =============================================================================
// FIN-49: Approve unsure payment matches
// =============================================================================

interface UnmatchedPaymentRow {
  id: number;
  amount_paise: number;
  currency: string;
  payer_name: string | null;
  source: string;
  confirmation: string;
  reference_id: string | null;
  received_at: string;
  escalated_to: string | null;
}

function confidenceLabel(score: number): "strong" | "possible" | "none" {
  if (score >= 0.7) return "strong";
  if (score > 0) return "possible";
  return "none";
}

function friendlyReason(reason: string): string {
  if (reason.includes("Known payer") && reason.includes("linked to") && reason.includes("students")) {
    // e.g. "Known payer Pranav Patel linked to 3 students with same amount due"
    const match = reason.match(/linked to (\d+) students/);
    return `Known payer, but linked to ${match?.[1] || "multiple"} students — which child?`;
  }
  if (reason.includes("Known payer") && reason.includes("exact amount")) return "Known payer, exact amount";
  if (reason.includes("partially matches")) return "Payer name is a partial match";
  if (reason.includes("Common surname")) {
    const match = reason.match(/shared by (\d+) families/);
    return `Common surname shared by ${match?.[1] || "multiple"} families`;
  }
  if (reason.includes("Surname match")) return "Surname matches, exact amount";
  if (reason.includes("matches student name")) return "Payer name matches student name";
  if (reason.includes("Amount matches but no payer link")) return "Amount matches, but payer not in family map";
  if (reason.includes("no payer name")) return "No payer name on this payment";
  return reason;
}

export function getReviewQueue() {
  const payments = db
    .prepare(
      `SELECT id, amount_paise, currency, payer_name, source, confirmation, reference_id, received_at
       FROM payments
       WHERE installment_id IS NULL
       ORDER BY received_at DESC`
    )
    .all() as UnmatchedPaymentRow[];

  if (payments.length === 0) {
    return { found: false, message: "No payments in review queue" };
  }

  // Score each payment and group by confidence
  const readyToConfirm: unknown[] = [];
  const needsIdentification: unknown[] = [];
  const noMatch: unknown[] = [];

  for (const p of payments) {
    const result = scorePayment(p);
    const topScore = result.candidates.length > 0 ? result.candidates[0].score : 0;
    const confidence = confidenceLabel(topScore);

    const item = {
      paymentId: p.id,
      amount: formatMoney(p.amount_paise, p.currency),
      payerName: p.payer_name || null,
      source: p.source,
      confirmation: p.confirmation,
      receivedAt: formatDate(p.received_at.split("T")[0]),
      confidence,
      suggestion: result.candidates.length > 0 ? {
        studentName: result.candidates[0].studentName,
        studentId: result.candidates[0].studentId,
        installmentId: result.candidates[0].installmentId,
        installmentNumber: result.candidates[0].installmentNumber,
        score: result.candidates[0].score,
        reason: friendlyReason(result.candidates[0].reason),
      } : null,
      otherCandidates: result.candidates.slice(1, 4).map((c) => ({
        studentName: c.studentName,
        studentId: c.studentId,
        installmentId: c.installmentId,
        installmentNumber: c.installmentNumber,
        score: c.score,
        reason: friendlyReason(c.reason),
      })),
    };

    if (confidence === "strong") readyToConfirm.push(item);
    else if (confidence === "possible") needsIdentification.push(item);
    else noMatch.push(item);
  }

  return {
    found: true,
    summary: {
      total: payments.length,
      readyToConfirm: readyToConfirm.length,
      needsIdentification: needsIdentification.length,
      noMatch: noMatch.length,
    },
    readyToConfirm,
    needsIdentification,
    noMatch,
  };
}

export function confirmMatch(input: { payment_id: number; installment_id: number }) {
  const payment = db
    .prepare("SELECT id, installment_id FROM payments WHERE id = ?")
    .get(input.payment_id) as { id: number; installment_id: number | null } | undefined;

  if (!payment) return { success: false, message: "Payment not found" };
  if (payment.installment_id) return { success: false, message: "Payment already matched" };

  const installment = db
    .prepare(
      `SELECT i.id, i.status, s.name as student_name
       FROM installments i
       JOIN fee_plans fp ON fp.id = i.fee_plan_id
       JOIN students s ON s.id = fp.student_id
       WHERE i.id = ?`
    )
    .get(input.installment_id) as { id: number; status: string; student_name: string } | undefined;

  if (!installment) return { success: false, message: "Installment not found" };

  // Apply the match
  db.prepare(
    "UPDATE payments SET installment_id = ?, match_method = 'manual_hod', match_reason = 'HOD confirmed match' WHERE id = ?"
  ).run(input.installment_id, input.payment_id);

  db.prepare("UPDATE installments SET status = 'paid' WHERE id = ?").run(input.installment_id);

  // Audit log
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'payment_matched', ?, 'human')"
  ).run(JSON.stringify({
    payment_id: input.payment_id,
    installment_id: input.installment_id,
    student: installment.student_name,
  }));

  return {
    success: true,
    message: `Payment matched to ${installment.student_name}'s installment.`,
    studentName: installment.student_name,
  };
}

export function addPayerNote(input: { payer_name: string; student_id: number; note: string }) {
  // Find the parent record for this payer + student
  const parent = db
    .prepare("SELECT id, notes FROM parents WHERE name LIKE ? AND student_id = ?")
    .get(`%${input.payer_name}%`, input.student_id) as { id: number; notes: string | null } | undefined;

  if (parent) {
    // Update existing parent's notes
    const newNotes = parent.notes ? `${parent.notes}\n${input.note}` : input.note;
    db.prepare("UPDATE parents SET notes = ? WHERE id = ?").run(newNotes, parent.id);
  } else {
    // Create a new parent entry as a known payer
    db.prepare(
      "INSERT INTO parents (name, relationship, student_id, is_payer, notes) VALUES (?, 'unknown', ?, 1, ?)"
    ).run(input.payer_name, input.student_id, input.note);
  }

  // Audit log
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'payer_note_added', ?, 'human')"
  ).run(JSON.stringify({
    payer_name: input.payer_name,
    student_id: input.student_id,
    note: input.note,
  }));

  return { success: true, message: `Note saved for ${input.payer_name}. Future payments from this payer will suggest this student.` };
}

export function escalateToFinance(input: { payment_id: number; note: string }) {
  const payment = db
    .prepare("SELECT id FROM payments WHERE id = ?")
    .get(input.payment_id) as { id: number } | undefined;

  if (!payment) return { success: false, message: "Payment not found" };

  // Audit log — in a full system this would move to a finance lead queue
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'escalated_to_finance', ?, 'human')"
  ).run(JSON.stringify({
    payment_id: input.payment_id,
    note: input.note,
  }));

  return { success: true, message: "Payment sent to the finance lead for review." };
}
