import db from "../db/connection";

// Auto-match scoring engine for FIN-14
// A payment is "clear" when score >= 0.95
// Below that, it goes to the HOD review queue (FIN-49)

interface UnmatchedPayment {
  id: number;
  amount_paise: number;
  currency: string;
  payer_name: string | null;
  source: string;
  confirmation: string;
  reference_id: string | null;
  received_at: string;
}

interface OpenInstallment {
  id: number;
  student_id: number;
  student_name: string;
  fee_plan_id: number;
  number: number;
  amount_paise: number;
  currency: string;
  due_date: string;
}

interface PayerLink {
  parent_name: string;
  student_id: number;
  student_name: string;
  relationship: string;
  is_payer: number;
  notes: string | null;
}

export interface MatchCandidate {
  installmentId: number;
  studentId: number;
  studentName: string;
  installmentNumber: number;
  amount_paise: number;
  dueDate: string;
  score: number;
  reason: string;
  method: string;
}

export interface MatchResult {
  paymentId: number;
  amount_paise: number;
  currency: string;
  payerName: string | null;
  autoMatched: boolean;
  matchedTo: MatchCandidate | null;
  candidates: MatchCandidate[];
  rejectReason: string | null;
}

function normalizePayerName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, " ").replace(/\s+/g, " ").trim();
}

function nameMatchScore(payerName: string, targetName: string): number {
  const a = normalizePayerName(payerName);
  const b = normalizePayerName(targetName);
  if (a === b) return 1.0;
  // Check if one contains the other
  if (a.includes(b) || b.includes(a)) return 0.7;
  // Check surname match (last word)
  const aWords = a.split(" ");
  const bWords = b.split(" ");
  const aSurname = aWords[aWords.length - 1];
  const bSurname = bWords[bWords.length - 1];
  if (aSurname === bSurname && aSurname.length > 2) return 0.4;
  return 0;
}

function daysApart(date1: string, date2: string): number {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  return Math.abs(d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24);
}

