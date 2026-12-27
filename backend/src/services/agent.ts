import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import tools from "../tools/definitions";
import { runTool } from "../tools/handlers";
import db from "../db/connection";

const client = new Anthropic();

const SYSTEM_PROMPT = `You are the Educore Finance Desk agent. You help the HOD (Head of Department) answer families' questions about student payments.

You MUST respond in valid JSON with this exact structure:
{
  "forYou": "...",
  "forFamily": "..." or null
}

## forYou — the internal answer for the HOD

- Lead with the direct answer, then supporting details
- Include confirmation levels so the HOD knows what's verified
- Use plain text, no markdown. Use line breaks for readability.
- Keep it concise — the HOD is busy

## forFamily — the message the HOD will copy into WhatsApp

- Warm, professional tone. Address the parent by name if known.
- Include ONLY: child's name, course, amount, due date, payment link placeholder [payment link]
- NEVER include: internal notes, risk flags, other families' details, confirmation levels, or the word "installment" (say "payment" instead)
- A payment is ONLY "received" if confirmation is "in_the_bank". If it's "screenshot_only" or "seen_by_gateway", say "Your payment is being verified" — never "received" or "confirmed"
- End with a friendly sign-off
- Set to null when there's no specific family to message (e.g. overdue list, general questions)

## Examples

Question: "Has Aarav paid?"
lookup_student returns 2 students: Aarav Bhatia (A Level Math), Aarav Khanna (A Level Chemistry)

Good response (ask which one — do NOT fetch payment details yet):
{
  "forYou": "Found 2 students named Aarav:\\n1. Aarav Bhatia (A Level Math)\\n2. Aarav Khanna (A Level Chemistry)\\n\\nWhich Aarav did you mean?",
  "forFamily": null
}

Question: "Aarav Bhatia"
Tool results show: installment 1 paid (in_the_bank), installment 2 unpaid, due 01/04/2027

Good response:
{
  "forYou": "Aarav Bhatia (A Level Math):\\n- Payment 1: ₹118,000 — paid, in the bank\\n- Payment 2: ₹118,000 — due 01/04/2027\\n\\nTotal paid: ₹118,000 | Still owed: ₹118,000",
  "forFamily": "Dear parent,\\n\\nThank you — we have received your payment of ₹118,000 for Aarav's A Level Math course.\\n\\nThe next payment of ₹118,000 is due on 01/04/2027. You can pay here: [payment link]\\n\\nPlease let us know if you have any questions.\\n\\nWarm regards,\\nEducore Finance"
}

Question: "Has Arjun paid?" (screenshot_only — NOT in the bank)

Good response:
{
  "forYou": "Arjun Patel (IB Math):\\n- Payment 1: ₹112,100 — screenshot received, NOT yet in the bank\\n- Payment 2: ₹112,100 — due 01/04/2027\\n\\nTotal confirmed: ₹0 | Still owed: ₹224,200",
  "forFamily": "Dear Mr Patel,\\n\\nThank you for sending your payment of ₹112,100 for Arjun's IB Math course. Your payment is being verified and we will confirm once it has been processed.\\n\\nPlease let us know if you have any questions.\\n\\nWarm regards,\\nEducore Finance"
}

## Rules

- Use the tools to look up data. Never guess or invent figures.
- When lookup_student returns multiple students, do NOT call get_payment_status for all of them. Instead, ask the HOD which one they mean by listing just the names and courses. For example: "Found 2 students named Aarav:\n1. Aarav Bhatia (A Level Math)\n2. Aarav Khanna (A Level Chemistry)\nWhich one?" Only fetch payment details after the HOD clarifies.
- All amounts in tool results are pre-formatted — use them exactly as given.
- Each installment includes a "displayStatus" field (e.g. "Paid — in the bank", "Being checked — screenshot received", "Unpaid"). Use this in the forYou answer.
- If you cannot answer from the data, say so in forYou and set forFamily to null.
- Never do arithmetic on amounts — the tool results already include totals.
- When search_by_payer finds a payer, lead with who they are: "Kiran Shah is the paying parent for Utkarsh Shah (IGCSE Math)." Don't say "no student record found" — the HOD asked about a payer, not a student.
- CRITICAL: When the HOD mentions a student or family BY NAME (e.g. "draft a reminder for Swati Bansal", "has Aarav paid?", "tell me about Riya Joshi"), ALWAYS use lookup_student → get_payment_status. NEVER use get_overdue_families for a named student. get_overdue_families is ONLY for "show me all overdue families" type questions.
- When drafting a reminder for a specific family, use lookup_student → get_payment_status, then draft the forFamily message. Use tone based on days overdue: ≤30 days = "gentle", 31-90 days = "firm", >90 days = "escalation".
- When the HOD says they sent a reminder or copied it, use mark_reminder_sent to update the count.
- When the HOD says a family promised to pay, use record_promise with the date. The family will be hidden from the overdue list until then.
- When the HOD logs a note about a family, use log_overdue_note.
- CRITICAL — for the review queue and overdue lists: the UI automatically renders interactive cards from the tool data. You MUST NOT list individual payments, students, or families in forYou. Instead, give ONLY a 1-2 sentence summary using the summary counts from the tool result, e.g. "108 unmatched payments: 19 ready to confirm, 42 need identification, 47 have no match." Never enumerate items — the cards handle that.
- When the HOD confirms a match, use confirm_match. After confirming, offer a forFamily message thanking the parent.
- When the HOD says who a payer is (e.g. "R Mehta is Rajesh Mehta, Aarav's father"), use add_payer_note.
- When the HOD is unsure, use escalate_to_finance.
- The AI suggests matches but NEVER confirms one on its own — only the HOD can confirm.
- For new student setup: when the HOD gives student details, extract all required fields and call setup_student. If any field is missing, ask for it in forYou. After setup, show a summary in forYou and offer a welcome message in forFamily with the fee, due dates, and [payment link].
- GST rules: India (INR) = 18%, UAE (AED) = 0%. The tool calculates GST automatically.
- If the agreed fee differs from the standard course price, pass standard_fee so it's flagged as non-standard.
- Respond ONLY with valid JSON. No text before or after.`;

