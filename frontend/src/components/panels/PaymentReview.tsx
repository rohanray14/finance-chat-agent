interface UnmatchedPayment {
  id: number;
  amount: string;
  payerName: string;
  source: string;
  confirmation: string;
  receivedAt: string;
}

interface PaymentReviewData {
  found: boolean;
  payments: UnmatchedPayment[];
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
        {data.payments.map((payment) => (
          <div
            key={payment.id}
            style={{
              padding: "0.75rem",
              backgroundColor: "#111827",
              borderRadius: "0.5rem",
              marginBottom: "0.5rem",
              borderLeft: "3px solid #8b5cf6",
            }}
          >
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
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span style={{ color: "#6b7280", fontSize: "0.75rem" }}>
                {sourceLabel(payment.source)} — {payment.receivedAt}
              </span>
              <span style={{ color: "#8b5cf6", fontSize: "0.75rem" }}>
                {payment.confirmation.replace(/_/g, " ")}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
