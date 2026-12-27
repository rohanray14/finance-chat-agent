import { useState, useRef, useMemo } from "react";
import { API_BASE } from "../../config";

const glyphs = {
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
  chat: "M20 11.5a8 8 0 0 1-8 8 8.3 8.3 0 0 1-3.5-.8L4 20l1.3-4.5a8 8 0 1 1 14.7-4zM8.5 11.5h7",
  copy: "M8 8h12v12H8zM16 4H4v12",
  check: "m5 12 4 4L19 6",
  send: "M3 11l18-8-8 18-2-8-8-2zM11 13l5-5",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
  alert: "M12 9v4m0 4h.01M10.3 3.2 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.6 3.2a2 2 0 0 0-3.4 0z",
  mark: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  search: "M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z",
  chevron: "M6 9l6 6 6-6",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

interface MessageBubbleProps {
  role: "user" | "agent";
  content: string;
  familyDraft: string | null;
  cardType: string | null;
  cardData: string | null;
  timestamp: string;
  onPanelUpdate?: (panelType: string | null, panelData: string | null) => void;
}

const PAGE_SIZE = 10;

// --- Draft component ---
function Draft({ text }: { text: string }) {
  const [result, setResult] = useState<"ready" | "copied" | "failed">("ready");
  const message = useRef<HTMLParagraphElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      if (message.current) {
        const range = document.createRange();
        range.selectNodeContents(message.current);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
      }
      setResult("failed");
    }
  }
  return (
    <section className="draft">
      <div className="draft-heading">
        <span className="section-label"><Icon name="chat" /> For Family</span>
        <button type="button" className="copy-button" onClick={copy}>
          <Icon name={result === "copied" ? "check" : "copy"} size={16} />
          {result === "copied" ? "Copied" : "Copy draft"}
        </button>
      </div>
      <p ref={message} style={{ whiteSpace: "pre-wrap" }}>{text}</p>
      <div className="draft-note" role="status">
        {result === "failed" ? "Copy unavailable. The draft is selected for manual copying." : result === "copied" ? "Family draft copied to clipboard." : "WhatsApp draft · Not sent"}
      </div>
    </section>
  );
}

// --- Inline payment review cards ---

interface ReviewSuggestion {
  studentName: string;
  studentId: number;
  installmentId: number;
  installmentNumber: number;
  score: number;
  reason: string;
}

interface ReviewPayment {
  paymentId: number;
  amount: string;
  payerName: string | null;
  source: string;
  confirmation: string;
  receivedAt: string;
  confidence: "strong" | "possible" | "none";
  suggestion: ReviewSuggestion | null;
  otherCandidates: ReviewSuggestion[];
}

interface GroupedReviewData {
  found: boolean;
  summary: {
    total: number;
    readyToConfirm: number;
    needsIdentification: number;
    noMatch: number;
    autoMatched?: number;
  };
  readyToConfirm: ReviewPayment[];
  needsIdentification: ReviewPayment[];
  noMatch: ReviewPayment[];
}

interface StudentSearchResult {
  id: number;
  name: string;
  course: string;
  installment_id: number;
  installment_number: number;
  amount_paise: number;
  currency: string;
  due_date: string;
}

function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    neft: "NEFT", stripe: "Stripe", razorpay: "Razorpay",
    payglocal: "PayGlocal", cash: "Cash", screenshot: "Screenshot",
  };
  return labels[source] || source;
}

async function fetchStudentProfile(studentId: number, onPanelUpdate: (type: string | null, data: string | null) => void) {
  onPanelUpdate("student_detail_loading", JSON.stringify({ loading: true }));
  try {
    const res = await fetch(`${API_BASE}/students/${studentId}/status`);
    const data = await res.json();
    if (data.found) {
      onPanelUpdate("student_detail", JSON.stringify(data));
    }
  } catch {
    console.error("Failed to load student profile");
  }
}

