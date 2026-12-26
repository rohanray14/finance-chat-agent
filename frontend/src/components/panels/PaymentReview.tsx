const glyphs = {
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
  check: "m5 12 4 4L19 6",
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

export default function PaymentReview({ data }: { data: PaymentReviewData }) {
  if (!data.found || data.payments.length === 0) {
    return <p style={{ color: "var(--muted)", textAlign: "center", marginTop: "2rem" }}>No payments to review</p>;
  }

  return (
    <>
      <div style={{ marginBottom: "12px" }}>
        <span style={{ color: "var(--muted)" }}>
          {data.payments.length} unmatched {data.payments.length === 1 ? "payment" : "payments"}
        </span>
      </div>

      <ol className="installments">
        {data.payments.map((payment, i) => {
          const isNew = isReviewPayment(payment);
          return (
            <li key={isNew ? payment.paymentId : (payment as LegacyPayment).id} style={{ display: "block", padding: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
                <strong>{payment.payerName}</strong>
                <strong>{payment.amount}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", color: "var(--muted)" }}>
                <span>{sourceLabel(payment.source)} · {payment.receivedAt}</span>
                <span className="status checking">{payment.confirmation.replace(/_/g, " ")}</span>
              </div>

              {isNew && payment.suggestion && (
                <div className="student-card" style={{ marginBottom: "6px" }}>
                  <span className={`installment-icon ${scoreClass(payment.suggestion.score)}`} style={{ width: "28px", height: "28px" }}>
                    <Icon name="check" size={15} />
                  </span>
                  <div>
                    <strong>{payment.suggestion.studentName} — Payment {payment.suggestion.installmentNumber}</strong>
                    <p style={{ margin: 0, fontSize: "13px" }}>{payment.suggestion.reason}</p>
                  </div>
                </div>
              )}

              {isNew && payment.otherCandidates.length > 0 && (
                <div style={{ fontSize: "13px", color: "var(--muted)", marginTop: "4px" }}>
                  Also possible: {payment.otherCandidates.map(c => c.studentName).join(", ")}
                </div>
              )}

              {isNew && payment.rejectReason && !payment.suggestion && (
                <div style={{ fontSize: "13px", color: "#72520b", marginTop: "4px" }}>
                  <Icon name="info" size={14} /> {payment.rejectReason}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
