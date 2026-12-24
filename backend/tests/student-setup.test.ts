import { describe, it, expect } from "vitest";
import db from "../src/db/connection";
import { setupStudent } from "../src/tools/handlers";

// =============================================================================
// FIN-48: New student setup
// =============================================================================

describe("FIN-48: Standard SAT student setup", () => {
  // Given a new SAT student in India on a ₹236,000 package paid in two installments
  // When I submit the setup
  // Then a fee plan is created with two installments of ₹139,240 (₹118,000 + ₹21,240 GST)

  it("creates student with correct fee plan and GST", () => {
    const result = setupStudent({
      student_name: "Test Student",
      course: "SAT",
      fee_amount: 236000,
      currency: "INR",
      gst_rate: 18,
      num_installments: 2,
      first_due_date: "2027-02-01",
      payer_name: "Test Father",
      payer_relationship: "father",
    });

    expect(result.success).toBe(true);
    expect(result.student!.name).toBe("Test Student");
    expect(result.student!.course).toBe("SAT");
    expect(result.feePlan!.totalFee).toBe("₹278,480");
    expect(result.feePlan!.baseFee).toBe("₹236,000");
    expect(result.feePlan!.gst).toBe("₹42,480");
    expect(result.feePlan!.gstRate).toBe("18%");
    expect(result.feePlan!.isStandardFee).toBe(true);
  });

  it("creates correct installments", () => {
    const result = setupStudent({
      student_name: "Installment Test",
      course: "SAT",
      fee_amount: 236000,
      currency: "INR",
      gst_rate: 18,
      num_installments: 2,
      first_due_date: "2027-02-01",
      payer_name: "Parent",
      payer_relationship: "father",
    });

    expect(result.installments).toHaveLength(2);
    expect(result.installments![0].number).toBe(1);
    expect(result.installments![0].dueDate).toBe("01/02/2027");
    expect(result.installments![1].number).toBe(2);
    // Second installment 2 months later
    expect(result.installments![1].dueDate).toBe("01/04/2027");
  });

  it("records payer correctly", () => {
    const result = setupStudent({
      student_name: "Payer Test",
      course: "IB Math",
      fee_amount: 190000,
      currency: "INR",
      gst_rate: 18,
      num_installments: 2,
      first_due_date: "2027-03-01",
      payer_name: "Payer Corp",
      payer_relationship: "company",
    });

    expect(result.payer!.name).toBe("Payer Corp");
    expect(result.payer!.relationship).toBe("company");

    // Verify in DB
    const parent = db
      .prepare("SELECT * FROM parents WHERE name = 'Payer Corp'")
      .get() as { is_payer: number; relationship: string };
    expect(parent.is_payer).toBe(1);
    expect(parent.relationship).toBe("company");
  });
});

describe("FIN-48: Dubai student (no GST)", () => {
  // Given a new IB student in Dubai paying in AED
  // When I submit the setup for a 10-hour block
  // Then the plan shows the price in AED with no GST

  it("creates plan with 0% GST for AED", () => {
    const result = setupStudent({
      student_name: "Dubai Student",
      course: "IB Math",
      fee_amount: 5000,
      currency: "AED",
      gst_rate: 0,
      num_installments: 1,
      first_due_date: "2027-03-01",
      payer_name: "Dubai Parent",
      payer_relationship: "father",
    });

    expect(result.success).toBe(true);
    expect(result.feePlan!.totalFee).toBe("AED5,000");
    expect(result.feePlan!.gst).toBe("AED0");
    expect(result.feePlan!.gstRate).toBe("0%");
  });
});

describe("FIN-48: Non-standard fee", () => {
  // Given I agreed a fee lower than the standard price
  // When I submit the setup
  // Then the plan is marked non-standard

  it("flags non-standard fee with standard amount", () => {
    const result = setupStudent({
      student_name: "Discount Student",
      course: "SAT",
      fee_amount: 200000,
      currency: "INR",
      gst_rate: 18,
      num_installments: 2,
      first_due_date: "2027-02-01",
      payer_name: "Discount Parent",
      payer_relationship: "father",
      standard_fee: 236000,
    });

    expect(result.success).toBe(true);
    expect(result.feePlan!.isStandardFee).toBe(false);
    expect(result.feePlan!.standardFee).toBe("₹278,480");
    expect(result.feePlan!.totalFee).toBe("₹236,000");
  });
});

describe("FIN-48: Validation", () => {
  // Given I leave out required fields
  // When I submit
  // Then it fails and tells me which fields are missing

  it("rejects setup with missing fields", () => {
    const result = setupStudent({
      student_name: "Incomplete",
      course: "",
      fee_amount: 0,
      currency: "INR",
      gst_rate: 18,
      num_installments: 0,
      first_due_date: "",
      payer_name: "",
      payer_relationship: "father",
    });

    expect(result.success).toBe(false);
    expect(result.missing).toBeTruthy();
    expect(result.missing!.length).toBeGreaterThan(0);
  });
});

describe("FIN-48: Audit log", () => {
  it("records setup in audit log", () => {
    const logs = db
      .prepare("SELECT * FROM audit_log WHERE action = 'student_setup'")
      .all() as Array<{ details: string; actor: string }>;

    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].actor).toBe("hod");
    const details = JSON.parse(logs[0].details);
    expect(details.student_name).toBeTruthy();
    expect(details.course).toBeTruthy();
  });
});
