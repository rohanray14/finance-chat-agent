# Educore Finance Desk

A chat-based finance assistant for school administration. The HOD talks to an AI agent to look up student payments, review unmatched transactions, draft family messages, and onboard new students. Parents access a separate portal to view their balance and upload payment screenshots.

## What it does

### Finance Desk (HOD chat)
- **Student lookup** — search by name, view fee plans, installments, and payment status
- **Payment matching** — AI suggests matches for unmatched bank payments; HOD confirms or escalates
- **Overdue tracking** — ranked list of overdue families with reminder drafting (tone adjusts by days overdue), promise recording, and notes
- **Family messages** — every response includes a WhatsApp-ready draft for the parent (never leaks internal data)
- **Student onboarding** — set up new students with fee plans, GST calculation, installment schedules, and payer records
- **Top debtors** — ranked view of families by total amount owed
- **Conversation history** — persistent chat with sidebar, search, rename, and quick-query shortcuts

### Parent Portal
- **Magic-link auth** — token-based access, no login page
- **Dashboard** — fee summary, installment statuses, payment history per child
- **Screenshot upload** — parents upload payment proof; Claude Vision extracts amount, date, reference, and flags suspicious screenshots
- **Parent-safe language** — never shows internal confirmation levels, risk flags, or the word "installment"

## Tech stack

| Layer | Tech |
|-------|------|
| Frontend | React, Vite, TypeScript |
| Backend | Express, TypeScript |
| Database | SQLite (better-sqlite3, raw SQL) |
| AI | Claude API with hand-written tool-use loop |
| Vision | Claude Vision for screenshot analysis |

No ORMs, no agent frameworks. The tool-use loop, matching logic, and prompt engineering are all hand-written.

## Project structure

```
backend/
  src/
    db/           schema.sql, seed.sql, connection.ts
    routes/       chat.ts, conversations.ts, parent-portal.ts
    services/     agent.ts (tool-use loop), matching.ts, screenshot-analyzer.ts
    tools/        definitions.ts (13 tools), handlers.ts
  scripts/        import-engg119.ts, enrich-data.ts
  tests/          unit tests + LLM evals

frontend/
  src/
    components/
      chat/       ChatPane, ConversationSidebar, MessageBubble
      panels/     DetailPanel, StudentDetail, OverdueList, PaymentReview, StudentSetup
      parent/     ParentPortal, UploadPayment, PaymentTimeline
    App.tsx       main layout (sidebar + chat + detail panel)
    main.tsx      router (/ → desk, /parent/:token → portal)

data/
  finance.db      SQLite database (gitignored)
```

## Agent tools

The agent has 13 tools it can call during a conversation:

| Tool | Purpose |
|------|---------|
| `lookup_student` | Search students by name |
| `get_payment_status` | Full payment breakdown for a student |
| `get_overdue_families` | Ranked overdue list |
| `get_top_debtors` | Families by total amount owed |
| `get_review_queue` | Unmatched payments needing HOD review |
| `search_by_payer` | Find students linked to a payer name |
| `search_students` | List/filter all students |
| `confirm_match` | Confirm a suggested payment → installment match |
| `escalate_to_finance` | Send a payment to the finance lead |
| `mark_reminder_sent` | Log that a reminder was sent |
| `record_promise` | Record a family's promise to pay by a date |
| `log_overdue_note` | Add a note about an overdue family |
| `setup_student` | Create a new student with fee plan and payer |

## Key design decisions

- **Money as integer paise** — all amounts stored as hundredths of the currency unit to avoid floating-point errors
- **AI suggests, humans confirm** — the agent never auto-confirms a payment match
- **Three confirmation levels** — `screenshot_only` → `seen_by_gateway` → `in_the_bank` (only moves forward)
- **Append-only audit log** — every action logged with actor, timestamp, and details
- **Pre-formatted amounts** — the backend calculates and formats all money; the AI never does arithmetic
- **Structured responses** — Claude returns `{forYou, forFamily}` JSON, not free text

## Setup

```bash
# Backend
cd backend
npm install
cp .env.example .env  # add your ANTHROPIC_API_KEY
npx tsx src/index.ts   # runs on :3001

# Frontend
cd frontend
npm install
npm run dev            # runs on :5173
```

The database is created automatically on first run with synthetic seed data. To load 200 students from the ENGG 119 dataset:

```bash
cd backend
npx tsx scripts/import-engg119.ts
npx tsx scripts/enrich-data.ts  # adds realistic payment history
```

## Parent portal

Generate a token for any parent, then open the portal URL:

```bash
curl -X POST http://localhost:3001/api/parent/generate-token \
  -H "Content-Type: application/json" \
  -d '{"parent_id": 10}'

# Response includes portal_url → open at http://localhost:5173/parent/<token>
```
