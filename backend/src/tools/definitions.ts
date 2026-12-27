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
      "Get ALL families with overdue installments as a full list. ONLY use this when the HOD asks to see the overdue list as a whole (e.g. 'who is overdue?', 'show overdue families'). NEVER use this when asking about a specific student by name — use lookup_student instead. Returns a ranked list sorted by amount owed multiplied by days overdue.",
    input_schema: {
      type: "object" as const,
      properties: {},
      required: [],
    },
  },
  {
    name: "get_review_queue",
    description:
      "Get payments that haven't been matched to any student's installment. Each payment includes the AI's suggested student match (with reason and confidence score), other candidates, and why it wasn't auto-matched. Use this when the HOD asks about unmatched payments, payments needing review, or the review queue.",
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
  {
    name: "setup_student",
    description:
      "Set up a new student's fee plan. Creates the student, fee plan with GST calculation, installment schedule, and payer record. Use this when the HOD gives new student details like 'New student Aarav Mehta, SAT package ₹236,000, two installments, first due 1 Feb, father Rajesh Mehta pays'. If any required field is missing, ask the HOD for it before calling this tool.",
    input_schema: {
      type: "object" as const,
      properties: {
        student_name: {
          type: "string",
          description: "Full name of the student",
        },
        course: {
          type: "string",
          description: "Course name, e.g. 'SAT', 'IB Math'",
        },
        fee_amount: {
          type: "number",
          description: "Agreed fee in major currency units BEFORE GST (e.g. 236000 for ₹236,000)",
        },
        currency: {
          type: "string",
          description: "Currency code, e.g. 'INR', 'AED'",
        },
        gst_rate: {
          type: "number",
          description: "GST percentage. 18 for India, 0 for UAE/international",
        },
        num_installments: {
          type: "number",
          description: "Number of installments to split the fee into",
        },
        first_due_date: {
          type: "string",
          description: "First installment due date in YYYY-MM-DD format",
        },
        payer_name: {
          type: "string",
          description: "Name of the person or company paying",
        },
        payer_relationship: {
          type: "string",
          description: "Relationship to student: 'father', 'mother', 'company', etc.",
        },
        standard_fee: {
          type: "number",
          description: "Standard course price (before GST) if different from agreed fee. Omit if standard.",
        },
      },
      required: [
        "student_name", "course", "fee_amount", "currency", "gst_rate",
        "num_installments", "first_due_date", "payer_name", "payer_relationship",
      ],
    },
  },
  {
    name: "get_top_debtors",
    description:
      "Get families ranked by total amount owed (unpaid installments). Use this when the HOD asks 'who owes the most', 'biggest outstanding balances', 'top debtors', or 'which families owe the most'. Returns families sorted by total unpaid amount, highest first.",
    input_schema: {
      type: "object" as const,
      properties: {
        limit: {
          type: "number",
          description: "Max number of families to return. Default 20.",
        },
      },
      required: [],
    },
  },
  {
    name: "search_students",
    description:
      "Search and list students. Use this when the user asks about students in general: 'show all students', 'recent enrolments', 'students named Mehta', 'who signed up this month', 'list students'. Returns each student's name, course, enrollment date, and balance summary. Without a name filter, returns all students sorted by enrollment date (newest first).",
    input_schema: {
      type: "object" as const,
      properties: {
        name: {
          type: "string",
          description: "Optional name filter (partial match). E.g. 'Mehta', 'Shetty'",
        },
        sort: {
          type: "string",
          enum: ["recent", "alphabetical"],
          description: "Sort order: 'recent' (newest enrolment first, default) or 'alphabetical'",
        },
        limit: {
          type: "number",
          description: "Max number of students to return. Default is all.",
        },
      },
      required: [],
    },
  },
];

export default tools;
