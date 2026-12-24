import db from "../db/connection";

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

export function getOverdueFamilies() {
  const today = new Date().toISOString().split("T")[0];

  const overdue = db
    .prepare(
      `SELECT s.name as student_name, s.course,
              i.amount_paise, fp.currency, i.due_date,
              julianday(?) - julianday(i.due_date) as days_overdue,
              p.name as parent_name
       FROM installments i
       JOIN fee_plans fp ON fp.id = i.fee_plan_id
       JOIN students s ON s.id = fp.student_id
       LEFT JOIN parents p ON p.student_id = s.id AND p.is_payer = 1
       WHERE i.status = 'unpaid' AND i.due_date < ?
       ORDER BY (i.amount_paise * (julianday(?) - julianday(i.due_date))) DESC`
    )
    .all(today, today, today) as Array<{
    student_name: string;
    course: string;
    amount_paise: number;
    currency: string;
    due_date: string;
    days_overdue: number;
    parent_name: string | null;
  }>;

  if (overdue.length === 0) {
    return { found: false, message: "No overdue families" };
  }

  return {
    found: true,
    families: overdue.map((o) => ({
      studentName: o.student_name,
      course: o.course,
      amountOwed: formatMoney(o.amount_paise, o.currency),
      dueDate: formatDate(o.due_date),
      daysOverdue: Math.floor(o.days_overdue),
      parentName: o.parent_name,
    })),
  };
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
      return getUnmatchedPayments();
    case "search_by_payer":
      return searchByPayer(input as { payer_name: string });
    case "setup_student":
      return setupStudent(input as SetupInput);
    default:
      return { error: `Unknown tool: ${name}` };
  }
}
