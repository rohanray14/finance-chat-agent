import StudentDetail from "./StudentDetail";
import OverdueList from "./OverdueList";
import PaymentReview from "./PaymentReview";
import StudentSetup from "./StudentSetup";

interface DetailPanelProps {
  panelType: string | null;
  panelData: string | null;
}

export default function DetailPanel({ panelType, panelData }: DetailPanelProps) {
  if (!panelType || !panelData) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          color: "#6b7280",
          fontSize: "0.875rem",
        }}
      >
        Ask a question to see details here
      </div>
    );
  }

  let data;
  try {
    data = JSON.parse(panelData);
  } catch {
    return null;
  }

  switch (panelType) {
    case "student_detail":
      return <StudentDetail data={data} />;
    case "overdue_list":
      return <OverdueList data={data} />;
    case "payment_review":
      return <PaymentReview data={data} />;
    case "student_setup":
      return <StudentSetup data={data} />;
    default:
      return null;
  }
}
