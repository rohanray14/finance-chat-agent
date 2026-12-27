import { useState, useEffect, useCallback, useRef } from "react";
import ConversationSidebar from "./components/chat/ConversationSidebar";
import type { Conversation } from "./components/chat/ConversationSidebar";
import ChatPane from "./components/chat/ChatPane";
import DetailPanel from "./components/panels/DetailPanel";
import { API_BASE } from "./config";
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
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [panelType, setPanelType] = useState<string | null>(null);
  const [panelData, setPanelData] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "details">("chat");
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);

  // Store panel state per conversation so it restores when switching
  const panelCache = useRef<Record<number, { type: string; data: string }>>({});

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/conversations`);
      const data = await res.json();
      setConversations(data);
    } catch {
      console.error("Failed to load conversations");
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const handlePanelUpdate = (type: string | null, data: string | null) => {
    if (type && data) {
      setPanelType(type);
      setPanelData(data);
      // Cache for the active conversation
      if (activeConvId && type !== "student_detail_loading") {
        panelCache.current[activeConvId] = { type, data };
      }
    }
  };

  const handleNewConversation = async () => {
    try {
      const res = await fetch(`${API_BASE}/conversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New conversation" }),
      });
      const data = await res.json();
      setActiveConvId(data.id);
      setPanelType(null);
      setPanelData(null);
      loadConversations();
    } catch {
      console.error("Failed to create conversation");
    }
  };

  const handleSelectConversation = (id: number) => {
    // Save current panel state before switching
    if (activeConvId && panelType && panelData && panelType !== "student_detail_loading") {
      panelCache.current[activeConvId] = { type: panelType, data: panelData };
    }
    setActiveConvId(id);
    // Restore cached panel state for the selected conversation
    const cached = panelCache.current[id];
    if (cached) {
      setPanelType(cached.type);
      setPanelData(cached.data);
    } else {
      setPanelType(null);
      setPanelData(null);
    }
  };

  const handleDeleteConversation = async (id: number) => {
    try {
      await fetch(`${API_BASE}/conversations/${id}`, { method: "DELETE" });
      delete panelCache.current[id];
      if (activeConvId === id) {
        setActiveConvId(null);
        setPanelType(null);
        setPanelData(null);
      }
      loadConversations();
    } catch {
      console.error("Failed to delete conversation");
    }
  };

  const handleRenameConversation = async (id: number, title: string) => {
    try {
      await fetch(`${API_BASE}/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      loadConversations();
    } catch {
      console.error("Failed to rename conversation");
    }
  };

  const handleConversationCreated = (id: number) => {
    setActiveConvId(id);
    loadConversations();
  };

  const handleQuickQuery = async (query: string) => {
    try {
      const res = await fetch(`${API_BASE}/conversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "New conversation" }),
      });
      const data = await res.json();
      setActiveConvId(data.id);
      setPanelType(null);
      setPanelData(null);
      setPendingQuery(query);
      loadConversations();
    } catch {
      console.error("Failed to create conversation for quick query");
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
      <main className="app-body">
        <ConversationSidebar
          conversations={conversations}
          activeId={activeConvId}
          onSelect={handleSelectConversation}
          onNew={handleNewConversation}
          onDelete={handleDeleteConversation}
          onQuickQuery={handleQuickQuery}
          onRename={handleRenameConversation}
        />
        <div className="main-content">
          <div className="mobile-switch" role="group" aria-label="Workspace view">
            <button type="button" aria-pressed={mobilePane === "chat"} onClick={() => setMobilePane("chat")}><Icon name="spark" /> Chat</button>
            <button type="button" aria-pressed={mobilePane === "details"} onClick={() => setMobilePane("details")}><Icon name="person" /> Details</button>
          </div>
          <div className="split-view" data-mobile-pane={mobilePane}>
            <section className="pane chat-pane" aria-labelledby="chat-title">
              <ChatPane
                conversationId={activeConvId}
                onPanelUpdate={handlePanelUpdate}
                onConversationCreated={handleConversationCreated}
                pendingQuery={pendingQuery}
                onPendingQueryConsumed={() => setPendingQuery(null)}
              />
            </section>
            <section className="pane details-pane" aria-labelledby="details-title">
              <DetailPanel panelType={panelType} panelData={panelData} onPanelUpdate={handlePanelUpdate} />
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
