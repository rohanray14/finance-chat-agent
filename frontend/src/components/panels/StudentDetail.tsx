interface Installment {
  number: number;
  amount: string;
  dueDate: string;
  status: string;
  confirmation: string | null;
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

function confirmationLabel(confirmation: string | null): {
  text: string;
  color: string;
} {
  switch (confirmation) {
    case "in_the_bank":
      return { text: "In the bank", color: "#10b981" };
    case "seen_by_gateway":
      return { text: "Seen by gateway", color: "#f59e0b" };
    case "screenshot_only":
      return { text: "Screenshot only", color: "#ef4444" };
    default:
      return { text: "Unpaid", color: "#6b7280" };
  }
}

export default function StudentDetail({ data }: { data: StudentDetailData }) {
  if (!data.found) return null;

  return (
    <div>
      {/* Student header */}
      <div style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.25rem", color: "#e5e7eb" }}>
          {data.student.name}
        </h2>
        <span style={{ fontSize: "0.875rem", color: "#9ca3af" }}>
          {data.student.course}
        </span>
      </div>

      {/* Fee plan summary */}
      <div
        style={{
          padding: "0.75rem",
          backgroundColor: "#111827",
          borderRadius: "0.5rem",
          marginBottom: "1rem",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: "0.5rem",
          }}
        >
          <span style={{ color: "#9ca3af", fontSize: "0.75rem" }}>
            Total fee
          </span>
          <span style={{ color: "#e5e7eb", fontSize: "0.875rem" }}>
            {data.feePlan.totalFee}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginBottom: "0.5rem",
          }}
        >
          <span style={{ color: "#9ca3af", fontSize: "0.75rem" }}>GST</span>
          <span style={{ color: "#e5e7eb", fontSize: "0.875rem" }}>
            {data.feePlan.gstRate}
          </span>
        </div>
        {!data.feePlan.isStandardFee && data.feePlan.standardFee && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: "0.5rem",
            }}
          >
            <span style={{ color: "#f59e0b", fontSize: "0.75rem" }}>
              Standard fee
            </span>
            <span style={{ color: "#f59e0b", fontSize: "0.875rem" }}>
              {data.feePlan.standardFee}
            </span>
          </div>
        )}
      </div>

      {/* Summary bar */}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          marginBottom: "1rem",
        }}
      >
        <div
          style={{
            flex: 1,
            padding: "0.5rem",
            backgroundColor: "#064e3b",
            borderRadius: "0.5rem",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "0.65rem", color: "#6ee7b7" }}>Paid</div>
          <div style={{ fontSize: "1rem", color: "#e5e7eb", fontWeight: 600 }}>
            {data.summary.totalPaid}
          </div>
        </div>
        <div
          style={{
            flex: 1,
            padding: "0.5rem",
            backgroundColor: "#7f1d1d",
            borderRadius: "0.5rem",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "0.65rem", color: "#fca5a5" }}>Owed</div>
          <div style={{ fontSize: "1rem", color: "#e5e7eb", fontWeight: 600 }}>
            {data.summary.totalOwed}
          </div>
        </div>
      </div>

      {/* Next due date */}
      {data.summary.nextDueDate && (
        <div
          style={{
            fontSize: "0.8rem",
            color: "#9ca3af",
            marginBottom: "1rem",
          }}
        >
          Next due: {data.summary.nextDueDate}
        </div>
      )}

      {/* Installments */}
      <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginBottom: "0.5rem" }}>
        INSTALLMENTS
      </div>
      {data.installments.map((inst) => {
        const conf = confirmationLabel(
          inst.status === "paid" ? inst.confirmation : null
        );
        return (
          <div
            key={inst.number}
            style={{
              padding: "0.75rem",
              backgroundColor: "#111827",
              borderRadius: "0.5rem",
              marginBottom: "0.5rem",
              borderLeft: `3px solid ${conf.color}`,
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
                Payment {inst.number}
              </span>
              <span
                style={{
                  color: "#e5e7eb",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                }}
              >
                {inst.amount}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span style={{ color: "#6b7280", fontSize: "0.75rem" }}>
                Due {inst.dueDate}
              </span>
              <span style={{ color: conf.color, fontSize: "0.75rem" }}>
                {conf.text}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
