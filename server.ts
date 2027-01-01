import express from "express";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import crypto from "crypto";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { findPolicies, KNOWLEDGE_BASE } from "./src/knowledgeBase";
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

// Seed Employees
const insertEmp = db.prepare("REPLACE INTO employees (id, name, email, salary, joining_date) VALUES (?, ?, ?, ?, ?)");
insertEmp.run("VC-1001", "John Doe", "john.doe@vcube.com", 98000, "2021-02-07");
insertEmp.run("VC-1002", "Jane Smith", "jane.smith@vcube.com", 105000, "2020-11-15");
insertEmp.run("VC-1003", "Vaishu", "vaishu@vcube.com", 120000, "2023-01-01");
insertEmp.run("VC-1004", "Vaishnavi", "vaishnavi@vcube.com", 120000, "2023-01-01");

// Slows down guessing: 20 wrong sign-ins per visitor every 15 minutes
const attempts = new Map<string, { count: number; resetAt: number }>();
const limitSignIns: express.RequestHandler = (req, res, next) => {
  const now = Date.now(), key = req.ip || "unknown";
  if (attempts.size > 5000) attempts.clear();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) attempts.set(key, { count: 0, resetAt: now + 15 * 60 * 1000 });
  else if (entry.count >= 20) {
    res.status(429).json({ success: false, message: "Too many sign-in attempts. Please wait 15 minutes." });
    return;
  }
  next();
};

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" });
    next();
  });
  app.use(express.json({ limit: "20kb" }));

  // The host checks this before sending visitors to a new version.
  app.get("/api/health", (req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  });

  // API Routes
  app.get("/api/knowledge", (req, res) => {
    res.json(KNOWLEDGE_BASE);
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
    if (typeof id !== "string" || !id || id.length > 64 || typeof title !== "string" || title.length > 200 || db.prepare("SELECT 1 FROM chat_sessions WHERE id = ?").get(id)) {
      res.status(400).json({ message: "A chat id and title are required." });
      return;
    }
    db.prepare("INSERT INTO chat_sessions (id, employee_id, title) VALUES (?, ?, ?)").run(id, res.locals.employeeId, title);
    res.json({ success: true });
  });

  app.post("/api/verify", limitSignIns, (req, res) => {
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
      attempts.get(req.ip || "unknown")!.count++;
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
    // Save user message
    if (sessionId) {
      db.prepare("INSERT INTO chat_messages (session_id, role, content) VALUES (?, ?, ?)").run(sessionId, 'user', query);
    }
    
    // 1. Find matching policies
    const policies = findPolicies(query);
    const context = policies.map((doc) => `[Source: ${doc.title}]\n${doc.content}`).join("\n\n");
    const sources = policies.map((doc) => doc.title.replace(/^V Cube /, ""));

    // 2. The signed-in employee's own record, only when they ask for it
    let dbInfo = "", ownRecord = "";
    if (query.toLowerCase().includes("salary") || query.toLowerCase().includes("my details") || query.toLowerCase().includes("joining")) {
      const emp = db.prepare("SELECT * FROM employees WHERE id = ?").get(employeeId) as any;
      if (emp) {
        ownRecord = `Your record:\n\n- Name: ${emp.name}\n- Salary: $${emp.salary.toLocaleString("en-US")} a year\n- Joined: ${emp.joining_date}`;
        dbInfo = `Employee Data Found: Name: ${emp.name}, Salary: ${emp.salary} USD, Joined: ${emp.joining_date}`;
      }
    }

    // 3. Ask Gemini. Without a key, or if it fails, show the matching policy text itself.
    let text = "";
    if (process.env.GEMINI_API_KEY) {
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
          config: { systemInstruction: SYSTEM_INSTRUCTION, temperature: 0.7, httpOptions: { timeout: 20000 } },
        });
        text = reply.text || "";
      } catch (error) {
        console.error("Gemini request failed:", error instanceof Error ? error.message : error);
      }
    }
    const byAi = !!text;
    text ||= ownRecord || policies.map((doc) => `**${doc.title}**\n\n${doc.content}`).join("\n\n")
      || "I couldn't find that in the company policies. Please email HR at hr-support@vcube.com or visit the HR desk on the 4th floor.";
    if (sessionId) {
      db.prepare("INSERT INTO chat_messages (session_id, role, content, is_rag) VALUES (?, ?, ?, ?)").run(sessionId, "assistant", text, context ? 1 : 0);
    }
    res.json({ text, isRAG: !!context, sources: ownRecord && !byAi ? [] : sources, byAi });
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
