import fs from "fs";
import path from "path";

// Delete the test database before each test run so every run starts fresh
export default function () {
  const dbPath = path.join(__dirname, "../../data/finance.db");
  for (const suffix of ["", "-wal", "-shm"]) {
    const file = dbPath + suffix;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
}