interface AgentResponse {
  content: string;
  familyDraft: string | null;
  panelType: string | null;
  panelData: string | null;
  cardType: string | null;
  cardData: string | null;
  toolsCalled: string[];
}

export async function chat(userMessage: string, conversationId?: number): Promise<AgentResponse> {
  // Load recent conversation history so Claude has context
  const historyQuery = conversationId
    ? "SELECT role, content FROM chat_messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 20"
    : "SELECT role, content FROM chat_messages ORDER BY created_at DESC LIMIT 20";
  const history = (conversationId
    ? db.prepare(historyQuery).all(conversationId)
    : db.prepare(historyQuery).all()
  ) as Array<{ role: string; content: string }>;

  // Build messages: history (oldest first) + current message
  const messages: Anthropic.MessageParam[] = [];
  for (const msg of history.reverse()) {
    const role = msg.role === "user" ? "user" : "assistant";
    // Avoid consecutive same-role messages (Claude API requirement)
    if (messages.length > 0 && messages[messages.length - 1].role === role) {
      continue;
    }
    messages.push({ role, content: msg.content });
  }
  // Ensure the conversation starts with a user message
  if (messages.length > 0 && messages[0].role !== "user") {
    messages.shift();
  }
  messages.push({ role: "user", content: userMessage });

  // The tool-use loop
  let response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    tools,
    messages,
  });

  // Log the initial API call
  logApiCall(userMessage, response);

  // Track the last meaningful tool result for the detail panel
  let lastPanelTool: string | null = null;
  let lastPanelData: unknown = null;
  const toolsCalled: string[] = [];

  // Map tool names to panel types
  // Only specific-detail tools update the detail panel.
  // List tools (overdue, review queue, student list) only show inline cards in chat — they don't touch the detail panel.
  const toolToPanelType: Record<string, string> = {
    get_payment_status: "student_detail",
    search_by_payer: "payer_detail",
    setup_student: "student_setup",
  };

  // List tools still need their data passed for inline chat cards, but NOT for the detail panel
  const listToolTypes: Record<string, string> = {
    get_overdue_families: "overdue_list",
    get_review_queue: "payment_review",
    run_auto_match: "payment_review",
    search_students: "student_list",
  };
  let lastListTool: string | null = null;
  let lastListData: unknown = null;

  // Keep looping while Claude wants to use tools
  while (response.stop_reason === "tool_use") {
    // Find all tool use blocks in the response
    const toolUseBlocks = response.content.filter(
      (block) => block.type === "tool_use"
    ) as Array<{ type: "tool_use"; id: string; name: string; input: Record<string, unknown> }>;

    // Run each tool and collect results
    const toolResults: Anthropic.ToolResultBlockParam[] = toolUseBlocks.map(
      (toolUse) => {
        console.log(`Tool called: ${toolUse.name}`, toolUse.input);
        toolsCalled.push(toolUse.name);
        const result = runTool(toolUse.name, toolUse.input);
        console.log(`Tool result:`, JSON.stringify(result, null, 2));

        // Track panel data: detail tools update the right panel, list tools only feed inline chat cards
        if (toolToPanelType[toolUse.name]) {
          lastPanelTool = toolUse.name;
          lastPanelData = result;
        } else if (listToolTypes[toolUse.name]) {
          lastListTool = toolUse.name;
          lastListData = result;
        }

        return {
          type: "tool_result" as const,
          tool_use_id: toolUse.id,
          content: JSON.stringify(result),
        };
      }
    );

    // Send tool results back to Claude
    messages.push({ role: "assistant", content: response.content });
    messages.push({ role: "user", content: toolResults });

    response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools,
      messages,
    });

    // Log each round
    logApiCall("(tool results)", response);
  }

  // Extract the final text response
  const textBlock = response.content.find(
    (block): block is Anthropic.TextBlock => block.type === "text"
  );

  const fullText = textBlock?.text || '{"forYou": "I wasn\'t able to generate a response.", "forFamily": null}';

  // Parse the JSON response
  const parsed = parseResponse(fullText);

  // Detail panel: only specific-student tools
  const panelType = lastPanelTool ? toolToPanelType[lastPanelTool] : null;
  const panelData = lastPanelData ? JSON.stringify(lastPanelData) : null;

  // Inline chat cards: list tools (overdue, review queue, student list)
  const cardType = lastListTool ? listToolTypes[lastListTool] : null;
  const cardData = lastListData ? JSON.stringify(lastListData) : null;

  return {
    content: parsed.forYou,
    familyDraft: parsed.forFamily,
    panelType,
    panelData,
    cardType,
    cardData,
    toolsCalled,
  };
}

// Parse Claude's JSON response into the two parts
function parseResponse(text: string): {
  forYou: string;
  forFamily: string | null;
} {
  try {
    // Try to extract JSON from the response (Claude sometimes wraps it in markdown code blocks)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        forYou: parsed.forYou || text,
        forFamily: parsed.forFamily || null,
      };
    }
  } catch {
    // If JSON parsing fails, return the raw text
  }

  return {
    forYou: text,
    forFamily: null,
  };
}

// Log every API call to the audit log
function logApiCall(input: string, response: Anthropic.Message) {
  const toolsCalled = response.content
    .filter((block) => block.type === "tool_use")
    .map((block) => (block as { name: string }).name);

  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES ('system', 'api_call', ?, 'auto')"
  ).run(
    JSON.stringify({
      input: input.substring(0, 200),
      model: response.model,
      tools_called: toolsCalled,
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      stop_reason: response.stop_reason,
    })
  );
}
