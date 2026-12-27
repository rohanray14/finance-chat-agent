import { Router, Request, Response, NextFunction } from "express";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import db from "../db/connection";
import { analyzeScreenshot } from "../services/screenshot-analyzer";

const router = Router();

// --- Helpers (same patterns as tools/handlers.ts) ---

function formatMoney(paise: number, currency: string): string {
  const major = paise / 100;
  const symbol = currency === "INR" ? "\u20B9" : currency;
  return `${symbol}${major.toLocaleString("en-US")}`;
}

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

// Source mapping: parent-facing payment method → DB source
function mapPaymentSource(method: string): string {
  const mapping: Record<string, string> = {
    upi: "neft",
    bank_transfer: "neft",
    credit_card: "stripe",
  };
  return mapping[method] || "neft";
}

// --- Multer setup ---

const uploadsDir = path.join(__dirname, "../../../data/uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${crypto.randomUUID()}`;
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (jpg, png, gif, webp) are allowed"));
    }
  },
});

// --- Token auth middleware ---

interface ParentInfo {
  parentId: number;
  parentName: string;
  students: Array<{
    studentId: number;
    studentName: string;
    course: string;
  }>;
}

interface AuthenticatedRequest extends Request {
  parentInfo?: ParentInfo;
}

function authenticateToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const token =
    (req.query.token as string) ||
    req.headers.authorization?.replace("Bearer ", "");

  if (!token) {
    res.status(401).json({ error: "Token required" });
    return;
  }

  const tokenRow = db
    .prepare(
      `SELECT pt.parent_id, pt.expires_at, p.name as parent_name
       FROM parent_tokens pt
       JOIN parents p ON p.id = pt.parent_id
       WHERE pt.token = ?`
    )
    .get(token) as
    | { parent_id: number; expires_at: string | null; parent_name: string }
    | undefined;

  if (!tokenRow) {
    res.status(401).json({ error: "Invalid token" });
    return;
  }

  // Check expiry
  if (tokenRow.expires_at && new Date(tokenRow.expires_at) < new Date()) {
    res.status(401).json({ error: "Token expired" });
    return;
  }

  // Get this parent's students
  const students = db
    .prepare(
      `SELECT s.id as student_id, s.name as student_name, s.course
       FROM students s
       JOIN parents p ON p.student_id = s.id
       WHERE p.id = ?`
    )
    .all(tokenRow.parent_id) as Array<{
    student_id: number;
    student_name: string;
    course: string;
  }>;

  req.parentInfo = {
    parentId: tokenRow.parent_id,
    parentName: tokenRow.parent_name,
    students: students.map((s) => ({
      studentId: s.student_id,
      studentName: s.student_name,
      course: s.course,
    })),
  };

  next();
}

// --- Routes ---

// Generate a token (admin/internal endpoint, no auth)
router.post("/generate-token", (req: Request, res: Response) => {
  const { parent_id } = req.body;

  if (!parent_id) {
    res.status(400).json({ error: "parent_id is required" });
    return;
  }

  // Verify parent exists
  const parent = db
    .prepare("SELECT id, name FROM parents WHERE id = ?")
    .get(parent_id) as { id: number; name: string } | undefined;

  if (!parent) {
    res.status(404).json({ error: "Parent not found" });
    return;
  }

  const token = crypto.randomUUID();

  db.prepare(
    "INSERT INTO parent_tokens (token, parent_id) VALUES (?, ?)"
  ).run(token, parent_id);

  // Log to audit
  db.prepare(
    "INSERT INTO audit_log (actor, action, details, source) VALUES (?, ?, ?, ?)"
  ).run(
    "system",
    "parent_token_generated",
    JSON.stringify({ parent_id, parent_name: parent.name }),
    "auto"
  );

  res.json({
    token,
    parent_id,
    parent_name: parent.name,
    portal_url: `/parent?token=${token}`,
  });
});

