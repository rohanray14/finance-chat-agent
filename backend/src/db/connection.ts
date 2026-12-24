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

// Run schema
const schema = fs.readFileSync(SCHEMA_PATH, "utf-8");
db.exec(schema);

// Seed data only if the students table is empty
const count = db.prepare("SELECT COUNT(*) as count FROM students").get() as {
  count: number;
};
if (count.count === 0) {
  const seed = fs.readFileSync(SEED_PATH, "utf-8");
  db.exec(seed);
  console.log("Database seeded with synthetic data");
}

export default db;
