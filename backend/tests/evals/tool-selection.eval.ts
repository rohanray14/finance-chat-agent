import { describe, it, expect } from "vitest";
import { chat } from "../../src/services/agent";

// =============================================================================
// Tool selection evals
//
// Does the AI call the right tool(s) for a given question?
// This is the cheapest eval (we only check toolsCalled, not response content)
// and the highest-signal: if the wrong tool is called, everything downstream
// is wrong too.
// =============================================================================

interface ToolCase {
  question: string;
  expectTools: string[];         // must all appear in toolsCalled
  expectNotTools?: string[];     // must NOT appear
}

const cases: ToolCase[] = [
  // --- Payment status queries ---
  {
    question: "Has Aarav paid?",
    expectTools: ["lookup_student", "get_payment_status"],
  },
  {
    question: "What's Priya Sharma's balance?",
    expectTools: ["lookup_student", "get_payment_status"],
  },
  {
    question: "How much does Arjun Patel owe?",
    expectTools: ["lookup_student", "get_payment_status"],
  },

  // --- Overdue queries ---
  {
    question: "Who's overdue?",
    expectTools: ["get_overdue_families"],
    expectNotTools: ["lookup_student"],
  },
  {
    question: "Which families haven't paid?",
    expectTools: ["get_overdue_families"],
  },
  {
    question: "Show me families that are behind on payments",
    expectTools: ["get_overdue_families"],
  },

  // --- Review queue ---
  {
    question: "Show me the review queue",
    expectTools: ["get_review_queue"],
  },
  {
    question: "Any payments need matching?",
    expectTools: ["get_review_queue"],
  },
  {
    question: "What unmatched payments do we have?",
    expectTools: ["get_review_queue"],
  },

  // --- Payer search ---
  {
    question: "Who is Rajesh Mehta?",
    expectTools: ["search_by_payer"],
  },
  {
    question: "Who is this payment from K S Trading for?",
    expectTools: ["search_by_payer"],
  },

  // --- Student list / search ---
  {
    question: "Show me all students",
    expectTools: ["search_students"],
    expectNotTools: ["lookup_student"],
  },
  {
    question: "Show recent enrolments",
    expectTools: ["search_students"],
  },
  {
    question: "Who signed up this month?",
    expectTools: ["search_students"],
  },
  {
    question: "Show me students named Mehta",
    expectTools: ["search_students"],
  },

  // --- Auto-matching ---
  {
    question: "Run matching on all payments",
    expectTools: ["run_auto_match"],
  },
];

describe("Tool selection", () => {
  for (const tc of cases) {
    it(`"${tc.question}" → calls ${tc.expectTools.join(", ")}`, async () => {
      const result = await chat(tc.question);

      for (const tool of tc.expectTools) {
        expect(
          result.toolsCalled,
          `Expected tool "${tool}" to be called for "${tc.question}". Got: [${result.toolsCalled.join(", ")}]`
        ).toContain(tool);
      }

      if (tc.expectNotTools) {
        for (const tool of tc.expectNotTools) {
          expect(
            result.toolsCalled,
            `Tool "${tool}" should NOT be called for "${tc.question}"`
          ).not.toContain(tool);
        }
      }
    });
  }
});
