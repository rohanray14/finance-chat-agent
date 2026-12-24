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
];

export default tools;
