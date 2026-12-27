import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

const DB_PATH = path.join(__dirname, "../../../data/finance.db");
const SCHEMA_PATH = path.join(__dirname, "schema.sql");
const SEED_PATH = path.join(__dirname, "seed.sql");

// Ensure the data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(DB_PATH);

// Enable WAL mode for better performance
db.pragma("journal_mode = WAL");

// Enable foreign keys (SQLite has them off by default)
db.pragma("foreign_keys = ON");

// Migration: add conversation_id to chat_messages if the table already exists without it
const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='chat_messages'").get();
if (tableExists) {
  const hasConvCol = db.prepare("PRAGMA table_info(chat_messages)").all() as Array<{ name: string }>;
  if (!hasConvCol.some((col) => col.name === "conversation_id")) {
    // Create conversations table first so the FK reference works
    db.exec("CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL DEFAULT 'New conversation', created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))");
    db.exec("ALTER TABLE chat_messages ADD COLUMN conversation_id INTEGER REFERENCES conversations(id)");
  }
}

// Migration: add card_type and card_data columns if missing
if (tableExists) {
  const cols = db.prepare("PRAGMA table_info(chat_messages)").all() as Array<{ name: string }>;
  if (!cols.some((col) => col.name === "card_type")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN card_type TEXT");
    db.exec("ALTER TABLE chat_messages ADD COLUMN card_data TEXT");
  }
}

// Run schema (creates tables if they don't exist, adds indexes)
const schema = fs.readFileSync(SCHEMA_PATH, "utf-8");
db.exec(schema);

// Seed only if the DB file was just created (no tables existed before schema ran)
// If the ENGG 119 import has been run, students table will be populated by that script
const freshDb = !tableExists;
if (freshDb) {
  const seed = fs.readFileSync(SEED_PATH, "utf-8");
  db.exec(seed);
  console.log("Database seeded with synthetic data");
}

export default db;
