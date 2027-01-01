import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUp, FileText, LogOut, Menu, Plus, X } from 'lucide-react';
import Markdown from 'react-markdown';
import { Cube, CubeLoader, TOPICS } from './Cube';

type User = { employeeId: string; name: string; email: string; token: string };
type Session = { id: string; title: string };
type Message = { role: 'user' | 'assistant'; content: string; sources?: string[]; isRAG?: boolean | number; failed?: boolean };

const SAMPLE_PEOPLE = [
  { name: 'Vaishnavi', email: 'vaishnavi@vcube.com', employeeId: 'VC-1004' },
  { name: 'John', email: 'john.doe@vcube.com', employeeId: 'VC-1001' }
];

class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

/** Calls the server and turns every failure into a message a person can act on. */
async function api<T>(path: string, token?: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError("Can't reach the HR server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!data) throw new ApiError('The HR server is starting up or offline. Please try again in a minute.', response.status);
  if (!response.ok) throw new ApiError(data.message || 'Something went wrong. Please try again.', response.status);
  return data;
}

function Logo() {
  return (
    <span className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-ink">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden><path d="M16 2l13 7-13 7L3 9z" fill="#ff7f50" /><path d="M3 9l13 7v14L3 23z" fill="#007380" /><path d="M29 9l-13 7v14l13-7z" fill="#06343b" /></svg>
      V Cube
    </span>
  );
}

function SignIn({ onSignIn }: { onSignIn: (user: User) => void }) {
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [face, setFace] = useState(0);
  const [slow, setSlow] = useState(false);

  // The free server sleeps when nobody uses it. Opening the page wakes it up.
  useEffect(() => { fetch('/api/health').catch(() => {}); }, []);
  useEffect(() => {
    if (!busy) return setSlow(false);
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, [busy]);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api<{ employee: { id: string; name: string }; token: string }>('/api/verify', undefined, { email: email.trim(), employeeId: employeeId.trim() });
      onSignIn({ employeeId: data.employee.id, name: data.employee.name, email: email.trim(), token: data.token });
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };

  const field = 'mt-2 w-full rounded-xl border-2 border-line bg-white px-4 py-3.5 text-lg text-ink transition-colors focus:border-sea focus:outline-none';
  return (
    <main className="mx-auto grid min-h-dvh max-w-7xl content-center gap-12 overflow-hidden px-5 py-8 sm:px-10 lg:grid-cols-[1.25fr_1fr] lg:items-center lg:gap-20">
      <div>
        <Logo />
        <h1 className="mt-8 text-4xl font-bold leading-[1.05] sm:text-6xl">Ask HR anything, any time</h1>
        <p className="mt-5 max-w-lg text-lg leading-relaxed">Questions about leave, working hours, benefits or your first week get an answer from the company policies.</p>
        <div className="mt-16 flex justify-center lg:mt-20 lg:justify-start lg:pl-16">
          <Cube size="clamp(11rem, 24vw, 17rem)" face={face} onFace={setFace} />
        </div>
      </div>

      <div className="rounded-3xl bg-white p-6 sm:p-9">
        <h2 className="text-2xl font-bold">Sign in</h2>
        <form onSubmit={signIn} className="mt-6 space-y-5">
          <label className="block font-semibold text-ink">Work email
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <label className="block font-semibold text-ink">Employee ID
            <input type="text" required autoComplete="off" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={field} />
          </label>
          {error && <p role="alert" key={error} className="shake rounded-xl bg-rose px-4 py-3 font-medium text-ink">{error}</p>}
          <button disabled={busy} className="flex w-full items-center justify-center gap-3 rounded-xl bg-sea py-4 text-lg font-bold text-white transition-colors hover:bg-ink disabled:opacity-80">
            {busy ? <><CubeLoader /> Signing in…</> : 'Sign in'}
          </button>
          {slow && <p role="status">The server was asleep and is waking up. This can take about a minute.</p>}
        </form>
        <div className="mt-7 border-t-2 border-line pt-6">
          <p>This is a demo with made-up employees. Fill in the form as:</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {SAMPLE_PEOPLE.map((person) => (
              <button key={person.employeeId} type="button" onClick={() => { setEmail(person.email); setEmployeeId(person.employeeId); setError(''); }} className="topic rounded-full bg-sun px-5 py-2.5 font-bold text-ink">
                {person.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

function Chat({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [face, setFace] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);

  const loadSessions = () => api<Session[]>('/api/history', user.token).then(setSessions).catch(() => {});
  useEffect(() => { void loadSessions(); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy]);

  const showError = (problem: unknown) => {
    if ((problem as ApiError).status === 401) return onSignOut();
    setMessages((all) => [...all, { role: 'assistant', content: (problem as Error).message, failed: true }]);
  };

  const newChat = () => {
    setActiveId(null);
    setMessages([]);
    setMenuOpen(false);
    box.current?.focus();
  };

  const openChat = async (id: string) => {
    setMenuOpen(false);
    setActiveId(id);
    try {
      setMessages(await api<Message[]>(`/api/messages/${id}`, user.token));
    } catch (problem) {
      setMessages([]);
      showError(problem);
    }
  };

  const ask = async (question: string) => {
    const query = question.trim();
    if (!query || busy) return;
    setInput('');
    setBusy(true);
    setMessages((all) => [...all, { role: 'user', content: query }]);
    try {
      let sessionId = activeId;
      if (!sessionId) {
        sessionId = crypto.randomUUID();
        await api('/api/sessions', user.token, { id: sessionId, title: query.slice(0, 60) });
        setActiveId(sessionId);
        void loadSessions();
      }
      const reply = await api<{ text: string; sources: string[] }>('/api/chat', user.token, { query, sessionId });
      setMessages((all) => [...all, { role: 'assistant', content: reply.text, sources: reply.sources }]);
    } catch (problem) {
      showError(problem);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      {menuOpen && <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-20 bg-ink/50 lg:hidden" />}
      <aside className={`${menuOpen ? 'translate-x-0' : 'invisible -translate-x-full'} fixed inset-y-0 left-0 z-30 flex w-72 flex-col bg-white transition-[transform,visibility] duration-300 lg:visible lg:static lg:translate-x-0`}>
        <div className="flex items-center justify-between p-5"><Logo />
          <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="grid h-11 w-11 place-items-center text-ink lg:hidden"><X /></button>
        </div>
        <div className="px-5">
          <button onClick={newChat} className="flex w-full items-center justify-center gap-2 rounded-xl bg-tang py-3.5 font-bold text-ink transition-transform hover:-translate-y-0.5"><Plus size={20} /> New chat</button>
        </div>
        <nav aria-label="Saved chats" className="mt-5 flex-1 space-y-1 overflow-y-auto px-3">
          {sessions.length === 0 && <p className="px-3 py-2">Your chats will be saved here.</p>}
          {sessions.map((session) => (
            <button key={session.id} onClick={() => openChat(session.id)} aria-current={session.id === activeId ? 'true' : undefined} className="block w-full truncate rounded-xl px-3 py-3 text-left text-ink transition-colors hover:bg-mist aria-[current]:bg-mist aria-[current]:font-bold">
              {session.title}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-3 border-t-2 border-line p-5">
          <div className="min-w-0 flex-1"><p className="truncate font-bold text-ink">{user.name}</p><p className="truncate text-sm">{user.employeeId}</p></div>
          <button onClick={onSignOut} className="flex items-center gap-2 rounded-lg px-3 py-2.5 font-semibold text-ink hover:bg-mist"><LogOut size={18} /> Sign out</button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 px-3 py-3 lg:hidden">
          <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="grid h-11 w-11 place-items-center text-ink"><Menu /></button><Logo />
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-8" aria-live="polite">
          {messages.length === 0 && !busy ? (
            <div className="mx-auto flex min-h-full max-w-4xl flex-col items-center justify-center gap-8 py-8">
              <Cube size="clamp(7.5rem, 20vh, 11rem)" face={face} />
              <h1 className="text-center text-3xl font-bold sm:text-5xl">What do you need, {user.name.split(' ')[0]}?</h1>
              <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3">
                {TOPICS.map(({ label, query, color, icon: Icon }, i) => (
                  <button key={label} onClick={() => ask(query)} onPointerEnter={() => setFace(i)} onFocus={() => setFace(i)} style={{ background: color }} className="topic rounded-2xl p-4 text-left text-ink sm:p-5">
                    <Icon size={26} aria-hidden /><span className="mt-3 block font-display text-lg font-bold tracking-tight">{label}</span><span className="mt-1 block leading-snug">{query}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 py-8">
              {messages.map((message, i) => message.role === 'user' ? (
                <p key={i} className="message ml-auto w-fit max-w-[85%] break-words rounded-3xl rounded-br-md bg-ink px-5 py-3.5 text-lg text-white">{message.content}</p>
              ) : (
                <div key={i} className="message max-w-[92%]">
                  <div className={`answer w-fit max-w-full break-words rounded-3xl rounded-bl-md px-5 py-4 text-lg leading-relaxed text-ink sm:px-7 sm:py-5 ${message.failed ? 'bg-rose' : 'bg-white'}`}>
                    <Markdown>{message.content}</Markdown>
                  </div>
                  {!!message.sources?.length && (
                    <ul className="mt-3 flex flex-wrap gap-2" aria-label="Policies used">
                      {message.sources.map((source) => <li key={source} className="policy flex items-center gap-2 rounded-full bg-sun px-4 py-1.5 font-semibold text-ink"><FileText size={16} aria-hidden /> {source}</li>)}
                    </ul>
                  )}
                </div>
              ))}
              {busy && <div className="message flex items-center gap-5 px-3 py-2 text-lg"><CubeLoader /> Checking the policies…</div>}
              <div ref={end} />
            </div>
          )}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void ask(input); }} className="mx-auto w-full max-w-3xl px-4 pb-5 pt-2">
          <div className="flex items-center gap-2 rounded-2xl bg-white p-2 ring-2 ring-line focus-within:ring-sea">
            <input ref={box} value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} aria-label="Your question" placeholder="Ask about leave, hours, benefits…" className="min-w-0 flex-1 bg-transparent px-4 py-3 text-lg text-ink placeholder:text-body focus:outline-none" />
            <button disabled={!input.trim() || busy} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sea text-white transition-colors hover:bg-ink disabled:opacity-40"><ArrowUp /></button>
          </div>
          <p className="mt-2 text-center text-sm">For decisions about your own leave or pay, contact HR.</p>
        </form>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  return user ? <Chat user={user} onSignOut={() => setUser(null)} /> : <SignIn onSignIn={setUser} />;
}
