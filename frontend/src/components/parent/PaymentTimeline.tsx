interface Payment {
  id: number;
  amount_paise: number;
  currency: string;
  method: string;
  confirmation_level: string;
  created_at: string;
  student_name?: string;
}

function formatPaise(paise: number, currency: string): string {
  const amount = paise / 100;
  const symbol = currency === "INR" ? "\u20B9" : currency === "USD" ? "$" : currency + " ";
  return symbol + amount.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function methodLabel(method: string): string {
  switch (method) {
    case "upi": return "UPI";
    case "bank_transfer": return "Bank Transfer";
    case "credit_card": return "Credit Card";
    default: return method;
  }
}

interface StatusInfo {
  label: string;
  dotClass: string;
  badgeClass: string;
}

function confirmationStatus(level: string): StatusInfo {
  switch (level) {
    case "in_the_bank":
      return { label: "Confirmed", dotClass: "pp-timeline-dot--confirmed", badgeClass: "pp-badge--paid" };
    case "seen_by_gateway":
      return { label: "Being verified", dotClass: "pp-timeline-dot--verifying", badgeClass: "pp-badge--checking" };
    case "screenshot_only":
    default:
      return { label: "Being checked", dotClass: "pp-timeline-dot--checking", badgeClass: "pp-badge--checking" };
  }
}

export default function PaymentTimeline({ payments }: { payments: Payment[] }) {
  if (!payments || payments.length === 0) {
    return (
      <div className="pp-card">
        <div className="pp-empty">
          <p>No payments recorded yet.</p>
        </div>
      </div>
    );
  }

  // Sort most recent first
  const sorted = [...payments].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return (
    <div className="pp-card">
      <ul className="pp-timeline">
        {sorted.map((p) => {
          const status = confirmationStatus(p.confirmation_level);
          return (
            <li className="pp-timeline-item" key={p.id}>
              <div className={`pp-timeline-dot ${status.dotClass}`} />
              <div className="pp-timeline-info">
                <p className="pp-tl-amount">{formatPaise(p.amount_paise, p.currency)}</p>
                <p className="pp-tl-method">
                  {methodLabel(p.method)}
                  {p.student_name ? ` \u00B7 ${p.student_name}` : ""}
                </p>
              </div>
              <div className="pp-timeline-date">
                <div>{formatDate(p.created_at)}</div>
                <div className="pp-timeline-status">
                  <span className={`pp-badge ${status.badgeClass}`}>{status.label}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
