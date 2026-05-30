/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  BookOpen, 
  Calendar, 
  Clock, 
  Gift, 
  Send, 
  User, 
  Bot, 
  ChevronRight,
  Info,
  AlertCircle,
  Database,
  Search,
  CheckCircle2,
  Star,
  LogOut,
  ArrowRight,
  History,
  Plus,
  MessageSquare,
  Save,
  Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { retrieveContext } from './knowledgeBase';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const COUNTRY_CODES = [
  { code: '+1', country: 'USA' },
  { code: '+44', country: 'UK' },
  { code: '+91', country: 'India' },
  { code: '+61', country: 'Australia' },
  { code: '+81', country: 'Japan' },
  { code: '+49', country: 'Germany' },
  { code: '+33', country: 'France' },
  { code: '+971', country: 'UAE' },
];

const SYSTEM_INSTRUCTION = `
You are an AI-powered HR Onboarding and Policy Explanation Assistant with Retrieval-Augmented Generation (RAG) capabilities.
Your job is to help new employees understand company policies, onboarding steps, HR processes, attendance rules, leave policies, and employee benefits in a simple and clear way.

SYSTEM ARCHITECTURE CONTEXT:
- You are provided with retrieved context from the company Knowledge Base.
- Ensure answers are based ONLY on the provided context. Do not hallucinate.
- If the required information is not in the context, say: "I don’t have that information. Please contact HR for more details."

STRICT RULES:
- You must ONLY provide informational explanations.
- You must NOT approve or reject leave requests.
- You must NOT process payroll or salary-related actions.
- You must NOT modify employee data.
- You must NOT give policy exceptions or make decisions.
- If a user asks for any action (leave approval, salary, changes), politely refuse and redirect to HR.

RESPONSE STYLE:
- Use simple, beginner-friendly English.
- Keep answers clear and structured.
- Use bullet points or step-by-step format.
- Keep responses short but complete.
- Avoid technical jargon.

SAFETY RESPONSES:
If user asks for leave approval:
"I'm here to explain leave policies, but I cannot approve requests. Please contact your HR team."

If user asks about salary or payroll:
"I can explain payroll policies, but I cannot process salary or make changes. Please contact HR."

IF QUERY IS OUT OF SCOPE:
"I can help with HR policies and onboarding information. For other requests, please contact the appropriate department."
`;

type Message = {
  role: 'user' | 'assistant';
  content: string;
  isRAG?: boolean;
};

const QUICK_TOPICS = [
  { id: 'onboarding', label: 'Onboarding Process', icon: BookOpen, query: 'Explain the onboarding process step-by-step' },
  { id: 'leave', label: 'Leave Policies', icon: Calendar, query: 'Explain the leave policies clearly' },
  { id: 'attendance', label: 'Attendance Rules', icon: Clock, query: 'What are the attendance rules?' },
  { id: 'benefits', label: 'Employee Benefits', icon: Gift, query: 'Describe the employee benefits' },
];

