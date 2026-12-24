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

function urgencyColor(days: number): string {
  if (days > 30) return "#ef4444";
  if (days > 14) return "#f59e0b";
  return "#fb923c";
}

function toneLabel(tone: string): { text: string; color: string } {
  switch (tone) {
    case "gentle":
      return { text: "Gentle", color: "#10b981" };
    case "firm":
      return { text: "Firm", color: "#f59e0b" };
    case "escalation":
      return { text: "Escalation", color: "#ef4444" };
    default:
      return { text: tone, color: "#6b7280" };
  }
}

export default function OverdueList({ data }: { data: OverdueListData }) {
  if (!data.found || data.families.length === 0) {
    return (
      <div style={{ color: "#6b7280", textAlign: "center", marginTop: "2rem" }}>
        No overdue families
      </div>
    );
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
    <div>
      <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.25rem", color: "#e5e7eb" }}>
        Overdue Families
      </h2>
      <span style={{ fontSize: "0.75rem", color: "#9ca3af" }}>
        {data.families.length} {data.families.length === 1 ? "family" : "families"} overdue
      </span>

      <div style={{ marginTop: "1rem" }}>
        {data.families.map((family, i) => {
          const tone = toneLabel(family.suggestedTone);
          return (
            <div
              key={i}
              style={{
                padding: "0.75rem",
                backgroundColor: "#111827",
                borderRadius: "0.5rem",
                marginBottom: "0.5rem",
                borderLeft: `3px solid ${urgencyColor(family.daysOverdue)}`,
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
                  {family.studentName}
                </span>
                <span
                  style={{
                    color: "#e5e7eb",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                  }}
                >
                  {family.amountOwed}
                </span>
              </div>
              <div style={{ color: "#9ca3af", fontSize: "0.75rem", marginBottom: "0.25rem" }}>
                {family.course}
                {family.parentName && ` — ${family.parentName}`}
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: "0.25rem",
                }}
              >
                <span style={{ color: "#6b7280", fontSize: "0.75rem" }}>
                  Due {family.dueDate}
                </span>
                <span
                  style={{
                    color: urgencyColor(family.daysOverdue),
                    fontSize: "0.75rem",
                    fontWeight: 600,
                  }}
                >
                  {family.daysOverdue} days late
                </span>
              </div>

              {/* Reminder info row */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "0.5rem",
                  paddingTop: "0.5rem",
                  borderTop: "1px solid #1f2937",
                }}
              >
                <div style={{ fontSize: "0.7rem", color: "#6b7280" }}>
                  {family.reminderCount > 0
                    ? `${family.reminderCount} reminder${family.reminderCount > 1 ? "s" : ""}, last ${family.lastReminderDate}`
                    : "No reminders sent"}
                  <span
                    style={{
                      marginLeft: "0.5rem",
                      color: tone.color,
                      fontWeight: 600,
                    }}
                  >
                    {tone.text}
                  </span>
                </div>
                <button
                  onClick={() => handleMarkSent(family.studentId, family.installmentId)}
                  style={{
                    padding: "0.25rem 0.5rem",
                    fontSize: "0.65rem",
                    borderRadius: "0.25rem",
                    border: "1px solid #374151",
                    backgroundColor: "#1f2937",
                    color: "#9ca3af",
                    cursor: "pointer",
                  }}
                >
                  Mark sent
                </button>
              </div>

              {/* Latest note */}
              {family.latestNote && (
                <div
                  style={{
                    marginTop: "0.4rem",
                    padding: "0.3rem 0.5rem",
                    backgroundColor: "#1f2937",
                    borderRadius: "0.25rem",
                    fontSize: "0.7rem",
                    color: "#9ca3af",
                    fontStyle: "italic",
                  }}
                >
                  {family.latestNote}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