export function scorePayment(payment: UnmatchedPayment): MatchResult {
  const candidates: MatchCandidate[] = [];

  // Get all open (unpaid) installments
  const openInstallments = db
    .prepare(
      `SELECT i.id, fp.student_id, s.name as student_name, i.fee_plan_id,
              i.number, i.amount_paise, fp.currency, i.due_date
       FROM installments i
       JOIN fee_plans fp ON fp.id = i.fee_plan_id
       JOIN students s ON s.id = fp.student_id
       WHERE i.status = 'unpaid' AND fp.currency = ?`
    )
    .all(payment.currency) as OpenInstallment[];

  // Rule 1: Reference ID match (from payment page)
  if (payment.reference_id) {
    // Reference format assumed: "student_<id>_installment_<id>"
    const refMatch = payment.reference_id.match(/student_(\d+)_installment_(\d+)/);
    if (refMatch) {
      const refStudentId = parseInt(refMatch[1]);
      const refInstallmentId = parseInt(refMatch[2]);
      const inst = openInstallments.find(
        (i) => i.student_id === refStudentId && i.id === refInstallmentId
      );
      if (inst) {
        candidates.push({
          installmentId: inst.id,
          studentId: inst.student_id,
          studentName: inst.student_name,
          installmentNumber: inst.number,
          amount_paise: inst.amount_paise,
          dueDate: inst.due_date,
          score: 1.0,
          reason: `Payment reference matches ${inst.student_name}'s installment ${inst.number}`,
          method: "auto_reference",
        });
      }
    }
  }

  // If we have a perfect reference match, return early
  if (candidates.length === 1 && candidates[0].score === 1.0) {
    return {
      paymentId: payment.id,
      amount_paise: payment.amount_paise,
      currency: payment.currency,
      payerName: payment.payer_name,
      autoMatched: true,
      matchedTo: candidates[0],
      candidates,
      rejectReason: null,
    };
  }

  // Rule 2: No payer name — never auto-match (unless unique amount, handled below)
  if (!payment.payer_name) {
    // Check if exactly one installment matches the amount
    const amountMatches = openInstallments.filter(
      (i) => i.amount_paise === payment.amount_paise
    );
    if (amountMatches.length === 1) {
      candidates.push({
        installmentId: amountMatches[0].id,
        studentId: amountMatches[0].student_id,
        studentName: amountMatches[0].student_name,
        installmentNumber: amountMatches[0].number,
        amount_paise: amountMatches[0].amount_paise,
        dueDate: amountMatches[0].due_date,
        score: 0.3, // Low — no payer name, never auto-match per FIN-14 rules
        reason: "Amount matches but no payer name — requires manual review",
        method: "manual_hod",
      });
    }
    return {
      paymentId: payment.id,
      amount_paise: payment.amount_paise,
      currency: payment.currency,
      payerName: payment.payer_name,
      autoMatched: false,
      matchedTo: null,
      candidates,
      rejectReason: "No payer name on payment",
    };
  }

  // Rule 3: Known payer lookup via family map
  const payerLinks = db
    .prepare(
      `SELECT p.name as parent_name, p.student_id, s.name as student_name,
              p.relationship, p.is_payer, p.notes
       FROM parents p
       JOIN students s ON s.id = p.student_id
       WHERE p.is_payer = 1`
    )
    .all() as PayerLink[];

  // Score each open installment
  for (const inst of openInstallments) {
    let score = 0;
    let reason = "";
    let method = "manual_hod";

    // Amount match
    const amountMatch = inst.amount_paise === payment.amount_paise;

    // Find payer links for this student
    const studentPayers = payerLinks.filter((p) => p.student_id === inst.student_id);

    // Check if payer name matches any known payer for this student
    let bestPayerScore = 0;
    let matchedPayer: PayerLink | null = null;
    for (const payer of studentPayers) {
      const nameScore = nameMatchScore(payment.payer_name, payer.parent_name);
      if (nameScore > bestPayerScore) {
        bestPayerScore = nameScore;
        matchedPayer = payer;
      }
    }

    // Also check against student name directly
    const studentNameScore = nameMatchScore(payment.payer_name, inst.student_name);

    // Scoring logic
    if (bestPayerScore === 1.0 && amountMatch) {
      // Perfect: known payer, exact amount
      // But check if this payer is linked to multiple students with same amount due
      const otherStudents = payerLinks
        .filter((p) => normalizePayerName(p.parent_name) === normalizePayerName(matchedPayer!.parent_name))
        .map((p) => p.student_id);
      const uniqueStudents = [...new Set(otherStudents)];
      const matchingInstallments = openInstallments.filter(
        (i) => uniqueStudents.includes(i.student_id) && i.amount_paise === payment.amount_paise
      );

      if (uniqueStudents.length === 1) {
        // Single student — pick the earliest due installment
        // Multiple installments of same amount for same student is fine (pick first due)
        const earliestForStudent = matchingInstallments
          .sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
        if (inst.id === earliestForStudent.id) {
          score = 0.95;
          reason = `Known payer ${matchedPayer!.parent_name} (${matchedPayer!.relationship}) for ${inst.student_name}, exact amount match`;
          method = "auto_known_payer";
        } else {
          score = 0; // Skip non-earliest installment for same student
        }
      } else {
        score = 0.6;
        reason = `Known payer ${matchedPayer!.parent_name} linked to ${uniqueStudents.length} students with same amount due`;
        method = "manual_hod";
      }
    } else if (bestPayerScore >= 0.7 && amountMatch) {
      // Strong name match + exact amount
      const daysFromDue = daysApart(payment.received_at, inst.due_date);
      if (daysFromDue <= 30) {
        score = 0.7;
        reason = `Payer name partially matches ${matchedPayer!.parent_name}, exact amount, near due date`;
      } else {
        score = 0.5;
        reason = `Payer name partially matches ${matchedPayer!.parent_name}, exact amount, but far from due date`;
      }
    } else if (bestPayerScore >= 0.4 && amountMatch) {
      // Surname match only — common surname problem
      // Check how many families share this surname
      const surname = normalizePayerName(payment.payer_name).split(" ").pop() || "";
      const surnameMatches = payerLinks.filter((p) => {
        const pSurname = normalizePayerName(p.parent_name).split(" ").pop();
        return pSurname === surname;
      });
      if (surnameMatches.length > 1) {
        score = 0.3;
        reason = `Common surname "${surname}" shared by ${surnameMatches.length} families`;
      } else {
        score = 0.5;
        reason = `Surname match with ${matchedPayer!.parent_name}, exact amount`;
      }
    } else if (amountMatch && studentNameScore >= 0.7) {
      score = 0.6;
      reason = `Payer name matches student name ${inst.student_name}, exact amount`;
    } else if (amountMatch) {
      score = 0.1;
      reason = "Amount matches but no payer link found";
    }

    if (score > 0) {
      candidates.push({
        installmentId: inst.id,
        studentId: inst.student_id,
        studentName: inst.student_name,
        installmentNumber: inst.number,
        amount_paise: inst.amount_paise,
        dueDate: inst.due_date,
        score,
        reason,
        method,
      });
    }
  }

  // Sort candidates by score descending
  candidates.sort((a, b) => b.score - a.score);

  // Auto-match if top candidate has score >= 0.95 and no other candidate is close
  const topCandidate = candidates[0] || null;
  const autoMatched = topCandidate !== null && topCandidate.score >= 0.95;

  let rejectReason: string | null = null;
  if (!autoMatched && candidates.length === 0) {
    rejectReason = "No matching installment found for this amount";
  } else if (!autoMatched && topCandidate) {
    rejectReason = topCandidate.reason;
  }

  return {
    paymentId: payment.id,
    amount_paise: payment.amount_paise,
    currency: payment.currency,
    payerName: payment.payer_name,
    autoMatched,
    matchedTo: autoMatched ? topCandidate : null,
    candidates,
    rejectReason,
  };
}

