import { describe, it, expect } from "vitest";
import db from "../src/db/connection";

describe("FIN-51: Chat history persists", () => {
  // Given I open the chat the next day
  // When I scroll up
  // Then I see my earlier questions and answers

  it("saves and retrieves chat messages", () => {
    // Insert a test message
    db.prepare(
      "INSERT INTO chat_messages (role, content) VALUES ('user', ?)"
    ).run("Test question");

    db.prepare(
      "INSERT INTO chat_messages (role, content, family_draft) VALUES ('agent', ?, ?)"
    ).run("Test answer", "Test family draft");

    // Retrieve messages
    const messages = db
      .prepare(
        "SELECT role, content, family_draft FROM chat_messages ORDER BY created_at DESC LIMIT 2"
      )
      .all() as Array<{
      role: string;
      content: string;
      family_draft: string | null;
    }>;

    expect(messages.length).toBe(2);

    const agent = messages.find((m) => m.role === "agent");
    const user = messages.find((m) => m.role === "user");

    expect(user!.content).toBe("Test question");
    expect(agent!.content).toBe("Test answer");
    expect(agent!.family_draft).toBe("Test family draft");
  });

  it("stores timestamps automatically", () => {
    const msg = db
      .prepare(
        "SELECT created_at FROM chat_messages ORDER BY created_at DESC LIMIT 1"
      )
      .get() as { created_at: string };

    expect(msg.created_at).toBeTruthy();
    // Should be a valid date string
    expect(new Date(msg.created_at).getTime()).not.toBeNaN();
  });
});

describe("FIN-51: Audit log", () => {
  it("audit log is append-only (insert works)", () => {
    db.prepare(
      "INSERT INTO audit_log (actor, action, details, source) VALUES (?, ?, ?, ?)"
    ).run("hod", "test_action", '{"test": true}', "human");

    const log = db
      .prepare(
        "SELECT * FROM audit_log WHERE action = 'test_action'"
      )
      .get() as { actor: string; action: string; source: string };

    expect(log.actor).toBe("hod");
    expect(log.source).toBe("human");
  });
});