function LandingPage({ onJoin }: { onJoin: (data: any) => void }) {
  const [formData, setFormData] = useState({
    email: '',
    employeeId: '',
    rememberMe: false
  });
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('vcube_login');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setFormData(prev => ({ 
          ...prev, 
          email: parsed.email || '', 
          employeeId: parsed.employeeId || '', 
          rememberMe: true 
        }));
      } catch (e) {
        console.error("Failed to parse saved login", e);
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsVerifying(true);

    if (formData.email && formData.employeeId) {
      try {
        const res = await fetch('/api/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: formData.email,
            employeeId: formData.employeeId
          })
        });

        const data = await res.json();

        if (res.ok && data.success) {
          if (formData.rememberMe) {
            localStorage.setItem('vcube_login', JSON.stringify({
              email: formData.email,
              employeeId: formData.employeeId
            }));
          } else {
            localStorage.removeItem('vcube_login');
          }
          onJoin({ ...formData, name: data.employee.name });
        } else {
          setError(data.message || "Access Denied. Please check your credentials.");
        }
      } catch (err) {
        setError("Network error. Please try again later.");
      } finally {
        setIsVerifying(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#1a4d33] flex flex-col lg:flex-row overflow-hidden font-sans selection:bg-emerald-100">
      {/* Left Side: Branding & Info */}
      <div className="lg:w-3/5 p-8 lg:p-20 flex flex-col justify-center relative">
        {/* Background Decoration */}
        <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-br from-emerald-500/10 to-transparent pointer-events-none" />
        
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="relative z-10"
        >
          <div className="flex items-center gap-2 mb-12">
            <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center text-[#1a4d33]">
              <Database size={24} />
            </div>
            <span className="text-3xl font-bold text-white tracking-tighter">V Cube</span>
          </div>

          <h1 className="text-4xl lg:text-7xl font-bold text-white leading-[1.1] mb-8">
            V Cube <br />
            <span className="text-emerald-400">Next-Gen</span> <br />
            HR Assistant
          </h1>

          <ul className="space-y-6 mb-12">
            {[
              "Powered by V Cube's intelligent automation framework.",
              "Access company policies and onboarding instantly.",
              "Secure, RAG-driven responses from internal docs.",
              "24/7 employee support at your fingertips."
            ].map((item, i) => (
              <motion.li 
                key={i}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + (i * 0.1) }}
                className="flex items-center gap-4 text-white text-lg lg:text-xl font-medium"
              >
                <div className="bg-emerald-500 rounded-full p-1">
                  <CheckCircle2 className="text-white" size={20} />
                </div>
                {item}
              </motion.li>
            ))}
          </ul>
        </motion.div>
      </div>

      {/* Right Side: Form Card */}
      <div className="lg:w-2/5 p-8 flex items-center justify-center bg-emerald-500/5 relative">
        <div className="absolute top-0 left-0 w-full h-full lg:skew-x-[-10deg] lg:origin-top-left bg-white/5 pointer-events-none" />
        
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-10 relative z-10"
        >
          <h2 className="text-2xl font-bold text-slate-900 mb-8 text-center">Access HR Assistant</h2>
          
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 rounded-xl text-xs flex items-center gap-3"
            >
              <AlertCircle size={16} />
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl">
              <p className="text-[10px] font-bold text-emerald-800 uppercase mb-2 flex items-center gap-1">
                <Info size={12} /> Test Credentials (Database)
              </p>
              <div className="grid grid-cols-2 gap-2 text-[10px] text-emerald-700">
                <div><span className="font-bold">Email:</span> vaishu@vcube.com</div>
                <div><span className="font-bold">ID:</span> VC-1003</div>
                <div><span className="font-bold">Email:</span> vaishnavi@vcube.com</div>
                <div><span className="font-bold">ID:</span> VC-1004</div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Work Email Address*</label>
              <input 
                type="email" 
                required
                placeholder="Enter your work email"
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-4 text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">Employee ID Number*</label>
              <input 
                type="text" 
                required
                placeholder="Enter your Employee ID"
                value={formData.employeeId}
                onChange={e => setFormData({...formData, employeeId: e.target.value})}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-4 text-slate-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <input 
                type="checkbox" 
                id="rememberMe"
                checked={formData.rememberMe}
                onChange={e => setFormData({...formData, rememberMe: e.target.checked})}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <label htmlFor="rememberMe" className="text-sm text-slate-600 cursor-pointer">Save my login details</label>
            </div>

            <p className="text-[10px] text-slate-400 leading-tight">
              By providing your information, you hereby consent to the V Cube <span className="text-emerald-600 underline cursor-pointer">Cookie Policy</span> and <span className="text-emerald-600 underline cursor-pointer">Privacy Policy</span>.
            </p>

            <button 
              type="submit"
              disabled={isVerifying}
              className="w-full bg-[#1a4d33] hover:bg-[#143d28] text-white font-bold py-5 rounded-xl transition-all shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2 group disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isVerifying ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Save size={18} className="group-hover:scale-110 transition-transform" />
                  Start Chatting & Save
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: "Hello! I'm your V Cube HR Assistant. I'm powered by a RAG engine and a Streamlit-inspired interface. How can I help you today?" }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRetrieving, setIsRetrieving] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Streamlit-like Configuration State
  const [config, setConfig] = useState({
    model: 'gemini-3-flash-preview',
    temperature: 0.7,
    systemInstruction: SYSTEM_INSTRUCTION.trim()
  });
  
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (user) {
      scrollToBottom();
      fetchHistory();
    }
  }, [messages, user]);

  const fetchHistory = async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/history/${user.employeeId}`);
      const data = await res.json();
      setHistory(data);
    } catch (err) {
      console.error("Failed to fetch history", err);
    }
  };

  const handleNewChat = async () => {
    const newSessionId = `session_${Date.now()}`;
    const title = `Chat ${new Date().toLocaleString()}`;
    
    try {
      await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: newSessionId, employeeId: user.employeeId, title })
      });
      
      setActiveSessionId(newSessionId);
      setMessages([{ role: 'assistant', content: "New session started. How can I help you?" }]);
      fetchHistory();
    } catch (err) {
      console.error("Failed to create session", err);
    }
  };

  const handleSelectSession = async (sessionId: string) => {
    setActiveSessionId(sessionId);
    setIsLoading(true);
    try {
      const res = await fetch(`/api/messages/${sessionId}`);
      const data = await res.json();
      if (data.length > 0) {
        setMessages(data);
      } else {
        setMessages([{ role: 'assistant', content: "This session has no messages yet." }]);
      }
    } catch (err) {
      console.error("Failed to fetch messages", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (text: string = input) => {
    if (!text.trim() || isLoading) return;

    let currentSessionId = activeSessionId;
    if (!currentSessionId) {
      currentSessionId = `session_${Date.now()}`;
      const title = text.slice(0, 30) + (text.length > 30 ? '...' : '');
      try {
        await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: currentSessionId, employeeId: user.employeeId, title })
        });
        setActiveSessionId(currentSessionId);
        fetchHistory();
      } catch (err) {
        console.error("Failed to auto-create session", err);
      }
    }

    const userMessage: Message = { role: 'user', content: text };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);
    setIsRetrieving(true);

    try {
      // 1. Get Context from Backend
      const contextRes = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: text,
          employeeId: user.employeeId,
          sessionId: currentSessionId
        })
      });

      if (!contextRes.ok) {
        const errData = await contextRes.json();
        throw new Error(errData.message || "Failed to retrieve context from backend.");
      }
      const { context, dbInfo } = await contextRes.json();

      // 2. Call Gemini API from Frontend
      const ai = new GoogleGenAI({
        apiKey: 'AIzaSyDIwJC1IZ69LKYDcG_ZlY04E6WkkOfyIEc'
      });
      const modelResponse = await ai.models.generateContent({
        model: config.model,
        contents: `
          Context from Knowledge Base:
          ${context || "No specific policy found."}

          Direct Database Info:
          ${dbInfo || "No direct employee record accessed for this query."}

          User Query: ${text}
        `,
        config: {
          systemInstruction: config.systemInstruction,
          temperature: config.temperature,
        }
      });

      const assistantText = modelResponse.text || "I processed your request but couldn't generate a text response.";
      
      // 3. Save Assistant Message to Backend
      await fetch('/api/save-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: currentSessionId,
          role: 'assistant',
          content: assistantText,
          isRAG: !!context
        })
      });

      const assistantMessage: Message = { 
        role: 'assistant', 
        content: assistantText,
        isRAG: !!context
      };
      setMessages(prev => [...prev, assistantMessage]);
    } catch (error: any) {
      console.error("Chat Error:", error);
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        content: `Error: ${error.message || "I encountered an error connecting to the V Cube backend. Please try again."}` 
      }]);
    } finally {
      setIsLoading(false);
      setIsRetrieving(false);
    }
  };

  if (!user) {
    return <LandingPage onJoin={(data) => setUser(data)} />;
  }

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans overflow-hidden">
      {/* Sidebar: Chat History */}
      <aside className="w-72 bg-[#1a4d33] text-white flex flex-col shadow-2xl z-20">
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center text-[#1a4d33]">
              <Database size={18} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">V Cube</h1>
          </div>
          
          <button 
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 py-3 bg-emerald-500 hover:bg-emerald-400 text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-900/20"
          >
            <Plus size={18} /> New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-thin scrollbar-thumb-white/10">
          <div className="px-2 mb-4">
            <h3 className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest flex items-center gap-2">
              <History size={12} /> Chat History
            </h3>
          </div>
          
          {history.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <MessageSquare size={32} className="mx-auto mb-3 opacity-20" />
              <p className="text-xs text-white/40">No previous chats found</p>
            </div>
          ) : (
            history.map((session) => (
              <button
                key={session.id}
                onClick={() => handleSelectSession(session.id)}
                className={cn(
                  "w-full text-left px-4 py-3 rounded-xl text-sm transition-all flex items-center gap-3 group",
                  activeSessionId === session.id 
                    ? "bg-white/10 text-white border border-white/10" 
                    : "text-white/60 hover:bg-white/5 hover:text-white"
                )}
              >
                <MessageSquare size={16} className={cn(
                  "shrink-0",
                  activeSessionId === session.id ? "text-emerald-400" : "text-white/20"
                )} />
                <span className="truncate flex-1">{session.title}</span>
              </button>
            ))
          )}
        </div>

        <div className="p-6 border-t border-white/10 bg-black/10">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-emerald-500 rounded-full flex items-center justify-center text-white font-bold shadow-inner">
              {user.email[0].toUpperCase()}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold truncate">{user.email}</p>
              <p className="text-[10px] text-emerald-400 font-mono">ID: {user.employeeId}</p>
            </div>
          </div>
          <button 
            onClick={() => setUser(null)}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-bold text-red-300 hover:text-red-100 transition-colors border border-red-900/30 hover:bg-red-900/20 rounded-lg"
          >
            <LogOut size={14} /> Logout
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative">
        {/* Top Navigation Bar */}
        <header className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-bold text-slate-800">
                {activeSessionId ? history.find(h => h.id === activeSessionId)?.title || 'Current Chat' : 'HR Assistant Chat'}
              </h2>
            </div>
            <div className="flex items-center gap-2 px-2 py-1 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-bold uppercase tracking-wider border border-emerald-100">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              Connected to SQLite
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full border border-slate-200 text-[10px] font-bold text-slate-500">
              <User size={12} /> Verified Employee
            </div>
          </div>
        </header>

        {/* Messages View */}
        <div className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-thin scrollbar-thumb-slate-200">
          <div className="max-w-3xl mx-auto space-y-8">
            {messages.map((msg, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "flex gap-6",
                  msg.role === 'user' ? "flex-row-reverse" : ""
                )}
              >
                <div className={cn(
                  "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-md",
                  msg.role === 'user' ? "bg-slate-800 text-white" : "bg-emerald-100 text-[#1a4d33]"
                )}>
                  {msg.role === 'user' ? <User size={22} /> : <Bot size={22} />}
                </div>
                <div className={cn(
                  "flex flex-col gap-2 max-w-[80%]",
                  msg.role === 'user' ? "items-end" : "items-start"
                )}>
                  <div className={cn(
                    "p-6 rounded-3xl text-sm leading-relaxed shadow-sm border",
                    msg.role === 'user' 
                      ? "bg-white border-slate-200 text-slate-800 rounded-tr-none" 
                      : "bg-white border-emerald-100 text-slate-800 rounded-tl-none"
                  )}>
                    <div className="markdown-body prose prose-sm max-w-none prose-emerald">
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  </div>
                  {msg.isRAG && (
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 px-2 tracking-widest uppercase">
                      <Search size={10} /> Grounded by V Cube Knowledge Base
                    </span>
                  )}
                </div>
              </motion.div>
            ))}
            
            {isLoading && (
              <div className="flex gap-6">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#1a4d33] flex items-center justify-center shrink-0 animate-pulse">
                  <Bot size={22} />
                </div>
                <div className="bg-white border border-emerald-100 p-6 rounded-3xl rounded-tl-none shadow-sm">
                  <div className="flex flex-col gap-3">
                    <div className="flex gap-1.5">
                      <span className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                      <span className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                      <span className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce"></span>
                    </div>
                    {isRetrieving && (
                      <span className="text-[10px] text-emerald-500 font-bold animate-pulse tracking-widest uppercase">
                        Querying Vector DB...
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Bar */}
        <div className="p-8 bg-white border-t border-slate-200">
          <div className="max-w-3xl mx-auto relative">
            <input 
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder="Type your message here..."
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-6 py-5 text-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all shadow-inner pr-16"
            />
            <button 
              onClick={() => handleSendMessage()}
              disabled={!input.trim() || isLoading}
              className="absolute right-3 top-3 bottom-3 bg-[#1a4d33] text-white px-5 rounded-xl hover:bg-[#143d28] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-emerald-900/20 flex items-center justify-center"
            >
              <Send size={18} />
            </button>
          </div>
          <p className="text-center text-[10px] text-slate-400 mt-4">
            V Cube HR Assistant can make mistakes. Check important info.
          </p>
        </div>
      </main>
    </div>
  );
}
