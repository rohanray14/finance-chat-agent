import { useState, useRef } from "react";

const glyphs = {
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
  chat: "M20 11.5a8 8 0 0 1-8 8 8.3 8.3 0 0 1-3.5-.8L4 20l1.3-4.5a8 8 0 1 1 14.7-4zM8.5 11.5h7",
  copy: "M8 8h12v12H8zM16 4H4v12",
  check: "m5 12 4 4L19 6",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface MessageBubbleProps {
  role: "user" | "agent";
  content: string;
  familyDraft: string | null;
  timestamp: string;
}

function Draft({ text }: { text: string }) {
  const [result, setResult] = useState<"ready" | "copied" | "failed">("ready");
  const message = useRef<HTMLParagraphElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      if (message.current) {
        const range = document.createRange();
        range.selectNodeContents(message.current);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
      }
      setResult("failed");
    }
  }
  return (
    <section className="draft">
      <div className="draft-heading">
        <span className="section-label"><Icon name="chat" /> For Family</span>
        <button type="button" className="copy-button" onClick={copy}>
          <Icon name={result === "copied" ? "check" : "copy"} size={16} />
          {result === "copied" ? "Copied" : "Copy draft"}
        </button>
      </div>
      <p ref={message} style={{ whiteSpace: "pre-wrap" }}>{text}</p>
      <div className="draft-note" role="status">
        {result === "failed" ? "Copy unavailable. The draft is selected for manual copying." : result === "copied" ? "Family draft copied to clipboard." : "WhatsApp draft · Not sent"}
      </div>
    </section>
  );
}

export default function MessageBubble({ role, content, familyDraft, timestamp }: MessageBubbleProps) {
  const isAgent = role === "agent";
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp));

  return (
    <article className={`message ${isAgent ? "agent" : "hod"}`}>
      {isAgent && <span className="chat-avatar"><Icon name="spark" size={16} /></span>}
      <div className="bubble">
        {isAgent && (
          <div className="section-label">
            <Icon name="lock" size={16} /> For You <small>Internal</small>
          </div>
        )}
        <p style={{ whiteSpace: "pre-wrap" }}>{content}</p>
        {familyDraft && <Draft text={familyDraft} />}
        <time dateTime={new Date(timestamp).toISOString()}>
          {time}
          {!isAgent && <Icon name="check" size={14} />}
        </time>
      </div>
    </article>
  );
}
