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
    name: "mark_reminder_sent",
    description:
      "Mark that a reminder was sent to a family for an overdue installment. Use this when the HOD says they sent or copied a reminder. The tone (gentle/firm/escalation) is determined automatically from how many days overdue.",
    input_schema: {
      type: "object" as const,
      properties: {
        student_id: {
          type: "number",
          description: "The student's ID",
        },
        installment_id: {
          type: "number",
          description: "The overdue installment's ID",
        },
      },
      required: ["student_id", "installment_id"],
    },
  },
  {
    name: "record_promise",
    description:
      "Record that a family promised to pay by a specific date. The family will be hidden from the overdue list until that date. Use this when the HOD says a parent promised to pay.",
    input_schema: {
      type: "object" as const,
      properties: {
        student_id: {
          type: "number",
          description: "The student's ID",
        },
        note: {
          type: "string",
          description: "What the HOD noted, e.g. 'Spoke to mother, paying Friday'",
        },
        promise_date: {
          type: "string",
          description: "The date the parent promised to pay by (YYYY-MM-DD)",
        },
      },
      required: ["student_id", "note", "promise_date"],
    },
  },
  {
    name: "log_overdue_note",
    description:
      "Log a note about an overdue family without a promise date. Use this when the HOD wants to record something about a family, e.g. 'Called, no answer' or 'Family travelling'.",
    input_schema: {
      type: "object" as const,
      properties: {
        student_id: {
          type: "number",
          description: "The student's ID",
        },
        note: {
          type: "string",
          description: "The note to log",
        },
      },
      required: ["student_id", "note"],
    },
  },
];

export default tools;
