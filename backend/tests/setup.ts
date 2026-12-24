import { beforeAll } from "vitest";
import db from "../src/db/connection";
import fs from "fs";
import path from "path";

// Before each test FILE, re-seed the database to ensure a clean state.
// This runs once per test file (not per test).
beforeAll(() => {
  // Drop and recreate all data
  db.exec("DELETE FROM audit_log");
  db.exec("DELETE FROM chat_messages");
  db.exec("DELETE FROM payments");
  db.exec("DELETE FROM installments");
  db.exec("DELETE FROM fee_plans");
  db.exec("DELETE FROM parents");
  db.exec("DELETE FROM students");

  // Also drop FIN-50 tables if they exist (only on branches that have them)
  try { db.exec("DELETE FROM reminders"); } catch {}
  try { db.exec("DELETE FROM overdue_notes"); } catch {}

  // Re-seed
  const seedPath = path.join(__dirname, "../src/db/seed.sql");
  const seed = fs.readFileSync(seedPath, "utf-8");
  db.exec(seed);
});
