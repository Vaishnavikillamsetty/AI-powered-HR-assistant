import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("hr_assistant.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS knowledge_base (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    category TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS employees (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    salary REAL,
    joining_date TEXT
  );

  CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    is_rag BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES chat_sessions(id)
  );

  CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id TEXT NOT NULL,
    email TEXT NOT NULL,
    status TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed Knowledge Base if empty
const count = db.prepare("SELECT COUNT(*) as count FROM knowledge_base").get() as { count: number };
if (count.count === 0) {
  const insert = db.prepare("INSERT INTO knowledge_base (content, category) VALUES (?, ?)");
  const policies = [
    ["V Cube employees are entitled to 20 days of paid annual leave per year.", "Leave"],
    ["Sick leave requires a medical certificate for absences longer than 2 days.", "Leave"],
    ["Office hours are from 9:00 AM to 6:00 PM, Monday to Friday.", "Attendance"],
    ["Remote work is allowed up to 2 days a week with manager approval.", "Attendance"],
    ["Health insurance coverage includes dental and vision for all full-time employees.", "Benefits"],
    ["The annual performance bonus is distributed in March based on previous year results.", "Payroll"],
    ["Onboarding at V Cube takes 5 days and includes IT setup and HR orientation.", "Onboarding"]
  ];
  policies.forEach(p => insert.run(p[0], p[1]));
}

// Seed Employees
const insertEmp = db.prepare("REPLACE INTO employees (id, name, email, salary, joining_date) VALUES (?, ?, ?, ?, ?)");
insertEmp.run("VC-1001", "John Doe", "john.doe@vcube.com", 98000, "2021-02-07");
insertEmp.run("VC-1002", "Jane Smith", "jane.smith@vcube.com", 105000, "2020-11-15");
insertEmp.run("VC-1003", "Vaishu", "vaishu@vcube.com", 120000, "2023-01-01");
insertEmp.run("VC-1004", "Vaishnavi", "vaishnavi@vcube.com", 120000, "2023-01-01");

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Routes
  app.get("/api/knowledge", (req, res) => {
    const data = db.prepare("SELECT * FROM knowledge_base").all();
    res.json(data);
  });

  app.get("/api/history/:employeeId", (req, res) => {
    const { employeeId } = req.params;
    const sessions = db.prepare("SELECT * FROM chat_sessions WHERE employee_id = ? ORDER BY created_at DESC").all(employeeId);
    res.json(sessions);
  });

  app.get("/api/messages/:sessionId", (req, res) => {
    const { sessionId } = req.params;
    const messages = db.prepare("SELECT role, content, is_rag as isRAG FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC").all(sessionId);
    res.json(messages);
  });

  app.post("/api/sessions", (req, res) => {
    const { id, employeeId, title } = req.body;
    db.prepare("INSERT INTO chat_sessions (id, employee_id, title) VALUES (?, ?, ?)").run(id, employeeId, title);
    res.json({ success: true });
  });

  app.post("/api/verify", (req, res) => {
    const { email, employeeId } = req.body;
    
    // Case-insensitive search
    const employee = db.prepare("SELECT * FROM employees WHERE LOWER(email) = LOWER(?) AND LOWER(id) = LOWER(?)").get(email, employeeId) as any;
    
    if (employee) {
      db.prepare("INSERT INTO login_logs (employee_id, email, status) VALUES (?, ?, ?)").run(employeeId, email, 'SUCCESS');
      res.json({ success: true, employee });
    } else {
      db.prepare("INSERT INTO login_logs (employee_id, email, status) VALUES (?, ?, ?)").run(employeeId, email, 'FAILED');
      res.status(401).json({ success: false, message: "Invalid Employee ID or Work Email. Access Denied." });
    }
  });

  app.post("/api/query", async (req, res) => {
    const { query, employeeId, sessionId } = req.body;
    
    // Save user message
    if (sessionId) {
      db.prepare("INSERT INTO chat_messages (session_id, role, content) VALUES (?, ?, ?)").run(sessionId, 'user', query);
    }
    
    // 1. Simple Retrieval (Simulating Vector DB search)
    const searchTerms = query.split(' ').filter((t: string) => t.length > 3);
    let context = "";
    if (searchTerms.length > 0) {
      const placeholders = searchTerms.map(() => "content LIKE ?").join(" OR ");
      const results = db.prepare(`SELECT content FROM knowledge_base WHERE ${placeholders} LIMIT 3`)
        .all(searchTerms.map((t: string) => `%${t}%`)) as { content: string }[];
      context = results.map(r => r.content).join("\n");
    }

    // 2. Database Action (SQLite)
    let dbInfo = "";
    if (query.toLowerCase().includes("salary") || query.toLowerCase().includes("my details") || query.toLowerCase().includes("joining")) {
      const emp = db.prepare("SELECT * FROM employees WHERE id = ?").get(employeeId) as any;
      if (emp) {
        dbInfo = `Employee Data Found: Name: ${emp.name}, Salary: ${emp.salary} USD, Joined: ${emp.joining_date}`;
      }
    }

    res.json({ 
      context,
      dbInfo
    });
  });

  app.post("/api/save-message", (req, res) => {
    const { sessionId, role, content, isRAG } = req.body;
    if (sessionId) {
      db.prepare("INSERT INTO chat_messages (session_id, role, content, is_rag) VALUES (?, ?, ?, ?)").run(sessionId, role, content, isRAG ? 1 : 0);
    }
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
