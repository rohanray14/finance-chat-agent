import { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { API_BASE } from "../../config";
import UploadPayment from "./UploadPayment";
import PaymentTimeline from "./PaymentTimeline";
import "../../parent-portal.css";

/* ── Types (match backend response shape) ── */
interface Installment {
  id: number;
  number: number;
  amount: string;        // pre-formatted, e.g. "₹236,000"
  amountPaise: number;
  dueDate: string;       // formatted dd/mm/yyyy
  dueDateIso: string;    // YYYY-MM-DD
  status: string;        // "Paid", "Payment being verified", "Overdue", "Upcoming"
}

interface FeePlan {
  totalFee: string;      // pre-formatted
  totalFeePaise: number;
  currency: string;
  gstRate: string;       // e.g. "18%"
}

interface PaymentRecord {
  id: number;
  amount: string;
  source: string;
  confirmation: string;  // "Confirmed" or "Being verified"
  referenceId: string | null;
  receivedAt: string;
}

interface Student {
  studentId: number;
  studentName: string;
  course: string;
  feePlan: FeePlan | null;
  installments: Installment[];
  payments: PaymentRecord[];
  summary: {
    totalFee: string;
    totalPaid: string;
    totalOwed: string;
  };
}

interface DashboardData {
  parentName: string;
  students: Student[];
}

/* ── Helpers ── */
function getInitials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function statusClass(status: string): string {
  if (status === "Paid") return "paid";
  if (status === "Payment being verified") return "checking";
  if (status === "Overdue") return "overdue";
  return "upcoming";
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
      const json = await res.json() as DashboardData;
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
          <h1>Welcome, {data.parentName}</h1>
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
                key={student.studentId}
                student={student}
                onUpload={(installmentId, label) =>
                  setUploadTarget({ studentId: student.studentId, installmentId, installmentLabel: label })
                }
              />
            ))}
          </>
        )}

        {tab === "payments" && (
          <PaymentTimeline token={token!} />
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
  const fp = student.feePlan;

  return (
    <div className="pp-card">
      <div className="pp-card-header">
        <div className="pp-student-avatar">{getInitials(student.studentName)}</div>
        <div>
          <h2>{student.studentName}</h2>
          <p>{student.course}</p>
        </div>
      </div>

      {fp ? (
        <>
          <div className="pp-fee-summary">
            <div className="pp-fee-box">
              <label>Total Fee</label>
              <span>{fp.totalFee}</span>
            </div>
            <div className="pp-fee-box">
              <label>GST</label>
              <span>{fp.gstRate}</span>
            </div>
            <div className="pp-fee-box">
              <label>Currency</label>
              <span>{fp.currency}</span>
            </div>
          </div>

          <div className="pp-section-title">Installments</div>
          {student.installments.map((inst) => {
            const cls = statusClass(inst.status);
            const label = `Payment ${inst.number}`;
            return (
              <div className="pp-installment" key={inst.id}>
                <div className="pp-inst-info">
                  <p className="pp-inst-label">{label}</p>
                  <p className="pp-inst-due">Due: {inst.dueDate}</p>
                </div>
                <div className="pp-inst-amount">{inst.amount}</div>
                <div className="pp-inst-actions">
                  <span className={`pp-badge pp-badge--${cls}`}>{inst.status}</span>
                  {(cls === "overdue" || cls === "upcoming") && (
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
              <span style={{ color: "var(--green)" }}>{student.summary.totalPaid}</span>
            </div>
            <div className="pp-fee-box">
              <label>Total Owed</label>
              <span style={{ color: student.summary.totalOwed !== "₹0" ? "var(--red)" : "var(--green)" }}>{student.summary.totalOwed}</span>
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
