import { useState } from "react";

const glyphs = {
  plus: "M12 5v14m-7-7h14",
  chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  trash: "M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6",
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={glyphs[name]} />
    </svg>
  );
}

export interface Conversation {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
}

const QUICK_QUERIES = [
  "Who's overdue this month?",
  "Show recent payments",
  "Any unmatched payments?",
  "New enrolments this term",
];

interface ConversationSidebarProps {
  conversations: Conversation[];
  activeId: number | null;
  onSelect: (id: number) => void;
  onNew: () => void;
  onDelete: (id: number) => void;
  onQuickQuery?: (query: string) => void;
}

export default function ConversationSidebar({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  onQuickQuery,
}: ConversationSidebarProps) {
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(date);
  };

  // Group conversations by time period
  const groups: { label: string; items: Conversation[] }[] = [];
  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const thisWeek: Conversation[] = [];
  const older: Conversation[] = [];

  const now = new Date();
  for (const conv of conversations) {
    const date = new Date(conv.updated_at);
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) today.push(conv);
    else if (diffDays === 1) yesterday.push(conv);
    else if (diffDays < 7) thisWeek.push(conv);
    else older.push(conv);
  }

  if (today.length) groups.push({ label: "Today", items: today });
  if (yesterday.length) groups.push({ label: "Yesterday", items: yesterday });
  if (thisWeek.length) groups.push({ label: "This week", items: thisWeek });
  if (older.length) groups.push({ label: "Older", items: older });

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <Icon name="spark" size={16} />
          <span>Chats</span>
        </div>
        <button className="sidebar-new-btn" onClick={onNew} aria-label="New conversation">
          <Icon name="plus" size={18} />
        </button>
      </div>
      <div className="sidebar-faq">
        <div className="sidebar-group-label">Quick queries</div>
        {QUICK_QUERIES.map((q) => (
          <button key={q} className="sidebar-faq-item" onClick={() => onQuickQuery?.(q)}>
            <span className="sidebar-faq-arrow">→</span>
            {q}
          </button>
        ))}
      </div>
      <div className="sidebar-list">
        {conversations.length === 0 && (
          <p className="sidebar-empty">No conversations yet</p>
        )}
        {groups.map((group) => (
          <div key={group.label}>
            <div className="sidebar-group-label">{group.label}</div>
            {group.items.map((conv) => (
              <button
                key={conv.id}
                className={`sidebar-item ${conv.id === activeId ? "active" : ""}`}
                onClick={() => onSelect(conv.id)}
                onMouseEnter={() => setHoveredId(conv.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <Icon name="chat" size={15} />
                <span className="sidebar-item-title">{conv.title}</span>
                {hoveredId === conv.id && (
                  <span
                    className="sidebar-item-delete"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(conv.id);
                    }}
                    role="button"
                    aria-label="Delete conversation"
                  >
                    <Icon name="trash" size={14} />
                  </span>
                )}
                {hoveredId !== conv.id && (
                  <span className="sidebar-item-date">{formatDate(conv.updated_at)}</span>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
