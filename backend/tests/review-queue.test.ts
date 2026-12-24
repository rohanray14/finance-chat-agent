import { describe, it, expect, afterAll } from "vitest";
import db from "../src/db/connection";
import {
  getReviewQueue,
  confirmMatch,
  addPayerNote,
  escalateToFinance,
} from "../src/tools/handlers";

// Clean up mutations after all tests so other test files aren't affected
afterAll(() => {
  // Undo the confirmMatch (payment 3 → installment 2)
  db.prepare("UPDATE payments SET installment_id = NULL, match_method = NULL, match_reason = NULL WHERE id = 3").run();
  db.prepare("UPDATE installments SET status = 'unpaid' WHERE id = 2").run();
});

// =============================================================================
// FIN-49: Approve unsure payment matches
// =============================================================================

describe("FIN-49: Review queue", () => {
  // Given unsure payments exist
  // When the HOD opens the review queue
  // Then they see each payment with a suggestion and reason

  it("returns unmatched payments with suggestions", () => {
    const result = getReviewQueue();
    expect(result.found).toBe(true);
    expect(result.payments!.length).toBeGreaterThan(0);
  });

  it("includes suggestion and reason for R Mehta payment", () => {
    const result = getReviewQueue();
    const rMehta = result.payments!.find(
      (p: { payerName: string }) => p.payerName === "R Mehta"
    );
    expect(rMehta).toBeTruthy();
    expect(rMehta.rejectReason).toBeTruthy();
    // Should have at least one candidate suggestion
    expect(rMehta.suggestion || rMehta.otherCandidates.length).toBeTruthy();
  });

  it("includes amount, payer name, source for each payment", () => {
    const result = getReviewQueue();
    const first = result.payments![0];
    expect(first.amount).toBeTruthy();
    expect(first.payerName).toBeTruthy();
    expect(first.source).toBeTruthy();
    expect(first.receivedAt).toBeTruthy();
  });
});

describe("FIN-49: Confirm match", () => {
  // Given a payment from "R Mehta" with suggestion "Aarav Mehta, second SAT installment"
  // When the HOD confirms the suggestion
  // Then the payment is linked and the installment is marked paid

  it("confirms a match and marks installment paid", () => {
    // Payment 3 is R Mehta (₹139,240), installment 2 is Aarav's second
    const result = confirmMatch({ payment_id: 3, installment_id: 2 });
    expect(result.success).toBe(true);
    expect(result.studentName).toBe("Aarav Mehta");

    // Verify the payment is now matched
    const payment = db
      .prepare("SELECT installment_id, match_method FROM payments WHERE id = 3")
      .get() as { installment_id: number; match_method: string };
    expect(payment.installment_id).toBe(2);
    expect(payment.match_method).toBe("manual_hod");

    // Verify the installment is paid
    const inst = db
      .prepare("SELECT status FROM installments WHERE id = 2")
      .get() as { status: string };
    expect(inst.status).toBe("paid");
  });

  it("records confirmation in audit log", () => {
    const logs = db
      .prepare("SELECT * FROM audit_log WHERE action = 'payment_matched' AND actor = 'hod'")
      .all();
    expect(logs.length).toBeGreaterThan(0);
  });

  it("rejects duplicate match", () => {
    const result = confirmMatch({ payment_id: 3, installment_id: 2 });
    expect(result.success).toBe(false);
    expect(result.message).toContain("already matched");
  });
});

describe("FIN-49: Add payer note", () => {
  // Given the HOD says "R Mehta is Rajesh Mehta, Aarav's father"
  // When the note is saved
  // Then future payments from R Mehta will suggest Aarav

  it("adds a note to an existing payer", () => {
    const result = addPayerNote({
      payer_name: "Rajesh Mehta",
      student_id: 1,
      note: "Also goes by R Mehta on bank transfers",
    });
    expect(result.success).toBe(true);

    // Verify the note was saved
    const parent = db
      .prepare("SELECT notes FROM parents WHERE name = 'Rajesh Mehta' AND student_id = 1")
      .get() as { notes: string };
    expect(parent.notes).toContain("R Mehta");
  });

  it("creates a new payer link if none exists", () => {
    const result = addPayerNote({
      payer_name: "R Mehta",
      student_id: 1,
      note: "Rajesh Mehta's short name used on NEFT",
    });
    expect(result.success).toBe(true);

    // Verify a new parent entry was created
    const parent = db
      .prepare("SELECT * FROM parents WHERE name LIKE '%R Mehta%' AND student_id = 1")
      .all();
    expect(parent.length).toBeGreaterThan(0);
  });
});

describe("FIN-49: Escalate to finance", () => {
  // Given the HOD is unsure who a payment is for
  // When they escalate it
  // Then it's logged for the finance lead

  it("escalates a payment with a note", () => {
    const result = escalateToFinance({
      payment_id: 4,
      note: "No payer name, cannot identify. Please check bank statement.",
    });
    expect(result.success).toBe(true);
  });

  it("records escalation in audit log", () => {
    const logs = db
      .prepare("SELECT * FROM audit_log WHERE action = 'escalated_to_finance'")
      .all() as Array<{ details: string }>;
    expect(logs.length).toBeGreaterThan(0);
    const details = JSON.parse(logs[0].details);
    expect(details.payment_id).toBe(4);
    expect(details.note).toContain("bank statement");
  });
});
