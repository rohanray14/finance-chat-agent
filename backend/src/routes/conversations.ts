import { Router } from "express";
import db from "../db/connection";

const router = Router();

// List all conversations (newest first)
router.get("/", (_req, res) => {
  const conversations = db
    .prepare(
      "SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC"
    )
    .all();
  res.json(conversations);
});

// Create a new conversation
router.post("/", (req, res) => {
  const title = req.body.title || "New conversation";
  const result = db
    .prepare("INSERT INTO conversations (title) VALUES (?)")
    .run(title);
  const conversation = db
    .prepare("SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?")
    .get(result.lastInsertRowid);
  res.json(conversation);
});

// Delete a conversation and its messages
router.delete("/:id", (req, res) => {
  const id = parseInt(req.params.id);
  db.prepare("DELETE FROM chat_messages WHERE conversation_id = ?").run(id);
  db.prepare("DELETE FROM conversations WHERE id = ?").run(id);
  res.json({ success: true });
});

// Update a conversation title
router.patch("/:id", (req, res) => {
  const id = parseInt(req.params.id);
  const { title } = req.body;
  if (!title) {
    res.status(400).json({ error: "title is required" });
    return;
  }
  db.prepare("UPDATE conversations SET title = ? WHERE id = ?").run(title, id);
  const conversation = db
    .prepare("SELECT id, title, created_at, updated_at FROM conversations WHERE id = ?")
    .get(id);
  res.json(conversation);
});

export default router;
