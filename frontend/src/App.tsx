import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import "./finance-desk.css";

const glyphs = {
  school: "M3 22h18M6 22V9l6-5 6 5v13M10 22v-5h4v5M12 4V2m0 0h5l-1 2h-4M9 12h.01M15 12h.01",
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2z",
  chat: "M20 11.5a8 8 0 0 1-8 8 8.3 8.3 0 0 1-3.5-.8L4 20l1.3-4.5a8 8 0 1 1 14.7-4zM8.5 11.5h7",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3",
  copy: "M8 8h12v12H8zM16 4H4v12",
  send: "M3 11l18-8-8 18-2-8-8-2zM11 13l5-5",
  person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
  check: "m5 12 4 4L19 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2",
  calendar: "M4 6h16v14H4zM8 4v4m8-4v4M4 10h16",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5m0-8h.01",
};

function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]} /></svg>;
}

const student = { name: "Mira Skylark", course: "Foundation Mathematics", initials: "MS", id: "EDU–0421" };
const currency = "INR";
const today = new Date();
function dueAfter(days: number) {
  const date = new Date(today);
  date.setDate(date.getDate() + days);
  return date;
}
const dateLabel = (date: Date) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
const timeLabel = (date: Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(date);
const money = (paise: number) => new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
const statuses = {
  paid: { label: "Paid — in the bank", icon: "check" },
  checking: { label: "Being checked", icon: "clock" },
  unpaid: { label: "Unpaid", icon: "calendar" },
} as const;
const installments = [
  { id: 1, title: "First installment", paise: 3600000, due: dueAfter(-54), status: "paid" },
  { id: 2, title: "Second installment", paise: 3600000, due: dueAfter(-24), status: "checking" },
  { id: 3, title: "Final installment", paise: 3600000, due: dueAfter(6), status: "unpaid" },
] as const;
const plan = installments.reduce((sum, item) => sum + item.paise, 0);
const bank = installments.filter(item => item.status === "paid").reduce((sum, item) => sum + item.paise, 0);
const next = installments.find(item => item.status === "unpaid")!;
const familyDraft = `Hello, a quick reminder that ${student.name}’s final installment of ${money(next.paise)} for ${student.course} is due on ${dateLabel(next.due)}. Thank you!`;
const internal = `Mira’s first installment is in the bank. The second is still being checked. The final installment of ${money(next.paise)} is due on ${dateLabel(next.due)}.`;

type Message = { id: number; role: "hod" | "agent"; text: string; time: Date; draft?: string };
const opening: Message[] = [
  { id: 1, role: "hod", text: "Can you check Mira Skylark’s fee status and draft a reminder for her family?", time: new Date(today.getTime() - 60_000) },
  { id: 2, role: "agent", text: internal, time: today, draft: familyDraft },
];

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
  return <section className="draft">
    <div className="draft-heading"><span className="section-label"><Icon name="chat" /> For Family</span><button type="button" className="copy-button" onClick={copy}><Icon name={result === "copied" ? "check" : "copy"} size={16} />{result === "copied" ? "Copied" : "Copy draft"}</button></div>
    <p ref={message}>{text}</p>
    <div className="draft-note" role="status">{result === "failed" ? "Copy unavailable. The draft is selected for manual copying." : result === "copied" ? "Family draft copied to clipboard." : "WhatsApp draft · Not sent"}</div>
  </section>;
}

function PaymentDetails() {
  return <>
    <div className="pane-heading">
      <div className="pane-icon details-icon"><Icon name="person" size={21} /></div>
      <div><h2 id="details-title">Payment details</h2><p>Student fee overview</p></div>
    </div>
    <div className="detail-body">
      <section className="student-card" aria-label="Student profile">
        <div className="student-avatar" aria-hidden="true">{student.initials}</div>
        <div><h3>{student.name}</h3><p>{student.course}</p></div>
        <span className="student-id">{student.id}</span>
      </section>
      <section className="detail-section" aria-labelledby="plan-title">
        <div className="section-heading"><h3 id="plan-title">Fee plan</h3><span>3 installments · INR</span></div>
        <dl className="plan-grid">
          {[["Total fees", plan], ["In the bank", bank], ["Not yet in bank", plan - bank]].map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{money(Number(amount))}</dd></div>)}
        </dl>
        <div className="progress-meta"><span>Payment progress</span><strong>{Math.round(bank / plan * 100)}% in the bank</strong></div>
        <progress aria-label="Fees in the bank" max={plan} value={bank} />
      </section>
      <section className="detail-section" aria-labelledby="installments-title">
        <div className="section-heading"><h3 id="installments-title">Installments</h3><span>{installments.length} payments</span></div>
        <ol className="installments">
          {installments.map(item => <li key={item.id}>
            <span className={`installment-icon ${item.status}`} aria-hidden="true"><Icon name={statuses[item.status].icon} size={18} /></span>
            <div className="installment-title"><strong>{item.title}</strong><span>Due {dateLabel(item.due)}</span></div>
            <div className="installment-value"><strong>{money(item.paise)}</strong><span className={`status ${item.status}`}>{statuses[item.status].label}</span></div>
          </li>)}
        </ol>
      </section>
      <div className="detail-note"><Icon name="info" size={17} /><p>Only payments confirmed in the bank count toward payment progress.</p></div>
    </div>
  </>;
}

