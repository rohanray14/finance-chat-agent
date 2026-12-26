const glyphs = {
  check: "m5 12 4 4L19 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
  calendar: "M4 6h16v14H4zM8 4v4m8-4v4M4 10h16",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface Installment {
  number: number;
  amount: string;
  dueDate: string;
  status: string;
  confirmation: string | null;
  displayStatus: string;
}

interface StudentDetailData {
  found: boolean;
  student: { name: string; course: string };
  feePlan: {
    totalFee: string;
    currency: string;
    gstRate: string;
    isStandardFee: boolean;
    standardFee: string | null;
  };
  installments: Installment[];
  summary: {
    totalPaid: string;
    totalOwed: string;
    nextDueDate: string | null;
  };
}

function statusClass(displayStatus: string): string {
  if (displayStatus.startsWith("Paid")) return "paid";
  if (displayStatus.startsWith("Being checked")) return "checking";
  return "unpaid";
}

function statusIcon(displayStatus: string): keyof typeof glyphs {
  if (displayStatus.startsWith("Paid")) return "check";
  if (displayStatus.startsWith("Being checked")) return "clock";
  return "calendar";
}

function initials(name: string): string {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

export default function StudentDetail({ data }: { data: StudentDetailData }) {
  if (!data.found) return null;

  const paidCount = data.installments.filter(i => i.status === "paid").length;
  const totalCount = data.installments.length;

  return (
    <>
      <section className="student-card" aria-label="Student profile">
        <div className="student-avatar" aria-hidden="true">{initials(data.student.name)}</div>
        <div>
          <h3>{data.student.name}</h3>
          <p>{data.student.course}</p>
        </div>
      </section>

      <section className="detail-section">
        <div className="section-heading">
          <h3>Fee plan</h3>
          <span>{totalCount} installments · {data.feePlan.currency}</span>
        </div>
        <dl className="plan-grid">
          <div><dt>Total fees</dt><dd>{data.feePlan.totalFee}</dd></div>
          <div><dt>Paid</dt><dd>{data.summary.totalPaid}</dd></div>
          <div><dt>Owed</dt><dd>{data.summary.totalOwed}</dd></div>
        </dl>
        <div className="progress-meta">
          <span>Payment progress</span>
          <strong>{paidCount}/{totalCount} paid</strong>
        </div>
        <progress aria-label="Fees paid" max={totalCount} value={paidCount} />
        {!data.feePlan.isStandardFee && data.feePlan.standardFee && (
          <div className="detail-note" style={{ color: "#72520b" }}>
            <Icon name="info" size={17} />
            <p>Non-standard fee — standard is {data.feePlan.standardFee}</p>
          </div>
        )}
      </section>

      <section className="detail-section">
        <div className="section-heading">
          <h3>Installments</h3>
          <span>{totalCount} payments</span>
        </div>
        <ol className="installments">
          {data.installments.map(inst => {
            const cls = statusClass(inst.displayStatus);
            return (
              <li key={inst.number}>
                <span className={`installment-icon ${cls}`} aria-hidden="true">
                  <Icon name={statusIcon(inst.displayStatus)} size={18} />
                </span>
                <div className="installment-title">
                  <strong>Payment {inst.number}</strong>
                  <span>Due {inst.dueDate}</span>
                </div>
                <div className="installment-value">
                  <strong>{inst.amount}</strong>
                  <span className={`status ${cls}`}>{inst.displayStatus}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {data.summary.nextDueDate && (
        <div className="detail-note">
          <Icon name="info" size={17} />
          <p>Next payment due {data.summary.nextDueDate}</p>
        </div>
      )}

      <div className="detail-note">
        <Icon name="info" size={17} />
        <p>Only payments confirmed in the bank count toward payment progress.</p>
      </div>
    </>
  );
}
