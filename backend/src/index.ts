import "dotenv/config";
import express from "express";
import cors from "cors";
import db from "./db/connection";
import chatRouter from "./routes/chat";
import conversationsRouter from "./routes/conversations";
import parentPortalRouter from "./routes/parent-portal";

const app = express();
const PORT = 3001;

// Allow the frontend (port 5173) to call the backend (port 3001)
app.use(cors());

// Parse JSON request bodies
app.use(express.json());

// Health check — the simplest possible endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Temporary: verify the database is working
app.get("/api/students", (_req, res) => {
  const students = db.prepare("SELECT * FROM students").all();
  res.json(students);
});

// Chat routes
app.use("/api/chat", chatRouter);

// Conversation routes
app.use("/api/conversations", conversationsRouter);

// Parent portal routes
app.use("/api/parent", parentPortalRouter);

// Mark reminder sent (called from the detail panel button)
app.post("/api/overdue/mark-sent", (req, res) => {
  const { student_id, installment_id } = req.body;
  if (!student_id || !installment_id) {
    res.status(400).json({ error: "student_id and installment_id required" });
    return;
  }
  const { markReminderSent } = require("./tools/handlers");
  const result = markReminderSent({ student_id, installment_id });
  res.json(result);
});

// Confirm a payment match (called from the review panel)
app.post("/api/payments/confirm", (req, res) => {
  const { payment_id, installment_id } = req.body;
  if (!payment_id || !installment_id) {
    res.status(400).json({ error: "payment_id and installment_id required" });
    return;
  }
  const { confirmMatch } = require("./tools/handlers");
  const result = confirmMatch({ payment_id, installment_id });
  res.json(result);
});

// Escalate a payment to finance (called from the review panel)
app.post("/api/payments/escalate", (req, res) => {
  const { payment_id, note } = req.body;
  if (!payment_id) {
    res.status(400).json({ error: "payment_id required" });
    return;
  }
  const { escalateToFinance } = require("./tools/handlers");
  const result = escalateToFinance({ payment_id, note: note || "Escalated from review panel" });
  res.json(result);
});

// Get a student's payment status (called when clicking a card)
app.get("/api/students/:id/status", (req, res) => {
  const { getPaymentStatus } = require("./tools/handlers");
  const result = getPaymentStatus({ student_id: parseInt(req.params.id) });
  res.json(result);
});

// Get the review queue (called to refresh the panel after actions)
app.get("/api/payments/review", (_req, res) => {
  const { getReviewQueue } = require("./tools/handlers");
  const result = getReviewQueue();
  res.json(result);
});

// Search students by name (for manual match picker)
app.get("/api/students/search", (req, res) => {
  const q = (req.query.q as string) || "";
  if (q.length < 2) {
    res.json([]);
    return;
  }
  const rows = db
    .prepare(
      `SELECT s.id, s.name, s.course,
              i.id as installment_id, i.number as installment_number,
              i.amount_paise, fp.currency, i.due_date
       FROM students s
       JOIN fee_plans fp ON fp.student_id = s.id
       JOIN installments i ON i.fee_plan_id = fp.id
       WHERE s.name LIKE ? COLLATE NOCASE AND i.status = 'unpaid'
       ORDER BY s.name, i.number`
    )
    .all(`%${q}%`);
  res.json(rows);
});

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
