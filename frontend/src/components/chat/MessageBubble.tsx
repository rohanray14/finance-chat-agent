import { useState, useRef } from "react";

const glyphs = {
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
  chat: "M20 11.5a8 8 0 0 1-8 8 8.3 8.3 0 0 1-3.5-.8L4 20l1.3-4.5a8 8 0 1 1 14.7-4zM8.5 11.5h7",
  copy: "M8 8h12v12H8zM16 4H4v12",
  check: "m5 12 4 4L19 6",
  send: "M3 11l18-8-8 18-2-8-8-2zM11 13l5-5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
  alert: "M12 9v4m0 4h.01M10.3 3.2 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.6 3.2a2 2 0 0 0-3.4 0z",
  mark: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface MessageBubbleProps {
  role: "user" | "agent";
  content: string;
  familyDraft: string | null;
  panelType: string | null;
  panelData: string | null;
  timestamp: string;
  onPanelUpdate?: (panelType: string | null, panelData: string | null) => void;
}

// --- Draft component (unchanged) ---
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

// --- Inline payment review cards ---

interface ReviewSuggestion {
  studentName: string;
  studentId: number;
  installmentId: number;
  installmentNumber: number;
  score: number;
  reason: string;
}

interface ReviewPayment {
  paymentId: number;
  amount: string;
  payerName: string;
  source: string;
  confirmation: string;
  receivedAt: string;
  rejectReason: string | null;
  suggestion: ReviewSuggestion | null;
  otherCandidates: ReviewSuggestion[];
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    neft: "NEFT", stripe: "Stripe", razorpay: "Razorpay",
    payglocal: "PayGlocal", cash: "Cash", screenshot: "Screenshot",
  };
  return labels[source] || source;
}

function confirmationLabel(c: string): string {
  const labels: Record<string, string> = {
    in_the_bank: "in the bank",
    seen_by_gateway: "seen by gateway",
    screenshot_only: "screenshot only",
  };
  return labels[c] || c;
}

async function fetchStudentProfile(studentId: number, onPanelUpdate: (type: string | null, data: string | null) => void) {
  try {
    const res = await fetch(`http://localhost:3001/api/students/${studentId}/status`);
    const data = await res.json();
    if (data.found) {
      onPanelUpdate("student_detail", JSON.stringify(data));
    }
  } catch {
    console.error("Failed to load student profile");
  }
}

