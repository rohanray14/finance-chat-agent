interface OverdueFamily {
  studentName: string;
  course: string;
  amountOwed: string;
  dueDate: string;
  daysOverdue: number;
  parentName: string | null;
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

export default function OverdueList({ data }: { data: OverdueListData }) {
  if (!data.found || data.families.length === 0) {
    return (
      <div style={{ color: "#6b7280", textAlign: "center", marginTop: "2rem" }}>
        No overdue families
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.25rem", color: "#e5e7eb" }}>
        Overdue Families
      </h2>
      <span style={{ fontSize: "0.75rem", color: "#9ca3af" }}>
        {data.families.length} {data.families.length === 1 ? "family" : "families"} overdue
      </span>

      <div style={{ marginTop: "1rem" }}>
        {data.families.map((family, i) => (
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
          </div>
        ))}
      </div>
    </div>
  );
}
