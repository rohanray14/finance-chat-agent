import { useState } from "react";

const glyphs = {
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
  check: "m5 12 4 4L19 6",
  send: "M3 11l18-8-8 18-2-8-8-2zM11 13l5-5",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface Suggestion {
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
  suggestion: Suggestion | null;
  otherCandidates: Suggestion[];
}

interface LegacyPayment {
  id: number;
  amount: string;
  payerName: string;
  source: string;
  confirmation: string;
  receivedAt: string;
}

type PaymentReviewData =
  | { found: boolean; payments: ReviewPayment[] }
  | { found: boolean; payments: LegacyPayment[] };

function isReviewPayment(p: ReviewPayment | LegacyPayment): p is ReviewPayment {
  return "paymentId" in p;
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    neft: "NEFT", stripe: "Stripe", razorpay: "Razorpay",
    payglocal: "PayGlocal", cash: "Cash", screenshot: "Screenshot",
  };
  return labels[source] || source;
}

function scoreClass(score: number): string {
  if (score >= 0.7) return "checking";
  if (score >= 0.4) return "checking";
  return "unpaid";
}

interface PaymentReviewProps {
  data: PaymentReviewData;
  onRefresh: () => void;
}

export default function PaymentReview({ data, onRefresh }: PaymentReviewProps) {
  const [actionStatus, setActionStatus] = useState<Record<number, string>>({});

  if (!data.found || data.payments.length === 0) {
    return <p style={{ color: "var(--muted)", textAlign: "center", marginTop: "2rem" }}>No payments to review</p>;
  }

  const handleConfirm = async (paymentId: number, installmentId: number) => {
    setActionStatus(prev => ({ ...prev, [paymentId]: "confirming" }));
    try {
      const res = await fetch("http://localhost:3001/api/payments/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId, installment_id: installmentId }),
      });
      const result = await res.json();
      if (result.success) {
        setActionStatus(prev => ({ ...prev, [paymentId]: "confirmed" }));
        setTimeout(onRefresh, 1000);
      } else {
        setActionStatus(prev => ({ ...prev, [paymentId]: result.message || "failed" }));
      }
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
      if (result.success) {
        setActionStatus(prev => ({ ...prev, [paymentId]: "escalated" }));
      } else {
        setActionStatus(prev => ({ ...prev, [paymentId]: "failed" }));
      }
    } catch {
      setActionStatus(prev => ({ ...prev, [paymentId]: "failed" }));
    }
  };

  return (
    <>
      <div style={{ marginBottom: "12px" }}>
        <span style={{ color: "var(--muted)" }}>
          {data.payments.length} unmatched {data.payments.length === 1 ? "payment" : "payments"}
        </span>
      </div>

      <ol className="installments">
        {data.payments.map((payment) => {
          const isNew = isReviewPayment(payment);
          const paymentId = isNew ? payment.paymentId : (payment as LegacyPayment).id;
          const status = actionStatus[paymentId];

          return (
            <li key={paymentId} style={{ display: "block", padding: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <strong>{payment.payerName}</strong>
                <strong>{payment.amount}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", color: "var(--muted)" }}>
                <span>{sourceLabel(payment.source)} · {payment.receivedAt}</span>
                <span className="status checking">{payment.confirmation.replace(/_/g, " ")}</span>
              </div>

              {/* Suggestion with confirm button */}
              {isNew && payment.suggestion && (
                <div className="student-card" style={{ marginBottom: "6px", flexWrap: "nowrap" }}>
                  <span className={`installment-icon ${scoreClass(payment.suggestion.score)}`} style={{ width: "28px", height: "28px" }}>
                    <Icon name="check" size={15} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{payment.suggestion.studentName} — Payment {payment.suggestion.installmentNumber}</strong>
                    <p style={{ margin: 0, fontSize: "13px" }}>{payment.suggestion.reason}</p>
                  </div>
                </div>
              )}

              {/* Other candidates */}
              {isNew && payment.otherCandidates.length > 0 && (
                <div style={{ fontSize: "13px", color: "var(--muted)", marginBottom: "8px" }}>
                  Also possible: {payment.otherCandidates.map(c => c.studentName).join(", ")}
                </div>
              )}

              {/* Reject reason */}
              {isNew && payment.rejectReason && !payment.suggestion && (
                <div style={{ fontSize: "13px", color: "#72520b", marginBottom: "8px" }}>
                  <Icon name="info" size={14} /> {payment.rejectReason}
                </div>
              )}

              {/* Action buttons */}
              {status === "confirmed" ? (
                <div className="status paid" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Icon name="check" size={14} /> Matched
                </div>
              ) : status === "escalated" ? (
                <div className="status checking" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Icon name="send" size={14} /> Sent to finance
                </div>
              ) : (
                <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                  {isNew && payment.suggestion && (
                    <button
                      className="copy-button"
                      style={{ minHeight: "36px", fontSize: "13px", padding: "0 12px", borderColor: "#bddccb", color: "#20583f" }}
                      onClick={() => handleConfirm(paymentId, payment.suggestion!.installmentId)}
                      disabled={status === "confirming"}
                    >
                      <Icon name="check" size={15} />
                      {status === "confirming" ? "Confirming..." : "Confirm match"}
                    </button>
                  )}
                  <button
                    className="copy-button"
                    style={{ minHeight: "36px", fontSize: "13px", padding: "0 12px" }}
                    onClick={() => handleEscalate(paymentId)}
                    disabled={status === "escalating"}
                  >
                    <Icon name="send" size={15} />
                    {status === "escalating" ? "Escalating..." : "Escalate"}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