// Dashboard
router.get(
  "/dashboard",
  authenticateToken,
  (req: AuthenticatedRequest, res: Response) => {
    const info = req.parentInfo!;

    const studentsWithDetails = info.students.map((student) => {
      // Fee plan
      const feePlan = db
        .prepare(
          `SELECT id, course, total_paise, currency, gst_rate
           FROM fee_plans WHERE student_id = ?`
        )
        .get(student.studentId) as
        | {
            id: number;
            course: string;
            total_paise: number;
            currency: string;
            gst_rate: number;
          }
        | undefined;

      if (!feePlan) {
        return {
          studentId: student.studentId,
          studentName: student.studentName,
          course: student.course,
          feePlan: null,
          installments: [],
          payments: [],
        };
      }

      // Installments with matched payment info
      const installments = db
        .prepare(
          `SELECT i.id, i.number, i.amount_paise, i.due_date, i.status,
                  p.id as payment_id, p.confirmation as payment_confirmation,
                  p.amount_paise as payment_amount_paise
           FROM installments i
           LEFT JOIN payments p ON p.installment_id = i.id
           WHERE i.fee_plan_id = ?
           ORDER BY i.number`
        )
        .all(feePlan.id) as Array<{
        id: number;
        number: number;
        amount_paise: number;
        due_date: string;
        status: string;
        payment_id: number | null;
        payment_confirmation: string | null;
        payment_amount_paise: number | null;
      }>;

      const currency = feePlan.currency;

      // Calculate totals
      const totalPaid = installments
        .filter(
          (i) =>
            i.status === "paid" && i.payment_confirmation === "in_the_bank"
        )
        .reduce((sum, i) => sum + i.amount_paise, 0);
      const totalOwed = feePlan.total_paise - totalPaid;

      // Payment history for this student
      const payments = db
        .prepare(
          `SELECT p.id, p.amount_paise, p.currency, p.source, p.confirmation,
                  p.reference_id, p.received_at, p.created_at
           FROM payments p
           JOIN installments i ON p.installment_id = i.id
           JOIN fee_plans fp ON i.fee_plan_id = fp.id
           WHERE fp.student_id = ?
           ORDER BY p.received_at DESC`
        )
        .all(student.studentId) as Array<{
        id: number;
        amount_paise: number;
        currency: string;
        source: string;
        confirmation: string;
        reference_id: string | null;
        received_at: string;
        created_at: string;
      }>;

      return {
        studentId: student.studentId,
        studentName: student.studentName,
        course: student.course,
        feePlan: {
          totalFee: formatMoney(feePlan.total_paise, currency),
          totalFeePaise: feePlan.total_paise,
          currency,
          gstRate: `${feePlan.gst_rate}%`,
        },
        installments: installments.map((i) => {
          // Parent-safe status: never reveal internal confirmation levels
          let displayStatus: string;
          if (i.status === "paid" && i.payment_confirmation === "in_the_bank") {
            displayStatus = "Paid";
          } else if (
            i.payment_confirmation === "screenshot_only" ||
            i.payment_confirmation === "seen_by_gateway"
          ) {
            displayStatus = "Payment being verified";
          } else {
            const dueDate = new Date(i.due_date);
            const today = new Date();
            displayStatus = dueDate < today ? "Overdue" : "Upcoming";
          }
          return {
            id: i.id,
            number: i.number,
            amount: formatMoney(i.amount_paise, currency),
            amountPaise: i.amount_paise,
            dueDate: formatDate(i.due_date),
            dueDateIso: i.due_date,
            status: displayStatus,
          };
        }),
        payments: payments.map((p) => ({
          id: p.id,
          amount: formatMoney(p.amount_paise, p.currency),
          source: p.source,
          confirmation:
            p.confirmation === "in_the_bank"
              ? "Confirmed"
              : "Being verified",
          referenceId: p.reference_id,
          receivedAt: formatDate(p.received_at.split("T")[0]),
        })),
        summary: {
          totalFee: formatMoney(feePlan.total_paise, currency),
          totalPaid: formatMoney(totalPaid, currency),
          totalOwed: formatMoney(totalOwed, currency),
        },
      };
    });

    res.json({
      parentName: info.parentName,
      students: studentsWithDetails,
    });
  }
);

