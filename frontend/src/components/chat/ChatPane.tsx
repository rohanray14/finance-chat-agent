import { useState, useEffect, useRef } from "react";
import type { FormEvent } from "react";
import MessageBubble from "./MessageBubble";

interface Message {
  id: number;
  role: "user" | "agent";
  content: string;
  family_draft: string | null;
  panel_type: string | null;
  panel_data: string | null;
  created_at: string;
}

const API_URL = "http://localhost:3001/api/chat";

const glyphs = {
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
  send: "M3 11l18-8-8 18-2-8-8-2zM11 13l5-5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface ChatPaneProps {
  conversationId: number | null;
  onPanelUpdate: (panelType: string | null, panelData: string | null) => void;
  onConversationCreated: (id: number) => void;
}

export default function ChatPane({ conversationId, onPanelUpdate, onConversationCreated }: ChatPaneProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load messages when conversation changes
  useEffect(() => {
    if (conversationId) {
      fetch(`${API_URL}/history?conversation_id=${conversationId}`)
        .then((res) => res.json())
        .then((data) => setMessages(data))
        .catch(() => console.error("Failed to load chat history"));
    } else {
      setMessages([]);
    }
  }, [conversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (overrideMessage?: string) => {
    const trimmed = (overrideMessage ?? input).trim();
    if (!trimmed || loading) return;

    const userMessage: Message = {
      id: Date.now(),
      role: "user",
      content: trimmed,
      family_draft: null,
      panel_type: null,
      panel_data: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          conversation_id: conversationId,
        }),
      });
      const data = await res.json();

      // If this was a new conversation, notify parent of the created ID
      if (!conversationId && data.conversation_id) {
        onConversationCreated(data.conversation_id);
      }

      const agentMessage: Message = {
        id: Date.now() + 1,
        role: "agent",
        content: data.content,
        family_draft: data.familyDraft,
        panel_type: data.panelType,
        panel_data: data.panelData,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, agentMessage]);
      onPanelUpdate(data.panelType, data.panelData);
    } catch {
      const errorMessage: Message = {
        id: Date.now() + 1,
        role: "agent",
        content: "Sorry, something went wrong. Please try again.",
        family_draft: null,
        panel_type: null,
        panel_data: null,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    handleSend();
  }

  const today = new Date();
  const dateLabel = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(today);

  return (
    <>
      <div className="pane-heading">
        <span className="pane-icon agent-icon"><Icon name="spark" size={21} /></span>
        <div><h2 id="chat-title">Finance agent</h2><p>Internal conversation</p></div>
        <span className="private-label"><Icon name="lock" size={15} /> Private</span>
      </div>
      <div className="thread" role="log" aria-label="Finance conversation">
        <div className="thread-date"><span />Today, {dateLabel}<span /></div>
        {messages.length === 0 && (
          <div className="welcome-card-wrap">
            <div className="welcome-card">
              <span className="welcome-avatar"><Icon name="spark" size={22} /></span>
              <h3 className="welcome-title">Finance Agent</h3>
              <p className="welcome-subtitle">
                Hi! I can help you with payments, overdue families, and enrolments.
              </p>
              <div className="welcome-queries">
                {[
                  "Who's overdue this month?",
                  "Show recent payments",
                  "Any unmatched payments?",
                  "New enrolments this term",
                ].map((q) => (
                  <button
                    key={q}
                    className="welcome-query"
                    onClick={() => handleSend(q)}
                    disabled={loading}
                  >
                    <span className="welcome-query-arrow">→</span>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            role={msg.role}
            content={msg.content}
            familyDraft={msg.family_draft}
            panelType={msg.panel_type}
            panelData={msg.panel_data}
            timestamp={msg.created_at}
          />
        ))}
        {loading && (
          <article className="message agent">
            <span className="chat-avatar"><Icon name="spark" size={16} /></span>
            <div className="bubble">
              <p style={{ color: "var(--muted)" }}>Thinking...</p>
            </div>
          </article>
        )}
        <div ref={messagesEndRef} />
      </div>
      <div className="composer-area">
        <form className="composer" onSubmit={submit}>
          <input
            aria-label="Ask the finance agent"
            placeholder="Ask about student fees, payments, overdue families..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" aria-label="Send question" disabled={!input.trim() || loading}>
            <Icon name="send" size={19} />
          </button>
        </form>
        <p><Icon name="info" size={15} /> Responses use real data from the school database.</p>
      </div>
    </>
  );
}
