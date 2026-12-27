import { useState, useEffect } from "react";
import { API_BASE } from "../../config";

interface Payment {
  id: number;
  amount: string;
  source: string;
  confirmation: string; // "Confirmed" or "Being verified"
  referenceId: string | null;
  receivedAt: string;
  studentName: string;
  studentCourse: string;
  installmentNumber: number;
  dueDate: string;
}

function sourceLabel(source: string): string {
  switch (source) {
    case "neft": return "Bank Transfer";
    case "stripe": return "Credit Card";
    case "razorpay": return "Razorpay";
    default: return source;
  }
}

export default function PaymentTimeline({ token }: { token: string }) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/parent/payment-history?token=${token}`)
      .then((r) => r.json())
      .then((data) => setPayments(data.payments || []))
      .catch(() => setPayments([]))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="pp-card">
        <div className="pp-empty"><p>Loading payments...</p></div>
      </div>
    );
  }

  if (payments.length === 0) {
    return (
      <div className="pp-card">
        <div className="pp-empty"><p>No payments recorded yet.</p></div>
      </div>
    );
  }

  return (
    <div className="pp-card">
      <ul className="pp-timeline">
        {payments.map((p) => {
          const confirmed = p.confirmation === "Confirmed";
          return (
            <li className="pp-timeline-item" key={p.id}>
              <div className={`pp-timeline-dot ${confirmed ? "pp-timeline-dot--confirmed" : "pp-timeline-dot--checking"}`} />
              <div className="pp-timeline-info">
                <p className="pp-tl-amount">{p.amount}</p>
                <p className="pp-tl-method">
                  {sourceLabel(p.source)} &middot; {p.studentName} &middot; Payment {p.installmentNumber}
                </p>
                {p.referenceId && (
                  <p className="pp-tl-ref">Ref: {p.referenceId}</p>
                )}
              </div>
              <div className="pp-timeline-date">
                <div>{p.receivedAt}</div>
                <div className="pp-timeline-status">
                  <span className={`pp-badge ${confirmed ? "pp-badge--paid" : "pp-badge--checking"}`}>
                    {p.confirmation}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
