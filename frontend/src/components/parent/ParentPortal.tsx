import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { API_BASE } from "../../config";
import UploadPayment from "./UploadPayment";
import PaymentTimeline from "./PaymentTimeline";
import "../../parent-portal.css";

/* ── Types ── */
interface Installment {
  id: number;
  installment_number: number;
  amount_paise: number;
  currency: string;
  due_date: string;
  status: "paid" | "screenshot_only" | "seen_by_gateway" | "unpaid";
}

interface FeePlan {
  id: number;
  total_fee_paise: number;
  gst_paise: number;
  currency: string;
  installments: Installment[];
}

interface Student {
  id: number;
  name: string;
  course: string;
  enrollment_status: string;
  fee_plan: FeePlan | null;
}

interface Payment {
  id: number;
  amount_paise: number;
  currency: string;
  method: string;
  confirmation_level: string;
  created_at: string;
  student_name?: string;
}

interface DashboardData {
  parent_name: string;
  students: Student[];
  payments: Payment[];
}

/* ── Helpers ── */
function formatPaise(paise: number, currency: string): string {
  const amount = paise / 100;
  const symbol = currency === "INR" ? "\u20B9" : currency === "USD" ? "$" : currency + " ";
  return symbol + amount.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getInitials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function installmentStatus(inst: Installment): "paid" | "checking" | "overdue" | "upcoming" {
  if (inst.status === "paid") return "paid";
  if (inst.status === "screenshot_only" || inst.status === "seen_by_gateway") return "checking";
  const due = new Date(inst.due_date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today ? "overdue" : "upcoming";
}

function badgeLabel(status: ReturnType<typeof installmentStatus>): string {
  switch (status) {
    case "paid": return "Paid";
    case "checking": return "Being checked";
    case "overdue": return "Overdue";
    case "upcoming": return "Unpaid";
  }
}

const schoolIcon = "M3 22h18M6 22V9l6-5 6 5v13M10 22v-5h4v5M12 4V2m0 0h5l-1 2h-4M9 12h.01M15 12h.01";

/* ── Component ── */
export default function ParentPortal() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"dashboard" | "payments">("dashboard");
  const [uploadTarget, setUploadTarget] = useState<{ studentId: number; installmentId: number; installmentLabel: string } | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_BASE}/parent/dashboard?token=${token}`);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setError("This link has expired or is invalid. Please request a new one.");
        } else {
          setError("Something went wrong. Please try again later.");
        }
        return;
      }
      const json = await res.json();
      setData(json);
    } catch {
      setError("Could not connect to the server. Please check your internet connection.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return (
      <div className="pp">
        <Topbar />
        <div className="pp-loading">
          <div className="pp-spinner" />
          <span>Loading your dashboard...</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="pp">
        <Topbar />
        <div className="pp-error">
          <h2>Oops</h2>
          <p>{error || "Something went wrong."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pp">
      <Topbar />
      <div className="pp-container">
        <div className="pp-welcome">
          <h1>Welcome, {data.parent_name}</h1>
          <p>Here is a summary of your children's fee status.</p>
        </div>

        <div className="pp-tabs">
          <button
            className={`pp-tab ${tab === "dashboard" ? "pp-tab--active" : ""}`}
            onClick={() => setTab("dashboard")}
          >
            Dashboard
          </button>
          <button
            className={`pp-tab ${tab === "payments" ? "pp-tab--active" : ""}`}
            onClick={() => setTab("payments")}
          >
            Payment History
          </button>
        </div>

        {tab === "dashboard" && (
          <>
            {data.students.map((student) => (
              <StudentCard
                key={student.id}
                student={student}
                onUpload={(installmentId, label) =>
                  setUploadTarget({ studentId: student.id, installmentId, installmentLabel: label })
                }
              />
            ))}
          </>
        )}

        {tab === "payments" && (
          <PaymentTimeline payments={data.payments} />
        )}
      </div>

      {uploadTarget && (
        <UploadPayment
          token={token!}
          studentId={uploadTarget.studentId}
          installmentId={uploadTarget.installmentId}
          installmentLabel={uploadTarget.installmentLabel}
          onClose={() => setUploadTarget(null)}
          onSuccess={() => {
            setUploadTarget(null);
            fetchDashboard();
          }}
        />
      )}
    </div>
  );
}

/* ── Topbar ── */
function Topbar() {
  return (
    <header className="pp-topbar">
      <div className="pp-brand">
        <span className="pp-brand-mark">
          <svg aria-hidden="true" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={schoolIcon} /></svg>
        </span>
        <span className="pp-brand-name">Educore</span>
        <span className="pp-brand-divider" aria-hidden="true" />
        <span className="pp-brand-label">Parent Portal</span>
      </div>
    </header>
  );
}

/* ── Student Card ── */
function StudentCard({ student, onUpload }: { student: Student; onUpload: (installmentId: number, label: string) => void }) {
  const fp = student.fee_plan;

  const totalPaid = fp
    ? fp.installments
        .filter((i) => i.status === "paid")
        .reduce((sum, i) => sum + i.amount_paise, 0)
    : 0;

  const totalOwed = fp ? fp.total_fee_paise + fp.gst_paise - totalPaid : 0;
  const currency = fp?.currency || "INR";

  return (
    <div className="pp-card">
      <div className="pp-card-header">
        <div className="pp-student-avatar">{getInitials(student.name)}</div>
        <div>
          <h2>{student.name}</h2>
          <p>{student.course} &middot; {student.enrollment_status}</p>
        </div>
      </div>

      {fp ? (
        <>
          <div className="pp-fee-summary">
            <div className="pp-fee-box">
              <label>Total Fee</label>
              <span>{formatPaise(fp.total_fee_paise, currency)}</span>
            </div>
            <div className="pp-fee-box">
              <label>GST</label>
              <span>{formatPaise(fp.gst_paise, currency)}</span>
            </div>
            <div className="pp-fee-box">
              <label>Grand Total</label>
              <span>{formatPaise(fp.total_fee_paise + fp.gst_paise, currency)}</span>
            </div>
          </div>

          <div className="pp-section-title">Installments</div>
          {fp.installments.map((inst) => {
            const status = installmentStatus(inst);
            const label = `Installment ${inst.installment_number}`;
            return (
              <div className="pp-installment" key={inst.id}>
                <div className="pp-inst-info">
                  <p className="pp-inst-label">{label}</p>
                  <p className="pp-inst-due">Due: {formatDate(inst.due_date)}</p>
                </div>
                <div className="pp-inst-amount">{formatPaise(inst.amount_paise, currency)}</div>
                <div className="pp-inst-actions">
                  <span className={`pp-badge pp-badge--${status}`}>{badgeLabel(status)}</span>
                  {(status === "overdue" || status === "upcoming") && (
                    <button
                      className="pp-upload-btn"
                      style={{ marginLeft: 8 }}
                      onClick={() => onUpload(inst.id, label)}
                    >
                      Upload proof
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="pp-payment-summary pp-fee-summary">
            <div className="pp-fee-box">
              <label>Total Paid</label>
              <span style={{ color: "var(--green)" }}>{formatPaise(totalPaid, currency)}</span>
            </div>
            <div className="pp-fee-box">
              <label>Total Owed</label>
              <span style={{ color: totalOwed > 0 ? "var(--red)" : "var(--green)" }}>{formatPaise(totalOwed, currency)}</span>
            </div>
          </div>
        </>
      ) : (
        <div className="pp-empty">
          <p>No fee plan has been set up yet.</p>
        </div>
      )}
    </div>
  );
}
