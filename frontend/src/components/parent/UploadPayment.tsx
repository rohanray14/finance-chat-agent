import { useState, useRef } from "react";
import { API_BASE } from "../../config";

interface UploadPaymentProps {
  token: string;
  studentId: number;
  installmentId: number;
  installmentLabel: string;
  onClose: () => void;
  onSuccess: () => void;
}

interface UploadResult {
  amount_extracted?: string;
  verification_status?: string;
  message?: string;
}

export default function UploadPayment({ token, studentId, installmentId, installmentLabel, onClose, onSuccess }: UploadPaymentProps) {
  const [method, setMethod] = useState("upi");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFileSelect = (f: File) => {
    setFile(f);
    setError(null);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(f);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith("image/")) {
      handleFileSelect(f);
    }
  };

  const handleSubmit = async () => {
    if (!file) {
      setError("Please select a screenshot to upload.");
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("screenshot", file);
      formData.append("student_id", String(studentId));
      formData.append("installment_id", String(installmentId));
      formData.append("method", method);
      if (reference.trim()) {
        formData.append("reference_number", reference.trim());
      }

      const res = await fetch(`${API_BASE}/parent/upload-screenshot?token=${token}`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error || "Upload failed. Please try again.");
        return;
      }

      const json = await res.json();
      setResult(json);
    } catch {
      setError("Could not connect to the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const removeFile = () => {
    setFile(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="pp-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pp-modal">
        <button className="pp-close-btn" onClick={onClose} aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>

        {result ? (
          <div className="pp-success">
            <div className="pp-success-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
            </div>
            <h4>Screenshot uploaded</h4>
            <p>{result.message || "Your payment proof has been submitted for verification."}</p>
            {result.amount_extracted && (
              <p style={{ marginTop: 8, fontWeight: 600, color: "var(--ink)" }}>
                Amount detected: {result.amount_extracted}
              </p>
            )}
            {result.verification_status && (
              <p style={{ marginTop: 4 }}>
                Status: <span className="pp-badge pp-badge--checking">{result.verification_status}</span>
              </p>
            )}
            <button className="pp-submit-btn" style={{ marginTop: 20 }} onClick={onSuccess}>
              Done
            </button>
          </div>
        ) : (
          <>
            <h3>Upload payment proof</h3>
            <p className="pp-modal-sub">{installmentLabel}</p>

            {/* Payment method */}
            <div className="pp-field">
              <label>Payment method</label>
              <div className="pp-radio-group">
                {["upi", "bank_transfer", "credit_card"].map((m) => (
                  <label className="pp-radio-option" key={m}>
                    <input type="radio" name="method" value={m} checked={method === m} onChange={() => setMethod(m)} />
                    <span>{m === "upi" ? "UPI" : m === "bank_transfer" ? "Bank Transfer" : "Credit Card"}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Reference number */}
            <div className="pp-field">
              <label>Reference number (optional)</label>
              <input
                type="text"
                className="pp-text-input"
                placeholder="e.g. UTR number, transaction ID"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>

            {/* Screenshot upload */}
            <div className="pp-field">
              <label>Payment screenshot</label>
              <div
                className={`pp-dropzone ${dragActive ? "pp-dropzone--active" : ""}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
              >
                <p><span className="pp-dropzone-cta">Choose a file</span> or drag and drop</p>
                <p style={{ fontSize: 11, marginTop: 4 }}>PNG, JPG up to 10 MB</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelect(f);
                }}
              />
              {preview && file && (
                <div className="pp-preview">
                  <img src={preview} alt="Payment screenshot preview" />
                  <div className="pp-preview-name">
                    <span>{file.name}</span>
                    <button className="pp-preview-remove" onClick={removeFile}>Remove</button>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <p style={{ color: "var(--red)", fontSize: 13, margin: "0 0 12px" }}>{error}</p>
            )}

            <button
              className="pp-submit-btn"
              onClick={handleSubmit}
              disabled={submitting || !file}
            >
              {submitting ? "Uploading..." : "Upload screenshot"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
