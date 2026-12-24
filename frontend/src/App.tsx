import { useState } from "react";
import ChatPane from "./components/chat/ChatPane";
import DetailPanel from "./components/panels/DetailPanel";

function App() {
  const [panelType, setPanelType] = useState<string | null>(null);
  const [panelData, setPanelData] = useState<string | null>(null);

  const handlePanelUpdate = (type: string | null, data: string | null) => {
    if (type && data) {
      setPanelType(type);
      setPanelData(data);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        fontFamily: "system-ui, -apple-system, sans-serif",
        backgroundColor: "#111827",
        color: "#e5e7eb",
      }}
    >
      {/* Chat — left side */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <ChatPane onPanelUpdate={handlePanelUpdate} />
      </div>

      {/* Detail panel — right side */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          borderLeft: "1px solid #374151",
          backgroundColor: "#1f2937",
          padding: "1.5rem",
          overflowY: "auto",
        }}
      >
        <DetailPanel panelType={panelType} panelData={panelData} />
      </div>
    </div>
  );
}

export default App;
