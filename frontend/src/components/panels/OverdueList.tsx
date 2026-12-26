const glyphs = {
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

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
  suggestedTone: "gentle" | "firm" | "escalation";
  latestNote: string | null;
  promiseDate: string | null;
}

interface OverdueListData {
  found: boolean;
  families: OverdueFamily[];
}

function toneClass(tone: string): string {
  switch (tone) {
    case "gentle": return "paid";
    case "firm": return "checking";
    case "escalation": return "unpaid";
    default: return "";
  }
}

function toneLabel(tone: string): string {
  return tone.charAt(0).toUpperCase() + tone.slice(1);
}

export default function OverdueList({ data }: { data: OverdueListData }) {
  if (!data.found || data.families.length === 0) {
    return <p style={{ color: "var(--muted)", textAlign: "center", marginTop: "2rem" }}>No overdue families</p>;
  }

  const handleMarkSent = async (studentId: number, installmentId: number) => {
    try {
      await fetch("http://localhost:3001/api/overdue/mark-sent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: studentId, installment_id: installmentId }),
      });
    } catch {
      console.error("Failed to mark reminder as sent");
    }
  };

  return (
    <>
      <div style={{ marginBottom: "12px" }}>
        <span style={{ color: "var(--muted)" }}>
          {data.families.length} {data.families.length === 1 ? "family" : "families"} with overdue payments
        </span>
      </div>

      <ol className="installments">
        {data.families.map((family, i) => (
          <li key={i} style={{ display: "block", padding: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <div>
                <strong>{family.studentName}</strong>
                <span style={{ color: "var(--muted)", marginLeft: "8px" }}>{family.course}</span>
              </div>
              <strong>{family.amountOwed}</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <span style={{ color: "var(--muted)" }}>
                Due {family.dueDate}
                {family.parentName && ` · ${family.parentName}`}
              </span>
              <span className={`status unpaid`}>{family.daysOverdue} days late</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--muted)" }}>
                <Icon name="clock" size={15} />
                {family.reminderCount > 0
                  ? `${family.reminderCount} reminder${family.reminderCount > 1 ? "s" : ""}, last ${family.lastReminderDate}`
                  : "No reminders sent"}
                <span className={`status ${toneClass(family.suggestedTone)}`}>{toneLabel(family.suggestedTone)}</span>
              </div>
              <button
                onClick={() => handleMarkSent(family.studentId, family.installmentId)}
                className="copy-button"
                style={{ minHeight: "32px", fontSize: "12px", padding: "0 8px" }}
              >
                Mark sent
              </button>
            </div>
            {family.latestNote && (
              <div style={{ marginTop: "8px", padding: "8px", background: "var(--pale)", borderRadius: "8px", fontSize: "13px", color: "var(--muted)", fontStyle: "italic" }}>
                <Icon name="info" size={14} /> {family.latestNote}
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}
