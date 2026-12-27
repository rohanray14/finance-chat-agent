import StudentDetail from "./StudentDetail";
import StudentSetup from "./StudentSetup";

const glyphs = {
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface DetailPanelProps {
  panelType: string | null;
  panelData: string | null;
}

export default function DetailPanel({ panelType, panelData }: DetailPanelProps) {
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

  // Only render for student-specific panel types
  const isStudentPanel = panelType === "student_detail" || panelType === "student_setup" || panelType === "payer_detail";

  if (!isStudentPanel || !panelData) {
    return (
      <>
        <div className="pane-heading">
          <div className="pane-icon details-icon"><Icon name="person" size={21} /></div>
          <div><h2 id="details-title">Details</h2><p>Student and payment info</p></div>
        </div>
        <div className="detail-body" style={{ display: "flex", alignItems: "center", justifyContent: "center", flex: 1, color: "var(--muted)" }}>
          Click a student name or card to see details here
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

  const panelContent = (() => {
    switch (panelType) {
      case "student_detail":
      case "payer_detail":
        return <StudentDetail data={data} />;
      case "student_setup":
        return <StudentSetup data={data} />;
      default:
        return null;
    }
  })();

  // Dynamic titles
  const getTitle = (): { title: string; subtitle: string } => {
    if (panelType === "student_detail" && data?.student?.name) {
      return { title: data.student.name, subtitle: `${data.student.course} · Fee overview` };
    }
    if (panelType === "payer_detail" && data?.payers?.[0]) {
      return { title: data.payers[0].payerName, subtitle: `Payer · ${data.payers[0].relationship}` };
    }
    if (panelType === "student_setup") {
      return { title: "Student setup", subtitle: "New student created" };
    }
    return { title: "Details", subtitle: "" };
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
