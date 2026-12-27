// Eval setup: re-seed the database to a known state before each eval file.
// dotenv is loaded by agent.ts itself when imported.
import { beforeAll } from "vitest";
import db from "../../src/db/connection";
import fs from "fs";
import path from "path";

beforeAll(() => {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY not set. Evals hit the Claude API.\n" +
      "Set it in backend/.env or export it in your shell."
    );
  }

  // Re-seed the database to a known state
  db.pragma("foreign_keys = OFF");
  db.exec("DELETE FROM audit_log");
  db.exec("DELETE FROM chat_messages");
  try { db.exec("DELETE FROM conversations"); } catch {}
  db.exec("DELETE FROM payments");
  db.exec("DELETE FROM installments");
  db.exec("DELETE FROM fee_plans");
  db.exec("DELETE FROM parents");
  db.exec("DELETE FROM students");
  try { db.exec("DELETE FROM reminders"); } catch {}
  try { db.exec("DELETE FROM overdue_notes"); } catch {}
  db.pragma("foreign_keys = ON");

  const seedPath = path.join(__dirname, "../../src/db/seed.sql");
  const seed = fs.readFileSync(seedPath, "utf-8");
  db.exec(seed);
});