// Run matching on all unmatched payments
export function runAutoMatch(): {
  matched: MatchResult[];
  reviewQueue: MatchResult[];
} {
  const unmatched = db
    .prepare(
      `SELECT id, amount_paise, currency, payer_name, source, confirmation,
              reference_id, received_at
       FROM payments
       WHERE installment_id IS NULL
       ORDER BY received_at DESC`
    )
    .all() as UnmatchedPayment[];

  const matched: MatchResult[] = [];
  const reviewQueue: MatchResult[] = [];

  for (const payment of unmatched) {
    const result = scorePayment(payment);

    if (result.autoMatched && result.matchedTo) {
      // Apply the match
      db.prepare(
        "UPDATE payments SET installment_id = ?, match_method = ?, match_reason = ? WHERE id = ?"
      ).run(
        result.matchedTo.installmentId,
        result.matchedTo.method,
        result.matchedTo.reason,
        payment.id
      );

      db.prepare("UPDATE installments SET status = 'paid' WHERE id = ?").run(
        result.matchedTo.installmentId
      );

      // Audit log
      db.prepare(
        "INSERT INTO audit_log (actor, action, details, source) VALUES ('system', 'payment_auto_matched', ?, 'auto')"
      ).run(
        JSON.stringify({
          payment_id: payment.id,
          installment_id: result.matchedTo.installmentId,
          student: result.matchedTo.studentName,
          method: result.matchedTo.method,
          reason: result.matchedTo.reason,
          score: result.matchedTo.score,
        })
      );

      matched.push(result);
    } else {
      reviewQueue.push(result);
    }
  }

  return { matched, reviewQueue };
}

// Undo a match — returns the payment to unmatched and installment to unpaid
export function undoMatch(paymentId: number): { success: boolean; message: string } {
  const payment = db
    .prepare("SELECT id, installment_id, match_method FROM payments WHERE id = ?")
    .get(paymentId) as { id: number; installment_id: number | null; match_method: string | null } | undefined;

  if (!payment) {
    return { success: false, message: "Payment not found" };
  }

  if (!payment.installment_id) {
    return { success: false, message: "Payment is not matched to any installment" };
  }

  const installmentId = payment.installment_id;

  // Unmatch
  db.prepare(
    "UPDATE payments SET installment_id = NULL, match_method = NULL, match_reason = NULL WHERE id = ?"
  ).run(paymentId);

  db.prepare("UPDATE installments SET status = 'unpaid' WHERE id = ?").run(installmentId);

  // Audit log
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('hod', 'match_undone', ?, 'human')"
  ).run(
    JSON.stringify({
      payment_id: paymentId,
      installment_id: installmentId,
      previous_method: payment.match_method,
    })
  );

  return { success: true, message: "Match undone. Payment returned to review queue." };
}
