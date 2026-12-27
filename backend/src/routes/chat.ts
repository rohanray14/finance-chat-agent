import { Router } from "express";
import db from "../db/connection";
import { chat } from "../services/agent";

const router = Router();

// Send a message and get a response
router.post("/", async (req, res) => {
  const { message, conversation_id } = req.body;

  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "message is required" });
    return;
  }

  // Resolve or create a conversation
  let convId = conversation_id;
  if (convId) {
    // Verify the conversation still exists
    const exists = db.prepare("SELECT id FROM conversations WHERE id = ?").get(convId);
    if (!exists) convId = null;
  }
  if (!convId) {
    const result = db
      .prepare("INSERT INTO conversations (title) VALUES (?)")
      .run(message.substring(0, 80));
    convId = result.lastInsertRowid;
  }

  // Save the user's message
  db.prepare(
    "INSERT INTO chat_messages (conversation_id, role, content) VALUES (?, 'user', ?)"
  ).run(convId, message);

  // Update conversation title from first message, and touch updated_at
  const msgCount = (
    db.prepare("SELECT COUNT(*) as c FROM chat_messages WHERE conversation_id = ?").get(convId) as { c: number }
  ).c;
  if (msgCount === 1) {
    db.prepare("UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ?").run(
      message.substring(0, 80),
      convId
    );
  } else {
    db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);
  }

  try {
    // Run the Claude tool-use loop
    const response = await chat(message, convId as number);

    // Save the agent's response
    db.prepare(
      "INSERT INTO chat_messages (conversation_id, role, content, family_draft, panel_type, panel_data, card_type, card_data) VALUES (?, 'agent', ?, ?, ?, ?, ?, ?)"
    ).run(
      convId,
      response.content,
      response.familyDraft,
      response.panelType,
      response.panelData,
      response.cardType,
      response.cardData
    );

    // Touch updated_at
    db.prepare("UPDATE conversations SET updated_at = datetime('now') WHERE id = ?").run(convId);

    res.json({
      conversation_id: convId,
      role: "agent",
      content: response.content,
      familyDraft: response.familyDraft,
      panelType: response.panelType,
      panelData: response.panelData,
      cardType: response.cardType,
      cardData: response.cardData,
    });
  } catch (error) {
    console.error("Agent error:", error);
    res.status(500).json({
      conversation_id: convId,
      role: "agent",
      content: "Sorry, I encountered an error. Please try again.",
      familyDraft: null,
      panelType: null,
      panelData: null,
    });
  }
});

// Get chat history for a specific conversation
router.get("/history", (req, res) => {
  const convId = req.query.conversation_id;
  if (convId) {
    const messages = db
      .prepare(
        "SELECT id, role, content, family_draft, panel_type, panel_data, card_type, card_data, created_at FROM chat_messages WHERE conversation_id = ? ORDER BY created_at ASC"
      )
      .all(convId);
    res.json(messages);
  } else {
    // Fallback: return all messages (backward compat)
    const messages = db
      .prepare(
        "SELECT id, role, content, family_draft, panel_type, panel_data, card_type, card_data, created_at FROM chat_messages ORDER BY created_at ASC"
      )
      .all();
    res.json(messages);
  }
});

export default router;
