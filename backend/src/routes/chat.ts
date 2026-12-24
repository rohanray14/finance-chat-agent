import { Router } from "express";
import db from "../db/connection";
import { chat } from "../services/agent";

const router = Router();

// Send a message and get a response
router.post("/", async (req, res) => {
  const { message } = req.body;

  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "message is required" });
    return;
  }

  // Save the user's message
  db.prepare(
    "INSERT INTO chat_messages (role, content) VALUES ('user', ?)"
  ).run(message);

  try {
    // Run the Claude tool-use loop
    const response = await chat(message);

    // Save the agent's response
    db.prepare(
      "INSERT INTO chat_messages (role, content, family_draft, panel_type, panel_data) VALUES ('agent', ?, ?, ?, ?)"
    ).run(
      response.content,
      response.familyDraft,
      response.panelType,
      response.panelData
    );

    res.json({
      role: "agent",
      content: response.content,
      familyDraft: response.familyDraft,
      panelType: response.panelType,
      panelData: response.panelData,
    });
  } catch (error) {
    console.error("Agent error:", error);
    res.status(500).json({
      role: "agent",
      content: "Sorry, I encountered an error. Please try again.",
      familyDraft: null,
      panelType: null,
      panelData: null,
    });
  }
});

// Get chat history
router.get("/history", (_req, res) => {
  const messages = db
    .prepare(
      "SELECT id, role, content, family_draft, panel_type, panel_data, created_at FROM chat_messages ORDER BY created_at ASC"
    )
    .all();
  res.json(messages);
});

export default router;
