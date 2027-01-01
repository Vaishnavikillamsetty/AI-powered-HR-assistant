import express from "express";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import crypto from "crypto";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "./src/systemInstruction";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database(process.env.DATABASE_PATH || "hr_assistant.db");

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

// Signs login tokens. Without SESSION_SECRET a random key is used, so a restart signs everyone out.
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
const TOKEN_LIFETIME_MS = 12 * 60 * 60 * 1000;

const sign = (payload: string) =>
  crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");

function createToken(employeeId: string) {
  const payload = Buffer.from(JSON.stringify({ employeeId, exp: Date.now() + TOKEN_LIFETIME_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Returns the employee ID inside a valid token, or null. */
function readToken(token: string): string | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return null;
  const { employeeId, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
  return exp > Date.now() ? employeeId : null;
}

const requireEmployee: express.RequestHandler = (req, res, next) => {
  const employeeId = readToken((req.headers.authorization || "").replace(/^Bearer /, ""));
  if (!employeeId) {
    res.status(401).json({ message: "Please sign in again." });
    return;
  }
  res.locals.employeeId = employeeId;
  next();
};

const ownsSession = (sessionId: string, employeeId: string) =>
  !!db.prepare("SELECT 1 FROM chat_sessions WHERE id = ? AND employee_id = ?").get(sessionId, employeeId);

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

  // The host checks this before sending visitors to a new version.
  app.get("/api/health", (req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  });

  // API Routes
  app.get("/api/knowledge", (req, res) => {
    const data = db.prepare("SELECT * FROM knowledge_base").all();
    res.json(data);
  });

  app.get("/api/history", requireEmployee, (req, res) => {
    const sessions = db.prepare("SELECT * FROM chat_sessions WHERE employee_id = ? ORDER BY created_at DESC").all(res.locals.employeeId);
    res.json(sessions);
  });

  app.get("/api/messages/:sessionId", requireEmployee, (req, res) => {
    const { sessionId } = req.params;
    if (!ownsSession(sessionId, res.locals.employeeId)) {
      res.status(404).json({ message: "Chat not found." });
      return;
    }
    const messages = db.prepare("SELECT role, content, is_rag as isRAG FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC, id ASC").all(sessionId);
    res.json(messages);
  });

  app.post("/api/sessions", requireEmployee, (req, res) => {
    const { id, title } = req.body;
    if (typeof id !== "string" || !id || typeof title !== "string") {
      res.status(400).json({ message: "A chat id and title are required." });
      return;
    }
    db.prepare("INSERT INTO chat_sessions (id, employee_id, title) VALUES (?, ?, ?)").run(id, res.locals.employeeId, title);
    res.json({ success: true });
  });

  app.post("/api/verify", (req, res) => {
    const { email, employeeId } = req.body;
    if (typeof email !== "string" || typeof employeeId !== "string") {
      res.status(400).json({ success: false, message: "Email and employee ID are required." });
      return;
    }
    
    // Case-insensitive search
    const employee = db.prepare("SELECT * FROM employees WHERE LOWER(email) = LOWER(?) AND LOWER(id) = LOWER(?)").get(email, employeeId) as any;
    
    if (employee) {
      db.prepare("INSERT INTO login_logs (employee_id, email, status) VALUES (?, ?, ?)").run(employeeId, email, 'SUCCESS');
      res.json({ success: true, employee: { id: employee.id, name: employee.name }, token: createToken(employee.id) });
    } else {
      db.prepare("INSERT INTO login_logs (employee_id, email, status) VALUES (?, ?, ?)").run(employeeId, email, 'FAILED');
      res.status(401).json({ success: false, message: "Invalid Employee ID or Work Email. Access Denied." });
    }
  });

  // Finds matching policies, asks Gemini, and saves both sides of the chat.
  // The API key stays on the server.
  app.post("/api/chat", requireEmployee, async (req, res) => {
    const { query, sessionId } = req.body;
    const { employeeId } = res.locals;
    if (typeof query !== "string" || !query.trim() || query.length > 2000) {
      res.status(400).json({ message: "Please enter a question of up to 2000 characters." });
      return;
    }
    if (sessionId && !ownsSession(sessionId, employeeId)) {
      res.status(404).json({ message: "Chat not found." });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ message: "AI replies are not set up on this server yet." });
      return;
    }
    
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

    // 3. Ask Gemini
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const reply = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `
          Context from Knowledge Base:
          ${context || "No specific policy found."}

          Direct Database Info:
          ${dbInfo || "No direct employee record accessed for this query."}

          User Query: ${query}
        `,
        config: { systemInstruction: SYSTEM_INSTRUCTION, temperature: 0.7 },
      });
      const text = reply.text || "I processed your request but couldn't generate a text response.";
      if (sessionId) {
        db.prepare("INSERT INTO chat_messages (session_id, role, content, is_rag) VALUES (?, ?, ?, ?)").run(sessionId, "assistant", text, context ? 1 : 0);
      }
      res.json({ text, isRAG: !!context });
    } catch (error) {
      console.error("Gemini request failed:", error);
      res.status(502).json({ message: "The AI service did not respond. Please try again." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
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

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
