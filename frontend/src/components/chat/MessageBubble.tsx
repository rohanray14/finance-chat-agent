interface MessageBubbleProps {
  role: "user" | "agent";
  content: string;
  familyDraft: string | null;
  timestamp: string;
}

export default function MessageBubble({
  role,
  content,
  familyDraft,
  timestamp,
}: MessageBubbleProps) {
  const isUser = role === "user";

  const handleCopy = () => {
    if (familyDraft) {
      navigator.clipboard.writeText(familyDraft);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        justifyContent: isUser ? "flex-end" : "flex-start",
        marginBottom: "0.75rem",
      }}
    >
      <div
        style={{
          maxWidth: "70%",
          padding: "0.75rem 1rem",
          borderRadius: "1rem",
          backgroundColor: isUser ? "#005c4b" : "#1f2937",
          color: "#e5e7eb",
          borderTopRightRadius: isUser ? "0.25rem" : "1rem",
          borderTopLeftRadius: isUser ? "1rem" : "0.25rem",
        }}
      >
        <div style={{ fontSize: "0.875rem", lineHeight: "1.5", whiteSpace: "pre-wrap" }}>{content}</div>

        {familyDraft && (
          <div
            style={{
              marginTop: "0.75rem",
              padding: "0.5rem 0.75rem",
              backgroundColor: "rgba(255, 255, 255, 0.1)",
              borderRadius: "0.5rem",
              borderLeft: "3px solid #10b981",
            }}
          >
            <div
              style={{
                fontSize: "0.7rem",
                color: "#9ca3af",
                marginBottom: "0.25rem",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              For the family
            </div>
            <div style={{ fontSize: "0.875rem", whiteSpace: "pre-wrap" }}>{familyDraft}</div>
            <button
              onClick={handleCopy}
              style={{
                marginTop: "0.5rem",
                padding: "0.25rem 0.75rem",
                fontSize: "0.75rem",
                backgroundColor: "#10b981",
                color: "white",
                border: "none",
                borderRadius: "0.25rem",
                cursor: "pointer",
              }}
            >
              Copy
            </button>
          </div>
        )}

        <div
          style={{
            fontSize: "0.65rem",
            color: "#6b7280",
            marginTop: "0.25rem",
            textAlign: isUser ? "right" : "left",
          }}
        >
          {new Date(timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
      </div>
    </div>
  );
}
