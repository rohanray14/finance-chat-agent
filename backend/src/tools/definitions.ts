import Anthropic from "@anthropic-ai/sdk";

// These are the tools we offer Claude — it picks which ones to call.
// Each tool has a name, description, and input schema (what arguments it expects).
// Claude reads these descriptions to decide which tool fits the user's question.

const tools: Anthropic.Tool[] = [
  {
    name: "lookup_student",
    description:
      "Search for a student by name. Returns the student's details including their course and status. Use this when the user mentions a student's name.",
    input_schema: {
      type: "object" as const,
      properties: {
        name: {
          type: "string",
          description: "The student name to search for (partial match supported)",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "get_payment_status",
    description:
      "Get a student's full payment status: fee plan, installments, what's paid, what's owed, and next due date. Each payment includes its confirmation level (screenshot_only, seen_by_gateway, in_the_bank). Use this after looking up a student to answer questions about whether they've paid.",
    input_schema: {
      type: "object" as const,
      properties: {
        student_id: {
          type: "number",
          description: "The student's ID from lookup_student",
        },
      },
      required: ["student_id"],
    },
  },
  {
    name: "get_overdue_families",
    description:
      "Get all families with overdue installments. Returns a ranked list sorted by amount owed multiplied by days overdue. Each entry includes the student, amount owed, days overdue, and reminder history. An installment is overdue if it's unpaid and past its due date.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "get_unmatched_payments",
    description:
      "Get payments that haven't been matched to any student's installment. These need HOD review. Each payment shows the amount, payer name (may be blank), source, and date.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "search_by_payer",
    description:
      "Search for students linked to a payer name. Use this when the user asks who a payment from a specific person is for, e.g. 'Who is Rajesh Mehta?'",
    input_schema: {
      type: "object" as const,
      properties: {
        payer_name: {
          type: "string",
          description: "The payer's name to search for",
        },
      },
      required: ["payer_name"],
    },
  },
  {
    name: "run_auto_match",
    description:
      "Run automatic payment matching on all unmatched payments. Payments with a clear match (score >= 0.95) are matched automatically. Others go to the review queue. Returns how many were matched and how many need review. Use this when the HOD asks to run matching or check unmatched payments.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "undo_match",
    description:
      "Undo an automatic payment match. Returns the payment to unmatched and the installment to unpaid. Use this when the HOD says a match is wrong.",
    input_schema: {
      type: "object" as const,
      properties: {
        payment_id: {
          type: "number",
          description: "The payment ID to unmatch",
        },
      },
      required: ["payment_id"],
    },
  },
  {
    name: "get_review_queue",
    description:
      "Get the payment review queue — payments that couldn't be automatically matched. Each payment includes the AI's suggested student match (with reason and confidence score), other candidates, and why it wasn't auto-matched. Use this when the HOD asks about payments needing review.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "confirm_match",
    description:
      "Confirm a suggested payment match. Links the payment to the installment and marks it as paid. Use this when the HOD confirms 'yes, that payment is for this student'.",
    input_schema: {
      type: "object" as const,
      properties: {
        payment_id: {
          type: "number",
          description: "The payment ID to match",
        },
        installment_id: {
          type: "number",
          description: "The installment ID to match it to",
        },
      },
      required: ["payment_id", "installment_id"],
    },
  },
  {
    name: "add_payer_note",
    description:
      "Add a note about a payer's identity, e.g. 'Rajesh Mehta is Aarav's father'. This saves to the family map so future payments from this payer match more easily. Use this when the HOD identifies who a payer is.",
    input_schema: {
      type: "object" as const,
      properties: {
        payer_name: {
          type: "string",
          description: "The payer's name as it appears on the payment",
        },
        student_id: {
          type: "number",
          description: "The student this payer is linked to",
        },
        note: {
          type: "string",
          description: "The note, e.g. 'Father of Aarav'",
        },
      },
      required: ["payer_name", "student_id", "note"],
    },
  },
  {
    name: "escalate_to_finance",
    description:
      "Send a payment to the finance lead for review. Use this when the HOD is unsure who a payment is for and wants the finance lead to handle it.",
    input_schema: {
      type: "object" as const,
      properties: {
        payment_id: {
          type: "number",
          description: "The payment ID to escalate",
        },
        note: {
          type: "string",
          description: "A note for the finance lead about why this needs review",
        },
      },
      required: ["payment_id", "note"],
    },
  },
];

export default tools;
