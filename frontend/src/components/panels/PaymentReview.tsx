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

// Legacy format from get_unmatched_payments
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
    neft: "NEFT",
    stripe: "Stripe",
    razorpay: "Razorpay",
    payglocal: "PayGlocal",
    cash: "Cash",
    screenshot: "Screenshot",
  };
  return labels[source] || source;
}

function scoreColor(score: number): string {
  if (score >= 0.7) return "#f59e0b";
  if (score >= 0.4) return "#fb923c";
  return "#6b7280";
}

export default function PaymentReview({ data }: { data: PaymentReviewData }) {
  if (!data.found || data.payments.length === 0) {
    return (
      <div style={{ color: "#6b7280", textAlign: "center", marginTop: "2rem" }}>
        No payments to review
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.25rem", color: "#e5e7eb" }}>
        Payments to Review
      </h2>
      <span style={{ fontSize: "0.75rem", color: "#9ca3af" }}>
        {data.payments.length} unmatched{" "}
        {data.payments.length === 1 ? "payment" : "payments"}
      </span>

      <div style={{ marginTop: "1rem" }}>
        {data.payments.map((payment, i) => {
          const isNew = isReviewPayment(payment);
          return (
            <div
              key={isNew ? payment.paymentId : (payment as LegacyPayment).id}
              style={{
                padding: "0.75rem",
                backgroundColor: "#111827",
                borderRadius: "0.5rem",
                marginBottom: "0.75rem",
                borderLeft: "3px solid #8b5cf6",
              }}
            >
              {/* Header: payer + amount */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "0.25rem",
                }}
              >
                <span style={{ color: "#e5e7eb", fontSize: "0.875rem" }}>
                  {payment.payerName}
                </span>
                <span
                  style={{
                    color: "#e5e7eb",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                  }}
                >
                  {payment.amount}
                </span>
              </div>

              {/* Source + date */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "0.5rem",
                }}
              >
                <span style={{ color: "#6b7280", fontSize: "0.75rem" }}>
                  {sourceLabel(payment.source)} — {payment.receivedAt}
                </span>
                <span style={{ color: "#8b5cf6", fontSize: "0.75rem" }}>
                  {payment.confirmation.replace(/_/g, " ")}
                </span>
              </div>

              {/* Suggestion (new format only) */}
              {isNew && payment.suggestion && (
                <div
                  style={{
                    padding: "0.5rem",
                    backgroundColor: "#1f2937",
                    borderRadius: "0.25rem",
                    marginBottom: "0.4rem",
                  }}
                >
                  <div style={{ fontSize: "0.7rem", color: "#9ca3af", marginBottom: "0.25rem" }}>
                    SUGGESTED MATCH
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "#e5e7eb" }}>
                    {payment.suggestion.studentName} — Payment {payment.suggestion.installmentNumber}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: scoreColor(payment.suggestion.score), marginTop: "0.15rem" }}>
                    {payment.suggestion.reason}
                  </div>
                </div>
              )}

              {/* Other candidates */}
              {isNew && payment.otherCandidates.length > 0 && (
                <div style={{ fontSize: "0.65rem", color: "#6b7280", marginTop: "0.25rem" }}>
                  Also possible: {payment.otherCandidates.map((c) => c.studentName).join(", ")}
                </div>
              )}

              {/* Reject reason */}
              {isNew && payment.rejectReason && !payment.suggestion && (
                <div style={{ fontSize: "0.7rem", color: "#f59e0b", marginTop: "0.25rem" }}>
                  {payment.rejectReason}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
