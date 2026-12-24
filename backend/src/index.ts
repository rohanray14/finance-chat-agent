import "dotenv/config";
import express from "express";
import cors from "cors";
import db from "./db/connection";
import chatRouter from "./routes/chat";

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

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