// Upload screenshot
router.post(
  "/upload-screenshot",
  authenticateToken,
  upload.single("screenshot"),
  async (req: AuthenticatedRequest, res: Response) => {
    const info = req.parentInfo!;
    const file = req.file;

    if (!file) {
      res.status(400).json({ error: "Screenshot file is required" });
      return;
    }

    const { installment_id, payment_method, reference_number } = req.body;

    if (!installment_id || !payment_method) {
      res
        .status(400)
        .json({ error: "installment_id and payment_method are required" });
      return;
    }

    // Verify the installment belongs to one of this parent's students
    const installment = db
      .prepare(
        `SELECT i.id, i.amount_paise, i.status, fp.currency, fp.student_id
         FROM installments i
         JOIN fee_plans fp ON fp.id = i.fee_plan_id
         WHERE i.id = ?`
      )
      .get(parseInt(installment_id)) as
      | {
          id: number;
          amount_paise: number;
          status: string;
          currency: string;
          student_id: number;
        }
      | undefined;

    if (!installment) {
      res.status(404).json({ error: "Installment not found" });
      return;
    }

    const isOwnStudent = info.students.some(
      (s) => s.studentId === installment.student_id
    );
    if (!isOwnStudent) {
      res
        .status(403)
        .json({ error: "This installment does not belong to your student" });
      return;
    }

    if (installment.status === "paid") {
      res
        .status(400)
        .json({ error: "This installment has already been paid" });
      return;
    }

    const source = mapPaymentSource(payment_method);
    const now = new Date().toISOString();

    // Create the payment record (screenshot_only confirmation)
    const paymentResult = db
      .prepare(
        `INSERT INTO payments (amount_paise, currency, payer_name, source, confirmation, reference_id, installment_id, match_method, match_reason, received_at)
         VALUES (?, ?, ?, ?, 'screenshot_only', ?, ?, 'auto_known_payer', 'Uploaded by parent via portal', ?)`
      )
      .run(
        installment.amount_paise,
        installment.currency,
        info.parentName,
        source,
        reference_number || null,
        installment.id,
        now
      );

    const paymentId = paymentResult.lastInsertRowid as number;

    // Create screenshot_uploads record
    db.prepare(
      `INSERT INTO screenshot_uploads (payment_id, file_path, original_name, status)
       VALUES (?, ?, ?, 'pending')`
    ).run(paymentId, file.path, file.originalname);

    // Log to audit
    db.prepare(
      "INSERT INTO audit_log (actor, action, details, source) VALUES (?, ?, ?, ?)"
    ).run(
      `parent:${info.parentId}`,
      "screenshot_uploaded",
      JSON.stringify({
        payment_id: paymentId,
        installment_id: installment.id,
        payment_method,
        original_name: file.originalname,
      }),
      "human"
    );

    // Run LLM analysis (async, non-blocking for the response)
    let analysis = null;
    try {
      analysis = await analyzeScreenshot(file.path);

      // Save analysis result
      db.prepare(
        `UPDATE screenshot_uploads SET analysis = ?, status = ? WHERE payment_id = ?`
      ).run(
        JSON.stringify(analysis),
        analysis.legitimacyScore >= 7 ? "verified" : "suspicious",
        paymentId
      );

      // Log analysis
      db.prepare(
        "INSERT INTO audit_log (actor, action, details, source) VALUES (?, ?, ?, ?)"
      ).run(
        "system",
        "screenshot_analyzed",
        JSON.stringify({
          payment_id: paymentId,
          legitimacy_score: analysis.legitimacyScore,
          flags: analysis.flags,
        }),
        "auto"
      );
    } catch (err) {
      console.error("Screenshot analysis failed:", err);
      // Analysis failure is non-fatal — the upload and payment record are still valid
    }

    res.json({
      success: true,
      payment: {
        id: paymentId,
        amount: formatMoney(installment.amount_paise, installment.currency),
        confirmation: "screenshot_only",
        displayStatus: "Payment being verified",
      },
      analysis: analysis
        ? {
            extractedAmount: analysis.amount,
            extractedDate: analysis.date,
            referenceNumber: analysis.referenceNumber,
            legitimacyScore: analysis.legitimacyScore,
            flags: analysis.flags,
            summary: analysis.summary,
          }
        : null,
      matchStatus: "auto_matched",
      installmentId: installment.id,
    });
  }
);

// Payment history
router.get(
  "/payment-history",
  authenticateToken,
  (req: AuthenticatedRequest, res: Response) => {
    const info = req.parentInfo!;
    const studentIds = info.students.map((s) => s.studentId);

    if (studentIds.length === 0) {
      res.json({ payments: [] });
      return;
    }

    const placeholders = studentIds.map(() => "?").join(",");
    const payments = db
      .prepare(
        `SELECT p.id, p.amount_paise, p.currency, p.payer_name, p.source,
                p.confirmation, p.reference_id, p.received_at, p.created_at,
                s.name as student_name, s.course as student_course,
                i.number as installment_number, i.due_date
         FROM payments p
         JOIN installments i ON p.installment_id = i.id
         JOIN fee_plans fp ON i.fee_plan_id = fp.id
         JOIN students s ON fp.student_id = s.id
         WHERE fp.student_id IN (${placeholders})
         ORDER BY p.received_at DESC`
      )
      .all(...studentIds) as Array<{
      id: number;
      amount_paise: number;
      currency: string;
      payer_name: string | null;
      source: string;
      confirmation: string;
      reference_id: string | null;
      received_at: string;
      created_at: string;
      student_name: string;
      student_course: string;
      installment_number: number;
      due_date: string;
    }>;

    res.json({
      payments: payments.map((p) => ({
        id: p.id,
        amount: formatMoney(p.amount_paise, p.currency),
        source: p.source,
        confirmation:
          p.confirmation === "in_the_bank" ? "Confirmed" : "Being verified",
        referenceId: p.reference_id,
        receivedAt: formatDate(p.received_at.split("T")[0]),
        studentName: p.student_name,
        studentCourse: p.student_course,
        installmentNumber: p.installment_number,
        dueDate: formatDate(p.due_date),
      })),
    });
  }
);

export default router;
