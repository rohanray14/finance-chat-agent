import { useState, useEffect, useRef } from "react";
import MessageBubble from "./MessageBubble";

interface Message {
  id: number;
  role: "user" | "agent";
  content: string;
  family_draft: string | null;
  created_at: string;
}

const API_URL = "http://localhost:3001/api/chat";

interface ChatPaneProps {
  onPanelUpdate: (panelType: string | null, panelData: string | null) => void;
}

export default function ChatPane({ onPanelUpdate }: ChatPaneProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load chat history on mount
  useEffect(() => {
    fetch(`${API_URL}/history`)
      .then((res) => res.json())
      .then((data) => setMessages(data))
      .catch(() => console.error("Failed to load chat history"));
  }, []);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || loading) return;

    // Optimistically add the user's message to the UI
    const userMessage: Message = {
      id: Date.now(),
      role: "user",
      content: trimmed,
      family_draft: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();

      const agentMessage: Message = {
        id: Date.now() + 1,
        role: "agent",
        content: data.content,
        family_draft: data.familyDraft,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, agentMessage]);

      // Update the detail panel
      onPanelUpdate(data.panelType, data.panelData);
    } catch {
      const errorMessage: Message = {
        id: Date.now() + 1,
        role: "agent",
        content: "Sorry, something went wrong. Please try again.",
        family_draft: null,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        backgroundColor: "#111827",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "0.75rem 1rem",
          backgroundColor: "#1f2937",
          borderBottom: "1px solid #374151",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1rem", color: "#e5e7eb" }}>
          Finance Desk
        </h2>
        <span style={{ fontSize: "0.75rem", color: "#6b7280" }}>
          AI Finance Agent
        </span>
      </div>

      {/* Messages */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "1rem",
        }}
      >
        {messages.length === 0 && (
          <div
            style={{
              textAlign: "center",
              color: "#6b7280",
              marginTop: "2rem",
            }}
          >
            Ask a question about payments, families, or students.
          </div>
        )}
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            role={msg.role}
            content={msg.content}
            familyDraft={msg.family_draft}
            timestamp={msg.created_at}
          />
        ))}
        {loading && (
          <div style={{ color: "#6b7280", fontSize: "0.875rem", padding: "0.5rem" }}>
            Thinking...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div
        style={{
          padding: "0.75rem 1rem",
          backgroundColor: "#1f2937",
          borderTop: "1px solid #374151",
          display: "flex",
          gap: "0.5rem",
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question..."
          disabled={loading}
          style={{
            flex: 1,
            padding: "0.6rem 1rem",
            borderRadius: "1.5rem",
            border: "1px solid #374151",
            backgroundColor: "#111827",
            color: "#e5e7eb",
            fontSize: "0.875rem",
            outline: "none",
          }}
        />
        <button
          onClick={handleSend}
          disabled={loading || !input.trim()}
          style={{
            padding: "0.6rem 1.25rem",
            borderRadius: "1.5rem",
            border: "none",
            backgroundColor: "#10b981",
            color: "white",
            fontSize: "0.875rem",
            cursor: loading || !input.trim() ? "default" : "pointer",
            opacity: loading || !input.trim() ? 0.5 : 1,
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