function InlinePaymentCards({ payments, onStudentClick }: { payments: ReviewPayment[]; onStudentClick?: (studentId: number) => void }) {
  const [actionStatus, setActionStatus] = useState<Record<number, string>>({});

  const handleConfirm = async (paymentId: number, installmentId: number) => {
    setActionStatus(prev => ({ ...prev, [paymentId]: "confirming" }));
    try {
      const res = await fetch("http://localhost:3001/api/payments/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId, installment_id: installmentId }),
      });
      const result = await res.json();
      setActionStatus(prev => ({
        ...prev,
        [paymentId]: result.success ? "confirmed" : (result.message || "failed"),
      }));
    } catch {
      setActionStatus(prev => ({ ...prev, [paymentId]: "failed" }));
    }
  };

  const handleEscalate = async (paymentId: number) => {
    setActionStatus(prev => ({ ...prev, [paymentId]: "escalating" }));
    try {
      const res = await fetch("http://localhost:3001/api/payments/escalate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId }),
      });
      const result = await res.json();
      setActionStatus(prev => ({
        ...prev,
        [paymentId]: result.success ? "escalated" : "failed",
      }));
    } catch {
      setActionStatus(prev => ({ ...prev, [paymentId]: "failed" }));
    }
  };

  return (
    <div className="inline-cards">
      {payments.map((p) => {
        const status = actionStatus[p.paymentId];
        const isDone = status === "confirmed" || status === "escalated";

        return (
          <div key={p.paymentId} className={`inline-card ${isDone ? "done" : ""}`}>
            <div className="inline-card-header">
              <div>
                <strong>{p.payerName}</strong>
                <span className="inline-card-meta">
                  {sourceLabel(p.source)} · {p.receivedAt}
                </span>
              </div>
              <div className="inline-card-amount">
                <strong>{p.amount}</strong>
                <span className={`status ${p.confirmation === "in_the_bank" ? "paid" : "checking"}`}>
                  {confirmationLabel(p.confirmation)}
                </span>
              </div>
            </div>

            {/* Suggestion */}
            {p.suggestion && !isDone && (
              <div className="inline-card-suggestion">
                <Icon name="mark" size={14} />
                <span>
                  <strong
                    className={onStudentClick ? "clickable-name" : ""}
                    onClick={() => onStudentClick?.(p.suggestion!.studentId)}
                  >
                    {p.suggestion.studentName}
                  </strong> — Payment {p.suggestion.installmentNumber}
                  <span className="inline-card-reason">{p.suggestion.reason}</span>
                </span>
              </div>
            )}

            {/* Other candidates */}
            {p.otherCandidates && p.otherCandidates.length > 0 && !isDone && (
              <div className="inline-card-others">
                Also possible: {p.otherCandidates.map(c => c.studentName).join(", ")}
              </div>
            )}

            {/* Reject reason (no suggestion) */}
            {p.rejectReason && !p.suggestion && !isDone && (
              <div className="inline-card-warn">
                <Icon name="alert" size={14} /> {p.rejectReason}
              </div>
            )}

            {/* Actions */}
            {status === "confirmed" ? (
              <div className="inline-card-status paid">
                <Icon name="check" size={14} /> Matched
              </div>
            ) : status === "escalated" ? (
              <div className="inline-card-status checking">
                <Icon name="send" size={14} /> Sent to finance
              </div>
            ) : (
              <div className="inline-card-actions">
                {p.suggestion && (
                  <button
                    className="inline-action confirm"
                    onClick={() => handleConfirm(p.paymentId, p.suggestion!.installmentId)}
                    disabled={status === "confirming"}
                  >
                    <Icon name="check" size={14} />
                    {status === "confirming" ? "Confirming..." : "Confirm"}
                  </button>
                )}
                <button
                  className="inline-action escalate"
                  onClick={() => handleEscalate(p.paymentId)}
                  disabled={status === "escalating"}
                >
                  <Icon name="send" size={14} />
                  {status === "escalating" ? "Escalating..." : "Escalate"}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// --- Inline overdue cards ---

interface OverdueFamily {
  studentId: number;
  studentName: string;
  course: string;
  installmentId: number;
  amountOwed: string;
  dueDate: string;
  daysOverdue: number;
  parentName: string | null;
  reminderCount: number;
  lastReminderDate: string | null;
  suggestedTone: string;
  latestNote: string | null;
}

function InlineOverdueCards({ families, onStudentClick }: { families: OverdueFamily[]; onStudentClick?: (studentId: number) => void }) {
  const [actionStatus, setActionStatus] = useState<Record<number, string>>({});

  const handleMarkSent = async (studentId: number, installmentId: number) => {
    const key = installmentId;
    setActionStatus(prev => ({ ...prev, [key]: "sending" }));
    try {
      const res = await fetch("http://localhost:3001/api/overdue/mark-sent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: studentId, installment_id: installmentId }),
      });
      const result = await res.json();
      setActionStatus(prev => ({
        ...prev,
        [key]: result.success ? "sent" : "failed",
      }));
    } catch {
      setActionStatus(prev => ({ ...prev, [key]: "failed" }));
    }
  };

  const toneColors: Record<string, string> = {
    gentle: "#17623c",
    firm: "#72520b",
    escalation: "#a1353f",
  };

  return (
    <div className="inline-cards">
      {families.map((f) => {
        const status = actionStatus[f.installmentId];
        return (
          <div key={f.installmentId} className="inline-card">
            <div
              className={`inline-card-header ${onStudentClick ? "clickable-card" : ""}`}
              onClick={() => onStudentClick?.(f.studentId)}
            >
              <div>
                <strong>{f.studentName}</strong>
                <span className="inline-card-meta">{f.course}</span>
              </div>
              <div className="inline-card-amount">
                <strong>{f.amountOwed}</strong>
                <span className="status unpaid">{f.daysOverdue}d overdue</span>
              </div>
            </div>
            <div className="inline-card-meta" style={{ marginTop: 4 }}>
              Due {f.dueDate}
              {f.parentName && ` · ${f.parentName}`}
              {f.reminderCount > 0 && ` · ${f.reminderCount} reminder${f.reminderCount > 1 ? "s" : ""} sent`}
            </div>
            {f.latestNote && (
              <div className="inline-card-others">Note: {f.latestNote}</div>
            )}
            <div className="inline-card-actions">
              <span
                className="inline-tone-badge"
                style={{ color: toneColors[f.suggestedTone] || "var(--muted)" }}
              >
                {f.suggestedTone} tone
              </span>
              {status === "sent" ? (
                <span className="inline-card-status paid" style={{ margin: 0 }}>
                  <Icon name="check" size={14} /> Marked sent
                </span>
              ) : (
                <button
                  className="inline-action escalate"
                  onClick={() => handleMarkSent(f.studentId, f.installmentId)}
                  disabled={status === "sending"}
                >
                  <Icon name="mark" size={14} />
                  {status === "sending" ? "Marking..." : "Mark sent"}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// --- Main bubble component ---

export default function MessageBubble({ role, content, familyDraft, panelType, panelData, timestamp, onPanelUpdate }: MessageBubbleProps) {
  const isAgent = role === "agent";
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp));

  // Parse panel data for inline cards
  const handleStudentClick = onPanelUpdate
    ? (studentId: number) => fetchStudentProfile(studentId, onPanelUpdate)
    : undefined;

  let inlineCards: React.ReactNode = null;
  if (isAgent && panelType && panelData) {
    try {
      const data = JSON.parse(panelData);
      if (panelType === "payment_review" && data.found && data.payments?.length > 0) {
        // Normalize: old data uses `id`, new uses `paymentId`
        const normalized = data.payments.map((p: Record<string, unknown>) => ({
          ...p,
          paymentId: p.paymentId ?? p.id,
          otherCandidates: p.otherCandidates ?? [],
          suggestion: p.suggestion ?? null,
          rejectReason: p.rejectReason ?? null,
        }));
        inlineCards = <InlinePaymentCards payments={normalized} onStudentClick={handleStudentClick} />;
      } else if (panelType === "overdue_list" && data.found && data.families?.length > 0) {
        inlineCards = <InlineOverdueCards families={data.families} onStudentClick={handleStudentClick} />;
      }
    } catch {}
  }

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
        {inlineCards}
        {familyDraft && <Draft text={familyDraft} />}
        <time dateTime={new Date(timestamp).toISOString()}>
          {time}
          {!isAgent && <Icon name="check" size={14} />}
        </time>
      </div>
    </article>
  );
}
