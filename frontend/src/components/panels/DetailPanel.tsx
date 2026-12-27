import StudentDetail from "./StudentDetail";
import OverdueList from "./OverdueList";
import PaymentReview from "./PaymentReview";
import StudentSetup from "./StudentSetup";
import { API_BASE } from "../../config";

const glyphs = {
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface DetailPanelProps {
  panelType: string | null;
  panelData: string | null;
  onPanelUpdate: (type: string | null, data: string | null) => void;
}

export default function DetailPanel({ panelType, panelData, onPanelUpdate }: DetailPanelProps) {
  if (panelType === "student_detail_loading") {
    return (
      <>
        <div className="pane-heading">
          <div className="pane-icon details-icon"><Icon name="person" size={21} /></div>
          <div><h2 id="details-title">Loading...</h2><p>Fetching student details</p></div>
        </div>
        <div className="detail-loading">
          <div className="thinking-dots"><span /><span /><span /></div>
        </div>
      </>
    );
  }

  if (!panelType || !panelData) {
    return (
      <>
        <div className="pane-heading">
          <div className="pane-icon details-icon"><Icon name="person" size={21} /></div>
          <div><h2 id="details-title">Details</h2><p>Student and payment info</p></div>
        </div>
        <div className="detail-body" style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, color: "var(--muted)" }}>
          Ask a question to see details here
        </div>
      </>
    );
  }

  let data;
  try {
    data = JSON.parse(panelData);
  } catch {
    return null;
  }

  const refreshReviewQueue = async () => {
    try {
      const res = await fetch(`${API_BASE}/payments/review`);
      const newData = await res.json();
      onPanelUpdate("payment_review", JSON.stringify(newData));
    } catch {
      console.error("Failed to refresh review queue");
    }
  };

  const panelContent = (() => {
    switch (panelType) {
      case "student_detail":
        return <StudentDetail data={data} />;
      case "overdue_list":
        return <OverdueList data={data} />;
      case "payment_review":
        return <PaymentReview data={data} onRefresh={refreshReviewQueue} />;
      case "student_setup":
        return <StudentSetup data={data} />;
      default:
        return null;
    }
  })();

  // Dynamic titles — show student name when viewing a student
  const getTitle = (): { title: string; subtitle: string } => {
    if (panelType === "student_detail" && data?.student?.name) {
      return { title: data.student.name, subtitle: `${data.student.course} · Fee overview` };
    }
    const defaults: Record<string, { title: string; subtitle: string }> = {
      overdue_list: { title: "Overdue families", subtitle: "Families with late payments" },
      payment_review: { title: "Payment review", subtitle: "Unmatched payments" },
      student_setup: { title: "Student setup", subtitle: "New student created" },
    };
    return defaults[panelType] || { title: "Details", subtitle: "" };
  };

  const { title, subtitle } = getTitle();

  return (
    <>
      <div className="pane-heading">
        <div className="pane-icon details-icon"><Icon name="person" size={21} /></div>
        <div><h2 id="details-title">{title}</h2><p>{subtitle}</p></div>
      </div>
      <div className="detail-body">
        {panelContent}
      </div>
    </>
  );
}
