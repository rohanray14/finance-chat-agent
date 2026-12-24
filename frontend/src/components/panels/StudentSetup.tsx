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

export default function StudentSetup({ data }: { data: StudentSetupData }) {
  if (!data.success) {
    return (
      <div style={{ color: "#f59e0b", padding: "1rem" }}>
        <h3 style={{ margin: "0 0 0.5rem", fontSize: "1rem" }}>Setup Incomplete</h3>
        <p style={{ fontSize: "0.875rem", margin: 0 }}>{data.message}</p>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ margin: "0 0 0.25rem", fontSize: "1.25rem", color: "#10b981" }}>
        Student Setup Complete
      </h2>
      <span style={{ fontSize: "0.75rem", color: "#9ca3af" }}>
        New student created
      </span>

      {/* Student info */}
      <div
        style={{
          marginTop: "1rem",
          padding: "0.75rem",
          backgroundColor: "#111827",
          borderRadius: "0.5rem",
          borderLeft: "3px solid #10b981",
        }}
      >
        <div style={{ color: "#e5e7eb", fontSize: "0.875rem", fontWeight: 600 }}>
          {data.student?.name}
        </div>
        <div style={{ color: "#9ca3af", fontSize: "0.75rem" }}>
          {data.student?.course}
        </div>
      </div>

      {/* Fee plan */}
      <div
        style={{
          marginTop: "0.75rem",
          padding: "0.75rem",
          backgroundColor: "#111827",
          borderRadius: "0.5rem",
        }}
      >
        <div style={{ fontSize: "0.7rem", color: "#9ca3af", marginBottom: "0.5rem" }}>
          FEE PLAN
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
          <span style={{ color: "#9ca3af", fontSize: "0.75rem" }}>Base fee</span>
          <span style={{ color: "#e5e7eb", fontSize: "0.875rem" }}>{data.feePlan?.baseFee}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.25rem" }}>
          <span style={{ color: "#9ca3af", fontSize: "0.75rem" }}>GST ({data.feePlan?.gstRate})</span>
          <span style={{ color: "#e5e7eb", fontSize: "0.875rem" }}>{data.feePlan?.gst}</span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            paddingTop: "0.25rem",
            borderTop: "1px solid #374151",
            marginTop: "0.25rem",
          }}
        >
          <span style={{ color: "#e5e7eb", fontSize: "0.75rem", fontWeight: 600 }}>Total</span>
          <span style={{ color: "#e5e7eb", fontSize: "0.875rem", fontWeight: 600 }}>
            {data.feePlan?.totalFee}
          </span>
        </div>
        {!data.feePlan?.isStandardFee && data.feePlan?.standardFee && (
          <div style={{ marginTop: "0.4rem", color: "#f59e0b", fontSize: "0.7rem" }}>
            Non-standard fee — standard is {data.feePlan.standardFee}
          </div>
        )}
      </div>

      {/* Installments */}
      <div style={{ marginTop: "0.75rem" }}>
        <div style={{ fontSize: "0.7rem", color: "#9ca3af", marginBottom: "0.5rem" }}>
          INSTALLMENTS
        </div>
        {data.installments?.map((inst) => (
          <div
            key={inst.number}
            style={{
              padding: "0.5rem 0.75rem",
              backgroundColor: "#111827",
              borderRadius: "0.5rem",
              marginBottom: "0.4rem",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <div>
              <span style={{ color: "#e5e7eb", fontSize: "0.8rem" }}>
                Payment {inst.number}
              </span>
              <span style={{ color: "#6b7280", fontSize: "0.7rem", marginLeft: "0.5rem" }}>
                Due {inst.dueDate}
              </span>
            </div>
            <span style={{ color: "#e5e7eb", fontSize: "0.8rem", fontWeight: 600 }}>
              {inst.amount}
            </span>
          </div>
        ))}
      </div>

      {/* Payer */}
      <div
        style={{
          marginTop: "0.75rem",
          padding: "0.5rem 0.75rem",
          backgroundColor: "#111827",
          borderRadius: "0.5rem",
          fontSize: "0.8rem",
        }}
      >
        <span style={{ color: "#9ca3af" }}>Payer: </span>
        <span style={{ color: "#e5e7eb" }}>
          {data.payer?.name} ({data.payer?.relationship})
        </span>
      </div>
    </div>
  );
}
