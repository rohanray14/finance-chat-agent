const glyphs = {
  check: "m5 12 4 4L19 6",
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
}

interface StudentSetupData {
  success: boolean;
  message?: string;
  student?: { id: number; name: string; course: string };
  feePlan?: {
    totalFee: string;
    baseFee: string;
    gst: string;
    gstRate: string;
    isStandardFee: boolean;
    standardFee: string | null;
  };
  installments?: Installment[];
  payer?: { name: string; relationship: string };
}

function initials(name: string): string {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

export default function StudentSetup({ data }: { data: StudentSetupData }) {
  if (!data.success) {
    return (
      <div className="detail-note" style={{ color: "#72520b" }}>
        <Icon name="info" size={17} />
        <p>{data.message || "Setup incomplete"}</p>
      </div>
    );
  }

  return (
    <>
      <section className="student-card" aria-label="New student">
        <div className="student-avatar" aria-hidden="true">{initials(data.student?.name || "")}</div>
        <div>
          <h3>{data.student?.name}</h3>
          <p>{data.student?.course}</p>
        </div>
        <span className="status paid" style={{ marginLeft: "auto" }}>Created</span>
      </section>

      <section className="detail-section">
        <div className="section-heading">
          <h3>Fee plan</h3>
          <span>{data.installments?.length} installments</span>
        </div>
        <dl className="plan-grid">
          <div><dt>Base fee</dt><dd>{data.feePlan?.baseFee}</dd></div>
          <div><dt>GST ({data.feePlan?.gstRate})</dt><dd>{data.feePlan?.gst}</dd></div>
          <div><dt>Total</dt><dd>{data.feePlan?.totalFee}</dd></div>
        </dl>
        {!data.feePlan?.isStandardFee && data.feePlan?.standardFee && (
          <div className="detail-note" style={{ color: "#72520b" }}>
            <Icon name="info" size={17} />
            <p>Non-standard fee — standard is {data.feePlan.standardFee}</p>
          </div>
        )}
      </section>

      <section className="detail-section">
        <div className="section-heading">
          <h3>Installments</h3>
          <span>{data.installments?.length} payments</span>
        </div>
        <ol className="installments">
          {data.installments?.map(inst => (
            <li key={inst.number}>
              <span className="installment-icon unpaid" aria-hidden="true">
                <Icon name="calendar" size={18} />
              </span>
              <div className="installment-title">
                <strong>Payment {inst.number}</strong>
                <span>Due {inst.dueDate}</span>
              </div>
              <div className="installment-value">
                <strong>{inst.amount}</strong>
                <span className="status unpaid">Unpaid</span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {data.payer && (
        <section className="student-card" style={{ marginTop: "16px" }}>
          <div className="student-avatar" aria-hidden="true" style={{ width: "36px", height: "36px", fontSize: "14px" }}>
            {initials(data.payer.name)}
          </div>
          <div>
            <h3 style={{ fontSize: "15px" }}>{data.payer.name}</h3>
            <p>{data.payer.relationship}</p>
          </div>
        </section>
      )}
    </>
  );
}
