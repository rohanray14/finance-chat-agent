# CLAUDE.md — Educore Finance Desk

## What this project is

A WhatsApp-style chat interface where the HOD (Head of Department) talks to an AI finance agent.
The HOD asks questions about student payments, overdue families, and new enrolments. The agent
looks up data, drafts family messages, and surfaces actions — all inside the chat with a detail
panel alongside it.

## Tech stack

- Frontend: React + Vite + TypeScript
- Backend: Express.js + TypeScript
- Database: SQLite via better-sqlite3 (raw SQL, no ORM)
- AI: Claude API with hand-written tool-use loop (@anthropic-ai/sdk)
- No agent framework (LangGraph, LangChain, etc.) for now unless a concrete need arises

## Money rules

- Store all money as **integer paise** (hundredths of the base currency unit) with a currency code
- Example: ₹139,240 is stored as `13924000` paise, currency `INR`
- All arithmetic (totals, balances, splits, GST) happens in code on integers — never by the AI
- Display amounts in Western comma style: ₹1,39,240 is wrong; ₹139,240 is correct
- Always show the currency symbol

## AI rules

- The AI **suggests**; a human **approves** anything that matters (payment matches, fee setups, corrections)
- Deterministic code can auto-match a payment when the facts are unambiguous (reference ID, known payer + single matching installment)
- The AI can suggest a match but never confirms one — only a human or deterministic code can
- The AI never does money arithmetic — it receives pre-calculated figures from tool results
- Every Claude API call is logged: input, output, tools called, tokens used, timestamp
- If the agent cannot answer from the data, it says so and offers to escalate

## Payment confirmation levels

Every payment moves through these stages in order:
- **Screenshot only** — parent sent a screenshot; money not verified
- **Seen by gateway** — payment gateway (Stripe, Razorpay, PayGlocal) has reported it
- **In the bank** — money has arrived in the school's bank account

A payment's confirmation level only moves forward, never backward. These levels are referenced
by family message rules, display rules, and matching logic.

## Family message rules

- Family messages never include: internal notes, risk flags, other families' details
- Family messages never say a payment "has been received" unless its confirmation level is "In the bank"
- Payments at "Screenshot only" or "Seen by gateway" are described as "being checked"
- Messages include only: child's name, course, amount, due date, payment link
- Amounts in the family's currency, Western comma style

## Date and display rules

- Dates are displayed as dd/mm (e.g. 01/04) or dd/mm/yyyy (e.g. 01/04/2027)
- Dates are stored as ISO 8601 (YYYY-MM-DD) in the database
- Amounts are displayed with Western commas: 139,240 not 1,39,240

## Access rules

- The HOD is **read-only** on financial data — they can view balances, payments, and fee plans but cannot edit amounts or records
- The HOD can: ask questions, confirm/reject payment matches, add payer notes, submit fee setups, mark reminders sent
- The finance lead can: edit records, undo matches, approve non-standard fees

## Chat rules

- Chat history **persists across sessions** — the HOD can scroll up and see earlier questions and answers
- Every question and answer is stored with a timestamp
- The agent can return a panel view alongside the chat message (e.g. student detail, overdue list)

## Family map

- The system maintains a family map: **payer → parent(s) → student(s)**
- Sources: fee setup, HOD confirmations/corrections, past confirmed payments
- Payer notes (e.g. "Rajesh Mehta is Aarav's father") are saved on the student record and used for future matching
- The family map grows over time as more payments are confirmed — this is how match accuracy improves

## Audit rules

- Every meaningful action gets a row in the append-only audit log
- Fields: who, what, when (ISO timestamp), details (JSON), source (human / auto / ai-suggested)
- Rows are never updated or deleted
- Actions that must be logged: payment matched, match confirmed/rejected, fee setup submitted,
  reminder marked sent, payer note added, question asked, answer given

## Data rules

- **Synthetic data only** — never use real student names, real payment amounts, or real family details
- Seed data uses obviously fictional names and amounts for testing

## Testing rules

- Write tests from each Linear story's acceptance criteria before writing the implementation
- Never change a test or its test data to make it pass — fix the code instead
- Test money logic with edge cases: zero, negative, rounding, multi-currency

## Development workflow

- One Linear story per git branch (e.g. `fin-51-chat-interface`)
- This is a learning project: **explain before building, small steps, wait for approval**
- Before writing code, explain what we're building, why, and the options
- After writing code, walk through what each part does
- Keep it minimal — only add a library or layer when there's a concrete need