export default function App() {
  const [messages, setMessages] = useState(opening);
  const [question, setQuestion] = useState("");
  const [mobilePane, setMobilePane] = useState<"chat" | "details">("chat");
  const lastMessage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (messages.length > opening.length && mobilePane === "chat") lastMessage.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, mobilePane]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text) return;
    const aboutDemo = /\b(mira|skylark)\b/i.test(text);
    const wantsDraft = /\b(reminder|draft|family|message)\b/i.test(text);
    const time = new Date();
    setMessages(previous => [
      ...previous,
      { id: previous.length + 1, role: "hod", text, time },
      { id: previous.length + 2, role: "agent", time, text: aboutDemo ? internal : "This demo only has Mira Skylark’s fee record. Try asking about Mira’s payment status or requesting a reminder for her family.", draft: aboutDemo && wantsDraft ? familyDraft : undefined },
    ]);
    setQuestion("");
  }

  return <div className="desk">
    <header className="topbar">
      <div className="brand"><span className="brand-mark"><Icon name="school" size={23} /></span><div><span className="brand-name">Educore</span><span className="brand-divider" aria-hidden="true" /><span className="brand-product">Finance Desk</span></div></div>
      <div className="topbar-end"><span className="demo-tag"><span /> Demo workspace</span><span className="hod-avatar" aria-label="Head of Department">HD</span></div>
    </header>
    <main className="workspace">
      <div className="workspace-heading"><div><div className="eyebrow">SCHOOL OPERATIONS</div><h1>Finance workspace</h1><p>Review student payments and prepare family updates in one place.</p></div></div>
      <div className="mobile-switch" role="group" aria-label="Workspace view">
        <button type="button" aria-pressed={mobilePane === "chat"} onClick={() => setMobilePane("chat")}><Icon name="chat" /> Chat</button>
        <button type="button" aria-pressed={mobilePane === "details"} onClick={() => setMobilePane("details")}><Icon name="person" /> Payment details</button>
      </div>
      <div className="split-view" data-mobile-pane={mobilePane}>
        <section className="pane chat-pane" aria-labelledby="chat-title">
          <div className="pane-heading">
            <span className="pane-icon agent-icon"><Icon name="spark" size={21} /></span>
            <div><h2 id="chat-title">Finance agent</h2><p>Internal conversation</p></div>
            <span className="private-label"><Icon name="lock" size={15} /> Private</span>
          </div>
          <div className="thread" role="log" aria-label="Finance conversation">
            <div className="thread-date"><span />Today, {dateLabel(today)}<span /></div>
            {messages.map(item => <article className={`message ${item.role}`} key={item.id} aria-label={`${item.role === "hod" ? "HOD" : "Finance agent"}, ${timeLabel(item.time)}`}>
              {item.role === "agent" && <span className="chat-avatar"><Icon name="spark" size={16} /></span>}
              <div className="bubble">
                {item.role === "agent" && <div className="section-label"><Icon name="lock" size={16} /> For You <small>Internal</small></div>}
                <p>{item.text}</p>
                {item.draft && <Draft text={item.draft} />}
                <time dateTime={item.time.toISOString()}>{timeLabel(item.time)}{item.role === "hod" && <Icon name="check" size={14} />}</time>
              </div>
            </article>)}
            <div ref={lastMessage} />
          </div>
          <div className="composer-area">
            <form className="composer" onSubmit={submit}>
              <input aria-label="Ask the finance agent" placeholder="Ask about Mira’s fees…" value={question} onChange={event => setQuestion(event.target.value)} />
              <button type="submit" aria-label="Send question" disabled={!question.trim()}><Icon name="send" size={19} /></button>
            </form>
            <p><Icon name="info" size={15} /> Demo responses use fictional records. No messages are sent.</p>
          </div>
        </section>
        <section className="pane details-pane" aria-labelledby="details-title"><PaymentDetails /></section>
      </div>
    </main>
  </div>;
}
