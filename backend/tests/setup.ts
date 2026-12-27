import { beforeAll } from "vitest";
import db from "../src/db/connection";
import fs from "fs";
import path from "path";

// Before each test FILE, re-seed the database to ensure a clean state.
// This runs once per test file (not per test).
beforeAll(() => {
  // Disable foreign keys during cleanup to avoid ordering issues
  db.pragma("foreign_keys = OFF");

  db.exec("DELETE FROM audit_log");
  db.exec("DELETE FROM chat_messages");
  try { db.exec("DELETE FROM conversations"); } catch {}
  db.exec("DELETE FROM payments");
  db.exec("DELETE FROM installments");
  db.exec("DELETE FROM fee_plans");
  db.exec("DELETE FROM parents");
  db.exec("DELETE FROM students");

  // FIN-50 tables (may not exist on all branches)
  try { db.exec("DELETE FROM reminders"); } catch {}
  try { db.exec("DELETE FROM overdue_notes"); } catch {}

  db.pragma("foreign_keys = ON");

  // Re-seed
  const seedPath = path.join(__dirname, "../src/db/seed.sql");
  const seed = fs.readFileSync(seedPath, "utf-8");
  db.exec(seed);
});
