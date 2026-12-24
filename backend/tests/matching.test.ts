import { describe, it, expect, beforeAll } from "vitest";
import db from "../src/db/connection";
import { scorePayment, runAutoMatch, undoMatch } from "../src/services/matching";

// These tests use fresh unmatched payments from seed data.
// Payment 3: "R Mehta" ₹139,240 — ambiguous surname
// Payment 4: no payer name, ₹59,000
// Payment 5: Rajat Agarwal ₹112,100 with reference_id "student_3_installment_6" (Omkar)
// Payment 6: Rajat Agarwal ₹112,100 no reference (known payer for Omkar)

interface PaymentRow {
  id: number;
  amount_paise: number;
  currency: string;
  payer_name: string | null;
  source: string;
  confirmation: string;
  reference_id: string | null;
  received_at: string;
}

function getPayment(id: number): PaymentRow {
  return db
    .prepare("SELECT id, amount_paise, currency, payer_name, source, confirmation, reference_id, received_at FROM payments WHERE id = ?")
    .get(id) as PaymentRow;
}

// =============================================================================
// FIN-14: Automatic payment matching
// =============================================================================

describe("FIN-14: Reference-based matching", () => {
  // Given a payment made from a payment page with a reference to Omkar's second installment
  // When it arrives
  // Then it is matched automatically with no review needed

  it("auto-matches payment with reference_id (score = 1.0)", () => {
    const payment = getPayment(5);
    const result = scorePayment(payment);
    expect(result.autoMatched).toBe(true);
    expect(result.matchedTo).not.toBeNull();
    expect(result.matchedTo!.studentName).toBe("Omkar Desai");
    expect(result.matchedTo!.installmentNumber).toBe(2);
    expect(result.matchedTo!.score).toBe(1.0);
    expect(result.matchedTo!.method).toBe("auto_reference");
  });
});

describe("FIN-14: Known payer matching", () => {
  // Given Rajat Agarwal is the recorded payer for Omkar, and Omkar has ₹112,100 due
  // When a ₹112,100 NEFT from Rajat Agarwal arrives
  // Then it is matched to Omkar's installment automatically

  it("auto-matches known payer with exact amount (score >= 0.95)", () => {
    const payment = getPayment(6);
    const result = scorePayment(payment);
    expect(result.autoMatched).toBe(true);
    expect(result.matchedTo).not.toBeNull();
    expect(result.matchedTo!.studentName).toBe("Omkar Desai");
    expect(result.matchedTo!.score).toBeGreaterThanOrEqual(0.95);
    expect(result.matchedTo!.method).toBe("auto_known_payer");
    expect(result.matchedTo!.reason).toContain("Known payer");
  });
});

describe("FIN-14: Ambiguous surname — not auto-matched", () => {
  // Given "Mehta" is the surname of payers in multiple families, and payment is from "R Mehta"
  // When it is imported
  // Then it is not matched automatically

  it("does not auto-match ambiguous 'R Mehta' payment", () => {
    const payment = getPayment(3);
    const result = scorePayment(payment);
    expect(result.autoMatched).toBe(false);
    expect(result.rejectReason).toBeTruthy();
  });

  it("includes candidates with reasons for R Mehta", () => {
    const payment = getPayment(3);
    const result = scorePayment(payment);
    expect(result.candidates.length).toBeGreaterThan(0);
    // All candidates should have score < 0.95
    for (const c of result.candidates) {
      expect(c.score).toBeLessThan(0.95);
    }
  });
});

describe("FIN-14: No payer name — not auto-matched", () => {
  // Given a ₹59,000 payment with no payer name
  // When it is imported
  // Then it is not matched automatically

  it("does not auto-match payment with no payer name", () => {
    const payment = getPayment(4);
    const result = scorePayment(payment);
    expect(result.autoMatched).toBe(false);
    expect(result.rejectReason).toBe("No payer name on payment");
  });
});

describe("FIN-14: Run auto-match batch", () => {
  it("matches clear payments and queues uncertain ones", () => {
    const { matched, reviewQueue } = runAutoMatch();
    // Payment 5 (reference) and 6 (known payer) should auto-match
    expect(matched.length).toBeGreaterThanOrEqual(2);
    // Payment 3 (R Mehta) and 4 (no name) should go to review
    expect(reviewQueue.length).toBeGreaterThanOrEqual(2);
  });

  it("records auto-matches in audit log", () => {
    const logs = db
      .prepare("SELECT * FROM audit_log WHERE action = 'payment_auto_matched'")
      .all() as Array<{ details: string }>;
    expect(logs.length).toBeGreaterThanOrEqual(2);
    const details = JSON.parse(logs[0].details);
    expect(details.method).toBeTruthy();
    expect(details.reason).toBeTruthy();
  });
});

describe("FIN-14: Undo match", () => {
  it("undoes a matched payment", () => {
    // Payment 5 was auto-matched above — undo it
    const result = undoMatch(5);
    expect(result.success).toBe(true);

    // Verify payment is unmatched
    const payment = db
      .prepare("SELECT installment_id FROM payments WHERE id = 5")
      .get() as { installment_id: number | null };
    expect(payment.installment_id).toBeNull();

    // Verify installment is back to unpaid
    const inst = db
      .prepare("SELECT status FROM installments WHERE id = 6")
      .get() as { status: string };
    expect(inst.status).toBe("unpaid");
  });

  it("records undo in audit log", () => {
    const logs = db
      .prepare("SELECT * FROM audit_log WHERE action = 'match_undone'")
      .all();
    expect(logs.length).toBeGreaterThan(0);
  });

  it("returns error for non-existent payment", () => {
    const result = undoMatch(999);
    expect(result.success).toBe(false);
  });
});

describe("FIN-14: Safety — no wrong matches", () => {
  it("never auto-matches with score below 0.95", () => {
    // Score all unmatched payments and verify none with score < 0.95 are auto-matched
    const unmatched = db
      .prepare("SELECT id, amount_paise, currency, payer_name, source, confirmation, reference_id, received_at FROM payments WHERE installment_id IS NULL")
      .all() as PaymentRow[];

    for (const payment of unmatched) {
      const result = scorePayment(payment);
      if (result.autoMatched) {
        expect(result.matchedTo!.score).toBeGreaterThanOrEqual(0.95);
      }
    }
  });
});