// --- Student search picker for manual matching ---
function StudentPicker({ paymentId, onMatch, onCancel }: {
  paymentId: number;
  onMatch: (paymentId: number, installmentId: number) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StudentSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doSearch = (q: string) => {
    if (q.length < 2) { setResults([]); return; }
    setSearching(true);
    fetch(`${API_BASE}/students/search?q=${encodeURIComponent(q)}`)
      .then(r => r.json())
      .then(data => { setResults(data); setSearching(false); })
      .catch(() => setSearching(false));
  };

  const handleInput = (val: string) => {
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(val), 300);
  };

  // Group results by student
  const grouped = useMemo(() => {
    const map = new Map<number, { name: string; course: string; installments: StudentSearchResult[] }>();
    for (const r of results) {
      if (!map.has(r.id)) map.set(r.id, { name: r.name, course: r.course, installments: [] });
      map.get(r.id)!.installments.push(r);
    }
    return Array.from(map.values());
  }, [results]);

  return (
    <div className="student-picker">
      <div className="student-picker-header">
        <input
          autoFocus
          placeholder="Search student name..."
          value={query}
          onChange={(e) => handleInput(e.target.value)}
        />
        <button className="student-picker-cancel" onClick={onCancel}>Cancel</button>
      </div>
      {searching && <div className="student-picker-loading">Searching...</div>}
      {!searching && query.length >= 2 && grouped.length === 0 && (
        <div className="student-picker-empty">No students found</div>
      )}
      {grouped.map((student) => (
        <div key={student.name} className="student-picker-student">
          <div className="student-picker-name">{student.name} <span>{student.course}</span></div>
          {student.installments.map((inst) => (
            <button
              key={inst.installment_id}
              className="student-picker-installment"
              onClick={() => onMatch(paymentId, inst.installment_id)}
            >
              Payment {inst.installment_number} · ₹{(inst.amount_paise / 100).toLocaleString("en-US")} · due {inst.due_date}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

// --- Grouped payment review ---
function InlinePaymentCards({ data, onStudentClick }: {
  data: GroupedReviewData;
  onStudentClick?: (studentId: number) => void;
}) {
  const [actionStatus, setActionStatus] = useState<Record<number, string>>({});
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    readyToConfirm: true,
    needsIdentification: false,
    noMatch: false,
  });

  const handleConfirm = async (paymentId: number, installmentId: number) => {
    setActionStatus(prev => ({ ...prev, [paymentId]: "confirming" }));
    setPickerFor(null);
    try {
      const res = await fetch(`${API_BASE}/payments/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId, installment_id: installmentId }),
      });
      const result = await res.json();
      setActionStatus(prev => ({ ...prev, [paymentId]: result.success ? "confirmed" : `error:${result.message || "Failed"}` }));
    } catch {
      setActionStatus(prev => ({ ...prev, [paymentId]: "error:Network error" }));
    }
  };

  const handleEscalate = async (paymentId: number) => {
    setActionStatus(prev => ({ ...prev, [paymentId]: "escalating" }));
    try {
      const res = await fetch(`${API_BASE}/payments/escalate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: paymentId }),
      });
      const result = await res.json();
      setActionStatus(prev => ({ ...prev, [paymentId]: result.success ? "escalated" : `error:${result.message || "Failed"}` }));
    } catch {
      setActionStatus(prev => ({ ...prev, [paymentId]: "error:Network error" }));
    }
  };

  const toggleSection = (key: string) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const sections: { key: string; label: string; badge: string; payments: ReviewPayment[] }[] = [
    { key: "readyToConfirm", label: "Ready to confirm", badge: "strong", payments: data.readyToConfirm },
    { key: "needsIdentification", label: "Needs identification", badge: "possible", payments: data.needsIdentification },
    { key: "noMatch", label: "No match found", badge: "none", payments: data.noMatch },
  ];

  return (
    <div className="inline-cards review-grouped">
      {sections.map((section) => {
        if (section.payments.length === 0) return null;
        const isOpen = expandedSections[section.key];
        return (
          <div key={section.key} className={`review-section ${isOpen ? "expanded" : ""}`}>
            <button
              className={`review-section-header ${section.badge}`}
              onClick={() => toggleSection(section.key)}
            >
              <span className={`review-badge ${section.badge}`}>{section.payments.length}</span>
              <span className="review-section-label">{section.label}</span>
              <Icon name="chevron" size={14} />
            </button>
            {isOpen && (
              <div className="review-section-body">
                {section.payments.map((p) => {
                  const status = actionStatus[p.paymentId];
                  const isDone = status === "confirmed" || status === "escalated";
                  const isError = status?.startsWith("error:");

                  return (
                    <div key={p.paymentId} className={`review-row ${isDone ? "done" : ""}`}>
                      {/* Single compact row: amount · payer → student · actions */}
                      <div className="review-row-main">
                        <strong className="review-row-amount">{p.amount}</strong>
                        <span className="review-row-payer">{p.payerName || "unknown"}</span>
                        {p.suggestion && !isDone && (
                          <>
                            <span className="review-row-arrow">→</span>
                            <span
                              className={onStudentClick ? "review-row-student clickable-name" : "review-row-student"}
                              onClick={(e) => { e.stopPropagation(); onStudentClick?.(p.suggestion!.studentId); }}
                            >
                              {p.suggestion.studentName}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="review-row-actions">
                        {isError ? (
                          <span className="review-row-error">{status!.slice(6)}</span>
                        ) : isDone ? (
                          <span className={`review-row-done ${status}`}>
                            <Icon name="check" size={12} />
                            {status === "confirmed" ? "Matched" : "Escalated"}
                          </span>
                        ) : (
                          <>
                            {p.suggestion && (
                              <button className="review-btn confirm" onClick={() => handleConfirm(p.paymentId, p.suggestion!.installmentId)} disabled={status === "confirming"}>
                                <Icon name="check" size={12} /> {status === "confirming" ? "..." : "Confirm"}
                              </button>
                            )}
                            <button className="review-btn pick" onClick={() => setPickerFor(pickerFor === p.paymentId ? null : p.paymentId)}>
                              <Icon name="search" size={12} />
                            </button>
                            <button className="review-btn escalate" onClick={() => handleEscalate(p.paymentId)} disabled={status === "escalating"}>
                              <Icon name="send" size={12} />
                            </button>
                          </>
                        )}
                      </div>
                      {pickerFor === p.paymentId && (
                        <StudentPicker
                          paymentId={p.paymentId}
                          onMatch={handleConfirm}
                          onCancel={() => setPickerFor(null)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// --- Inline overdue cards ---

interface OverdueFamily {
  studentId: number;
  studentName: string;
  course: string;
  installmentId: number;
  amountOwed: string;
  dueDate: string;
  daysOverdue: number;
  parentName: string | null;
  reminderCount: number;
  lastReminderDate: string | null;
  suggestedTone: string;
  latestNote: string | null;
}

function InlineOverdueCards({ families, onStudentClick }: {
  families: OverdueFamily[];
  onStudentClick?: (studentId: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    if (!search.trim()) return families;
    const q = search.toLowerCase();
    return families.filter(f =>
      f.studentName.toLowerCase().includes(q) ||
      f.course.toLowerCase().includes(q) ||
      f.parentName?.toLowerCase().includes(q)
    );
  }, [families, search]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleCount;

  return (
    <div className="inline-cards compact-list">
      {families.length > PAGE_SIZE && (
        <div className="inline-card-search">
          <Icon name="search" size={14} />
          <input
            placeholder="Filter by name..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setVisibleCount(PAGE_SIZE); }}
          />
        </div>
      )}
      {visible.map((f) => (
        <div
          key={f.installmentId}
          className={`compact-row ${onStudentClick ? "clickable-card" : ""}`}
          onClick={() => onStudentClick?.(f.studentId)}
        >
          <strong>{f.studentName}</strong>
          <span className="compact-row-detail">{f.amountOwed} · {f.daysOverdue}d overdue</span>
        </div>
      ))}
      {remaining > 0 && (
        <button className="inline-show-more" onClick={() => setVisibleCount(v => v + PAGE_SIZE)}>
          Show {Math.min(remaining, PAGE_SIZE)} more ({remaining} remaining)
        </button>
      )}
    </div>
  );
}

// --- Inline student list cards ---

interface StudentListItem {
  id: number;
  name: string;
  course: string;
  status: string;
  enrolledAt: string;
  totalFee: string | null;
  totalPaid: string;
  totalOwed: string;
}

function InlineStudentCards({ students, onStudentClick }: {
  students: StudentListItem[];
  onStudentClick?: (studentId: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    if (!search.trim()) return students;
    const q = search.toLowerCase();
    return students.filter(s =>
      s.name.toLowerCase().includes(q) ||
      s.course.toLowerCase().includes(q)
    );
  }, [students, search]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visibleCount;

  return (
    <div className="inline-cards">
      {students.length > PAGE_SIZE && (
        <div className="inline-card-search">
          <Icon name="search" size={14} />
          <input
            placeholder="Filter by name or course..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setVisibleCount(PAGE_SIZE); }}
          />
        </div>
      )}
      {visible.map((s) => (
        <div
          key={s.id}
          className={`inline-card ${onStudentClick ? "clickable-card" : ""}`}
          onClick={() => onStudentClick?.(s.id)}
        >
          <div className="inline-card-header">
            <div>
              <strong>{s.name}</strong>
              <span className="inline-card-meta">{s.course}</span>
            </div>
            <div className="inline-card-amount">
              {s.totalFee && <strong>{s.totalFee}</strong>}
              <span className={`status ${s.totalOwed === "₹0" || s.totalOwed === "AED0" ? "paid" : "unpaid"}`}>
                {s.totalOwed === "₹0" || s.totalOwed === "AED0" ? "Paid up" : `${s.totalOwed} owed`}
              </span>
            </div>
          </div>
          <div className="inline-card-meta" style={{ marginTop: 4 }}>
            Enrolled {s.enrolledAt}
            {s.totalPaid !== "₹0" && s.totalPaid !== "AED0" && ` · ${s.totalPaid} paid`}
          </div>
        </div>
      ))}
      {remaining > 0 && (
        <button className="inline-show-more" onClick={() => setVisibleCount(v => v + PAGE_SIZE)}>
          <Icon name="chevron" size={14} />
          Show {Math.min(remaining, PAGE_SIZE)} more ({remaining} remaining)
        </button>
      )}
    </div>
  );
}

// --- Simple markdown to HTML ---
function renderMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>");
}

// --- Main bubble component ---

export default function MessageBubble({ role, content, familyDraft, cardType, cardData, timestamp, onPanelUpdate }: MessageBubbleProps) {
  const isAgent = role === "agent";
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp));

  const handleStudentClick = onPanelUpdate
    ? (studentId: number) => fetchStudentProfile(studentId, onPanelUpdate)
    : undefined;

  let inlineCards: React.ReactNode = null;
  if (isAgent && cardType && cardData) {
    try {
      const data = JSON.parse(cardData);
      if (cardType === "payment_review" && data.found) {
        // Handle both new grouped format and old flat format
        let groupedData: GroupedReviewData;
        if (data.readyToConfirm) {
          groupedData = data as GroupedReviewData;
        } else if (data.payments) {
          // Old flat format — group by score
          const all: ReviewPayment[] = (data.payments as Array<Record<string, unknown>>).map((p) => ({
            paymentId: (p.paymentId ?? p.id) as number,
            amount: (p.amount ?? "") as string,
            payerName: (p.payerName ?? null) as string | null,
            source: (p.source ?? "") as string,
            confirmation: (p.confirmation ?? "") as string,
            receivedAt: (p.receivedAt ?? "") as string,
            otherCandidates: (p.otherCandidates ?? []) as ReviewSuggestion[],
            suggestion: (p.suggestion ?? null) as ReviewSuggestion | null,
            confidence: ((p.suggestion as ReviewSuggestion | null)?.score ?? 0) >= 0.7 ? "strong" as const
              : ((p.suggestion as ReviewSuggestion | null)?.score ?? 0) > 0 ? "possible" as const
              : "none" as const,
          }));
          groupedData = {
            found: true,
            summary: { total: all.length, readyToConfirm: 0, needsIdentification: 0, noMatch: 0 },
            readyToConfirm: all.filter(p => p.confidence === "strong"),
            needsIdentification: all.filter(p => p.confidence === "possible"),
            noMatch: all.filter(p => p.confidence === "none"),
          };
        } else {
          groupedData = { found: true, summary: { total: 0, readyToConfirm: 0, needsIdentification: 0, noMatch: 0 }, readyToConfirm: [], needsIdentification: [], noMatch: [] };
        }
        inlineCards = <InlinePaymentCards data={groupedData} onStudentClick={handleStudentClick} />;
      } else if (cardType === "overdue_list" && data.found && data.families?.length > 0) {
        inlineCards = <InlineOverdueCards families={data.families} onStudentClick={handleStudentClick} />;
      } else if (cardType === "student_list" && data.found && data.students?.length > 0) {
        inlineCards = <InlineStudentCards students={data.students} onStudentClick={handleStudentClick} />;
      }
    } catch {}
  }

  return (
    <article className={`message ${isAgent ? "agent" : "hod"}`}>
      {isAgent && <span className="chat-avatar"><Icon name="spark" size={16} /></span>}
      <div className="bubble">
        {isAgent && (
          <div className="section-label">
            <Icon name="lock" size={16} /> For You <small>Internal</small>
          </div>
        )}
        <p style={{ whiteSpace: "pre-wrap" }} dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }} />
        {inlineCards}
        {familyDraft && <Draft text={familyDraft} />}
        <time dateTime={new Date(timestamp).toISOString()}>
          {time}
          {!isAgent && <Icon name="check" size={14} />}
        </time>
      </div>
    </article>
  );
}
