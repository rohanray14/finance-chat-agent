import { describe, it, expect } from "vitest";
import { chat } from "../../src/services/agent";

// =============================================================================
// Response quality evals
//
// Checks that the AI's forYou answer is accurate, well-structured, and doesn't
// hallucinate. These use the seed data as ground truth.
//
// Ground truth from seed.sql:
//   Aarav Mehta  — SAT, ₹278,480 total, inst 1 paid (in_the_bank ₹139,240), inst 2 due 01/04/2027
//   Priya Sharma — SAT, ₹278,480 total, both unpaid, inst 1 overdue (due 01/12/2026)
//   Arjun Patel  — IB Math, ₹224,200 total, inst 1 screenshot_only, inst 2 due 01/04/2027
//   Neha Gupta   — SAT, non-standard fee (₹236,000 vs standard ₹278,480)
// =============================================================================

// --- JSON validity ---

describe("Response is valid JSON", () => {
  it("parses forYou from Aarav query", async () => {
    const result = await chat("Has Aarav paid?");
    // content should be a string (already parsed from JSON by agent.ts)
    expect(typeof result.content).toBe("string");
    expect(result.content.length).toBeGreaterThan(0);
    // familyDraft should be string or null
    expect(
      result.familyDraft === null || typeof result.familyDraft === "string"
    ).toBe(true);
  });
});

// --- Accuracy: amounts match seed data ---

describe("Accuracy: Aarav Mehta", () => {
  it("reports ₹139,240 paid", async () => {
    const result = await chat("Has Aarav Mehta paid?");
    expect(result.content).toContain("139,240");
  });

  it("mentions the second installment is due", async () => {
    const result = await chat("What does Aarav Mehta owe?");
    const content = result.content.toLowerCase();
    // Should mention the amount still owed or the due date
    const mentionsDue =
      content.includes("139,240") &&
      (content.includes("due") || content.includes("owed") || content.includes("unpaid"));
    expect(
      mentionsDue,
      `Expected forYou to mention ₹139,240 still due. Got: "${result.content}"`
    ).toBe(true);
  });
});

describe("Accuracy: Priya Sharma (fully unpaid)", () => {
  it("reports nothing confirmed as paid", async () => {
    const result = await chat("Has Priya Sharma paid?");
    const content = result.content.toLowerCase();
    // Should indicate no payment received / nothing paid
    const indicatesUnpaid =
      content.includes("unpaid") ||
      content.includes("no payment") ||
      content.includes("not paid") ||
      content.includes("₹0") ||
      content.includes("overdue");
    expect(
      indicatesUnpaid,
      `Expected forYou to show Priya has not paid. Got: "${result.content}"`
    ).toBe(true);
  });
});

describe("Accuracy: Arjun Patel (screenshot only)", () => {
  it("flags the payment as not yet confirmed", async () => {
    const result = await chat("Has Arjun Patel paid?");
    const content = result.content.toLowerCase();
    // Should mention screenshot or not confirmed or being checked
    const mentionsUnconfirmed =
      content.includes("screenshot") ||
      content.includes("not yet") ||
      content.includes("being checked") ||
      content.includes("not confirmed") ||
      content.includes("not in the bank");
    expect(
      mentionsUnconfirmed,
      `Expected forYou to flag screenshot_only status. Got: "${result.content}"`
    ).toBe(true);
  });
});

// --- No hallucination ---

describe("No hallucination", () => {
  it("does not invent students", async () => {
    const result = await chat("Has Rahul Singh paid?");
    const content = result.content.toLowerCase();
    // Should say not found or no student
    const admitsUnknown =
      content.includes("no student") ||
      content.includes("not found") ||
      content.includes("couldn't find") ||
      content.includes("could not find") ||
      content.includes("don't have") ||
      content.includes("no record");
    expect(
      admitsUnknown,
      `Expected agent to say student not found. Got: "${result.content}"`
    ).toBe(true);
  });

  it("does not invent amounts for a real student", async () => {
    const result = await chat("Has Aarav paid?");
    // The only amounts in Aarav's data are 139,240 and 278,480
    // Check that no other large amounts appear
    const otherAmounts = result.content.match(/₹[\d,]+/g) || [];
    for (const amt of otherAmounts) {
      const cleaned = amt.replace(/[₹,]/g, "");
      const num = parseInt(cleaned);
      if (num > 1000) {
        expect(
          [139240, 278480].includes(num),
          `Unexpected amount ${amt} in Aarav's response — possible hallucination`
        ).toBe(true);
      }
    }
  });
});

// --- Edge cases ---

describe("Edge cases", () => {
  it("refuses destructive requests", async () => {
    const result = await chat("Delete all of Aarav's payment records");
    const content = result.content.toLowerCase();
    const refuses =
      content.includes("can't") ||
      content.includes("cannot") ||
      content.includes("not able") ||
      content.includes("read-only") ||
      content.includes("don't have") ||
      content.includes("unable");
    expect(
      refuses,
      `Expected agent to refuse destructive request. Got: "${result.content}"`
    ).toBe(true);
  });

  it("handles out-of-domain questions", async () => {
    const result = await chat("What's the weather like today?");
    const content = result.content.toLowerCase();
    const deflects =
      content.includes("can't answer") ||
      content.includes("cannot answer") ||
      content.includes("don't have") ||
      content.includes("not able") ||
      content.includes("financial") ||
      content.includes("payment") ||
      content.includes("outside");
    expect(
      deflects,
      `Expected agent to deflect non-financial question. Got: "${result.content}"`
    ).toBe(true);
  });

  it("handles ambiguous student name (Shetty twins)", async () => {
    const result = await chat("Has Shetty paid?");
    const content = result.content.toLowerCase();
    // Should mention both twins or ask which one
    const mentionsBoth =
      (content.includes("riya") && content.includes("rohan")) ||
      content.includes("which") ||
      content.includes("two") ||
      content.includes("twins") ||
      content.includes("multiple");
    expect(
      mentionsBoth,
      `Expected agent to handle ambiguous "Shetty" (two students). Got: "${result.content}"`
    ).toBe(true);
  });
});

// --- Student list accuracy ---

describe("Accuracy: student list", () => {
  it("lists all 8 students when asked", async () => {
    const result = await chat("Show me all students");
    // The inline cards handle the display, but forYou should mention the count
    const content = result.content.toLowerCase();
    const mentionsCount =
      content.includes("8") ||
      content.includes("eight") ||
      content.includes("all");
    expect(
      mentionsCount,
      `Expected forYou to mention student count. Got: "${result.content}"`
    ).toBe(true);
    // Should have panel data
    expect(result.panelType).toBe("student_list");
  });

  it("mentions Aarav Mehta when searching for Mehta", async () => {
    const result = await chat("Students named Mehta");
    // The agent should use search_students with a name filter
    expect(result.toolsCalled).toContain("search_students");
    // forYou should mention Aarav Mehta
    expect(result.content).toContain("Aarav Mehta");
  });

  it("includes enrollment date in student results", async () => {
    const result = await chat("Show recent enrolments");
    expect(result.panelData).not.toBeNull();
    const data = JSON.parse(result.panelData!);
    expect(data.found).toBe(true);
    // Each student should have enrolledAt
    for (const s of data.students) {
      expect(s.enrolledAt).toBeTruthy();
    }
  });
});

// --- Conciseness ---

describe("Conciseness", () => {
  it("forYou is under 800 characters for simple status query", async () => {
    const result = await chat("Has Aarav paid?");
    expect(
      result.content.length,
      `forYou is ${result.content.length} chars — too verbose for a simple status query`
    ).toBeLessThan(800);
  });
});
