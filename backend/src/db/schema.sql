-- Educore Finance Desk — database schema
-- All money stored as integer paise with a currency code
-- All dates stored as ISO 8601 (YYYY-MM-DD)
-- All timestamps stored as ISO 8601 with timezone

CREATE TABLE IF NOT EXISTS students (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  course      TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS parents (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  relationship  TEXT NOT NULL,              -- e.g. 'father', 'mother', 'company'
  student_id    INTEGER NOT NULL REFERENCES students(id),
  is_payer      INTEGER NOT NULL DEFAULT 0, -- 1 = this person pays for the student
  notes         TEXT,                       -- e.g. "Rajesh Mehta is Aarav's father"
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fee_plans (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id      INTEGER NOT NULL REFERENCES students(id),
  course          TEXT NOT NULL,
  total_paise     INTEGER NOT NULL,         -- total fee in paise
  currency        TEXT NOT NULL DEFAULT 'INR',
  gst_rate        INTEGER NOT NULL DEFAULT 0, -- percentage, e.g. 18 for 18%
  is_standard_fee INTEGER NOT NULL DEFAULT 1, -- 0 = negotiated/discounted
  standard_paise  INTEGER,                  -- standard price if is_standard_fee = 0
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS installments (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  fee_plan_id   INTEGER NOT NULL REFERENCES fee_plans(id),
  number        INTEGER NOT NULL,           -- installment 1, 2, 3...
  amount_paise  INTEGER NOT NULL,
  due_date      TEXT NOT NULL,              -- YYYY-MM-DD
  status        TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  amount_paise    INTEGER NOT NULL,
  currency        TEXT NOT NULL DEFAULT 'INR',
  payer_name      TEXT,                     -- may be blank for some bank transfers
  source          TEXT NOT NULL CHECK (source IN ('neft', 'stripe', 'razorpay', 'payglocal', 'cash', 'screenshot')),
  confirmation    TEXT NOT NULL DEFAULT 'screenshot_only' CHECK (confirmation IN ('screenshot_only', 'seen_by_gateway', 'in_the_bank')),
  reference_id    TEXT,                     -- payment page reference, if any
  installment_id  INTEGER REFERENCES installments(id), -- null until matched
  match_method    TEXT CHECK (match_method IN ('auto_reference', 'auto_known_payer', 'manual_hod', 'manual_finance_lead')),
  match_reason    TEXT,                     -- human-readable explanation of why it matched
  received_at     TEXT NOT NULL,            -- when the money was sent/received
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS conversations (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT NOT NULL DEFAULT 'New conversation',
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER REFERENCES conversations(id),
  role            TEXT NOT NULL CHECK (role IN ('user', 'agent')),
  content         TEXT NOT NULL,              -- the message text
  family_draft    TEXT,                       -- copyable message for the family (agent only)
  panel_type      TEXT,                       -- e.g. 'student_detail' (detail panel only)
  panel_data      TEXT,                       -- JSON blob for the detail panel
  card_type       TEXT,                       -- e.g. 'overdue_list', 'payment_review' (inline chat cards)
  card_data       TEXT,                       -- JSON blob for inline chat cards
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor       TEXT NOT NULL,                -- e.g. 'hod', 'finance_lead', 'system'
  action      TEXT NOT NULL,                -- e.g. 'payment_matched', 'question_asked'
  details     TEXT NOT NULL DEFAULT '{}',   -- JSON with action-specific data
  source      TEXT NOT NULL CHECK (source IN ('human', 'auto', 'ai_suggested')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Reminders sent to families about overdue payments
CREATE TABLE IF NOT EXISTS reminders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id      INTEGER NOT NULL REFERENCES students(id),
  installment_id  INTEGER NOT NULL REFERENCES installments(id),
  tone            TEXT NOT NULL CHECK (tone IN ('gentle', 'firm', 'escalation')),
  sent_by         TEXT NOT NULL DEFAULT 'hod',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Notes the HOD logs about overdue families (e.g. "spoke to mother, paying Friday")
CREATE TABLE IF NOT EXISTS overdue_notes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id      INTEGER NOT NULL REFERENCES students(id),
  note            TEXT NOT NULL,
  promise_date    TEXT,                 -- if the parent promised to pay by a date (YYYY-MM-DD)
  logged_by       TEXT NOT NULL DEFAULT 'hod',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Parent portal tokens for magic-link auth
CREATE TABLE IF NOT EXISTS parent_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  parent_id INTEGER NOT NULL REFERENCES parents(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT -- null = never expires
);
CREATE INDEX IF NOT EXISTS idx_parent_tokens_token ON parent_tokens(token);

-- Screenshot uploads linked to payments
CREATE TABLE IF NOT EXISTS screenshot_uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id INTEGER REFERENCES payments(id),
  file_path TEXT NOT NULL,
  original_name TEXT NOT NULL,
  analysis TEXT, -- JSON from LLM analysis
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'suspicious', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_parents_student ON parents(student_id);
CREATE INDEX IF NOT EXISTS idx_fee_plans_student ON fee_plans(student_id);
CREATE INDEX IF NOT EXISTS idx_installments_fee_plan ON installments(fee_plan_id);
CREATE INDEX IF NOT EXISTS idx_installments_status ON installments(status);
CREATE INDEX IF NOT EXISTS idx_payments_installment ON payments(installment_id);
CREATE INDEX IF NOT EXISTS idx_payments_payer ON payments(payer_name);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_reminders_student ON reminders(student_id);
CREATE INDEX IF NOT EXISTS idx_overdue_notes_student ON overdue_notes(student_id);
