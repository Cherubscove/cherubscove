import { useEffect, useRef, useState } from 'react';
import { Send, Pin, MessageCircle } from 'lucide-react';

const SM_API = 'https://www.seraphmedia.com.ng/api/v1';

interface ChatMessage {
  id: string | number;
  author: string;
  is_host?: boolean;
  body: string;
  at: string;
}

const NAME_KEY = 'cc_chat_name';
const REF_KEY = 'cc_chat_ref';

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

// A random id per browser: the host mutes by it, so it must never be an email or phone.
function visitorRef() {
  let ref = localStorage.getItem(REF_KEY);
  if (!ref) { ref = uuid(); localStorage.setItem(REF_KEY, ref); }
  return ref;
}

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });

interface Props {
  slug: string;
  onAir: boolean;
  /** Admin panel styling and a default name. */
  variant?: 'site' | 'admin';
  defaultName?: string;
  height?: number;
}

export default function LiveChatBox({ slug, onAir, variant = 'site', defaultName = '', height = 440 }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pinned, setPinned] = useState<ChatMessage | null>(null);
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) || defaultName);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  const admin = variant === 'admin';
  const c = admin
    ? { box: 'border-[#2A2520] bg-[#1A1814]', text: 'text-white', muted: 'text-[#6B5E50]', input: 'border-[#2A2520] bg-[#0F0D0A] text-white placeholder:text-[#6B5E50]', bubble: 'bg-[#0F0D0A]' }
    : { box: 'border-border bg-card', text: 'text-foreground', muted: 'text-muted-foreground', input: 'border-input bg-background text-foreground placeholder:text-muted-foreground', bubble: 'bg-muted/60' };

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`${SM_API}/live/${encodeURIComponent(slug)}/chat`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!alive || !j) return;
          const list: ChatMessage[] = [...(j.data ?? [])].sort((a, b) => a.at.localeCompare(b.at));
          setMessages(list);
          setPinned(j.pinned && j.pinned.body ? j.pinned : null);
        })
        .catch(() => {});
    load();
    const id = setInterval(load, onAir ? 5_000 : 30_000);
    return () => { alive = false; clearInterval(id); };
  }, [slug, onAir]);

  // Keep the newest message in view unless the reader has scrolled up.
  useEffect(() => {
    const el = listRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const author = name.trim();
    const body = text.trim();
    if (!author) { setError('Please enter your name.'); return; }
    if (!body) return;
    setSending(true);
    setError('');
    localStorage.setItem(NAME_KEY, author);
    const payload = { client_id: uuid(), author, author_ref: visitorRef(), text: body };
    try {
      // One retry with the same client_id is safe: Seraphmedia never posts it twice.
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch('/api/live-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const { data } = await res.json();
          setText('');
          atBottom.current = true;
          setMessages((m) => [...m, { id: data.id, author: data.author, body: data.text, at: data.created_at }]);
          return;
        }
        const j = await res.json().catch(() => ({}));
        if (res.status === 503 && attempt === 0) continue;
        if (res.status === 403) setError('You have been muted by the host.');
        else if (res.status === 409) setError('Chat opens when we go live.');
        else if (res.status === 429) setError(`Slow down a little. Try again in ${res.headers.get('Retry-After') ?? 'a few'} seconds.`);
        else setError(j?.error ?? 'Message not sent. Please try again.');
        return;
      }
    } catch {
      setError('Message not sent. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`rounded-2xl border ${c.box} flex flex-col overflow-hidden`} style={{ height }}>
      <div className={`flex items-center gap-2 px-4 py-3 border-b ${admin ? 'border-[#2A2520]' : 'border-border'}`}>
        <MessageCircle size={15} className="text-primary" />
        <span className={`text-sm font-semibold ${c.text}`}>Live chat</span>
      </div>

      {pinned && (
        <div className={`flex gap-2 px-4 py-2 text-xs border-b ${admin ? 'border-[#2A2520]' : 'border-border'} ${c.text}`}>
          <Pin size={12} className="text-primary shrink-0 mt-0.5" />
          <span><strong>{pinned.author}:</strong> {pinned.body}</span>
        </div>
      )}

      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="flex-1 overflow-y-auto px-4 py-3 space-y-2"
      >
        {messages.length === 0 ? (
          <p className={`text-xs text-center mt-8 ${c.muted}`}>
            {onAir ? 'No messages yet. Say hello!' : 'The chat opens when we go live.'}
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`rounded-lg px-3 py-2 ${c.bubble}`}>
              <div className="flex items-baseline gap-2">
                <span className={`text-xs font-semibold ${m.is_host ? 'text-primary' : c.text}`}>
                  {m.author}{m.is_host ? ' · Host' : ''}
                </span>
                <span className={`text-[10px] ${c.muted}`}>{fmtTime(m.at)}</span>
              </div>
              <p className={`text-sm break-words whitespace-pre-wrap ${c.text}`}>{m.body}</p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={send} className={`border-t ${admin ? 'border-[#2A2520]' : 'border-border'} p-3 space-y-2`}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="Your name"
          disabled={!onAir}
          className={`w-full h-9 rounded-lg border px-3 text-sm disabled:opacity-50 ${c.input}`}
        />
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder={onAir ? 'Write a message…' : 'Chat opens when we go live'}
            disabled={!onAir || sending}
            className={`flex-1 h-9 rounded-lg border px-3 text-sm disabled:opacity-50 ${c.input}`}
          />
          <button
            type="submit"
            disabled={!onAir || sending || !text.trim()}
            className="h-9 w-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40"
            aria-label="Send"
          >
            <Send size={15} />
          </button>
        </div>
        {error && <p className="text-xs text-red-500">{error}</p>}
      </form>
    </div>
  );
}
