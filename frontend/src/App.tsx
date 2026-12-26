import { useState } from "react";
import ChatPane from "./components/chat/ChatPane";
import DetailPanel from "./components/panels/DetailPanel";
import "./finance-desk.css";

const glyphs = {
  school: "M3 22h18M6 22V9l6-5 6 5v13M10 22v-5h4v5M12 4V2m0 0h5l-1 2h-4M9 12h.01M15 12h.01",
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

export default function App() {
  const [panelType, setPanelType] = useState<string | null>(null);
  const [panelData, setPanelData] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "details">("chat");

  const handlePanelUpdate = (type: string | null, data: string | null) => {
    if (type && data) {
      setPanelType(type);
      setPanelData(data);
    }
  };

  return (
    <div className="desk">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark"><Icon name="school" size={23} /></span>
          <div>
            <span className="brand-name">Educore</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-product">Finance Desk</span>
          </div>
        </div>
        <div className="topbar-end">
          <span className="hod-avatar" aria-label="Head of Department">HD</span>
        </div>
      </header>
      <main className="workspace">
        <div className="workspace-heading">
          <div>
            <div className="eyebrow">SCHOOL OPERATIONS</div>
            <h1>Finance workspace</h1>
            <p>Review student payments and prepare family updates in one place.</p>
          </div>
        </div>
        <div className="mobile-switch" role="group" aria-label="Workspace view">
          <button type="button" aria-pressed={mobilePane === "chat"} onClick={() => setMobilePane("chat")}><Icon name="spark" /> Chat</button>
          <button type="button" aria-pressed={mobilePane === "details"} onClick={() => setMobilePane("details")}><Icon name="person" /> Details</button>
        </div>
        <div className="split-view" data-mobile-pane={mobilePane}>
          <section className="pane chat-pane" aria-labelledby="chat-title">
            <ChatPane onPanelUpdate={handlePanelUpdate} />
          </section>
          <section className="pane details-pane" aria-labelledby="details-title">
            <DetailPanel panelType={panelType} panelData={panelData} onPanelUpdate={handlePanelUpdate} />
          </section>
        </div>
      </main>
    </div>
  );
}
