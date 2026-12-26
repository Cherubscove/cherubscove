import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Radio, Square, Trash2, ExternalLink } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { useLiveChannel, OnAirBadge } from '@/components/SeraphmediaLive';
import LiveChatBox from '@/components/LiveChatBox';

const SM_API = 'https://www.seraphmedia.com.ng/api/v1';

interface Replay {
  id?: string;
  broadcast_id?: string;
  title?: string | null;
  date?: string;
  started_at?: string;
}

const STATE_LABELS: Record<string, string> = {
  ready: 'Ready: press Start in the studio to go on air',
  connecting: 'Connecting…',
  live: 'On air',
  reconnecting: 'Reconnecting…',
  ended: 'Broadcast ended',
  moved: 'The studio was opened somewhere else',
  error: 'Studio error',
};

async function callLive(body: Record<string, unknown>) {
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new Error('Your session could not be verified. Please sign out and sign in again.');
  const res = await fetch('/api/admin-live', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = data?.reason ? ` (${data.reason})` : '';
    throw new Error((data?.error ?? `Request failed (${res.status})`) + reason);
  }
  return data;
}

export default function AdminLive() {
  const { slug, channel } = useLiveChannel(10_000);
  const onAir = !!channel?.on_air;
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [studioUrl, setStudioUrl] = useState<string | null>(null);
  const [studioState, setStudioState] = useState<string | null>(null);
  const [replays, setReplays] = useState<Replay[]>([]);

  // The studio carries the microphone audio: leaving or refreshing this page ends
  // the broadcast, and its link works only once. Ask before the page closes.
  const studioOpen = !!studioUrl && studioState !== 'ended' && studioState !== 'moved';
  useEffect(() => {
    if (!studioOpen) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [studioOpen]);

  // The studio frame reports its state with postMessage.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!String(e.origin).includes('seraphmedia.com.ng')) return;
      const d = e.data;
      if (d && d.source === 'seraphmedia-studio' && typeof d.state === 'string') {
        setStudioState(d.state);
        if (d.state === 'ended') loadReplays();
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadReplays = () =>
    fetch(`${SM_API}/live/${encodeURIComponent(slug)}/replays`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setReplays(j?.data ?? []))
      .catch(() => {});

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadReplays(); }, [slug]);

  const goLive = async () => {
    setBusy(true);
    try {
      const { data } = await callLive({ action: 'start', title });
      setStudioUrl(data.studio_url);
      setStudioState(null);
      toast.success('Studio ready. Allow the microphone, then press Start.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const endLive = async () => {
    if (!confirm('End the broadcast for everyone?')) return;
    setBusy(true);
    try {
      await callLive({ action: 'end' });
      toast.success('Ending the broadcast…');
      setStudioUrl(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const deleteReplay = async (id: string) => {
    if (!confirm('Delete this replay and its chat? This cannot be undone.')) return;
    try {
      await callLive({ action: 'delete_replay', replay_id: id });
      setReplays((rs) => rs.filter((r) => (r.id ?? r.broadcast_id) !== id));
      toast.success('Replay deleted');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#2A2520] bg-[#1A1814] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-white flex items-center gap-2"><Radio size={16} className="text-[#E8620A]" /> Live broadcast</h2>
          <OnAirBadge channel={channel} />
        </div>

        {onAir && channel?.title && <p className="text-sm text-[#B5A898] mb-4">Now on air: {channel.title}</p>}

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="Broadcast title (optional), e.g. Friday Prayer Night"
            className="flex-1 h-10 rounded-lg border border-[#2A2520] bg-[#0F0D0A] px-3 text-sm text-white placeholder:text-[#6B5E50]"
          />
          <button
            onClick={goLive}
            disabled={busy || onAir}
            className="h-10 px-5 rounded-lg bg-[#E8620A] text-white text-sm font-semibold disabled:opacity-50"
          >
            Go live
          </button>
          <button
            onClick={endLive}
            disabled={busy || !onAir}
            className="h-10 px-5 rounded-lg border border-red-500/50 text-red-400 text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2"
          >
            <Square size={14} /> End broadcast
          </button>
        </div>
        {onAir && !studioUrl && (
          <p className="text-xs text-amber-400 mt-3">
            The broadcast is running from another window or device. You can still end it here.
          </p>
        )}
        <p className="text-[11px] text-[#6B5E50] mt-3">
          "Go live" opens the Seraphmedia studio below. Nothing goes on air until you press Start inside it. The studio link works once and expires after 15 minutes.
        </p>
      </div>

      {studioUrl && (
        <div className="rounded-xl border border-[#2A2520] bg-[#1A1814] p-5">
          <p className="text-xs text-amber-400 mb-3">
            Keep this page open while you're live. Refreshing, closing or leaving it ends the broadcast.
          </p>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white">Studio</h3>
            {studioState && <span className="text-xs text-[#B5A898]">{STATE_LABELS[studioState] ?? studioState}</span>}
          </div>
          <iframe
            src={studioUrl}
            title="Seraphmedia live studio"
            width="100%"
            height={520}
            style={{ border: 0 }}
            allow="microphone; autoplay; encrypted-media"
            className="rounded-lg bg-black"
          />
          <a href={studioUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[#E8620A] mt-2">
            <ExternalLink size={12} /> Open the studio in a new tab instead
          </a>
        </div>
      )}

      <LiveChatBox slug={slug} onAir={onAir} variant="admin" defaultName="Cherubs Cove" height={460} />

      <div className="rounded-xl border border-[#2A2520] bg-[#1A1814] p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Recent replays</h3>
        {replays.length === 0 ? (
          <p className="text-xs text-[#6B5E50]">No replays. Broadcasts stay here for 3 days after they end.</p>
        ) : (
          <ul className="space-y-2">
            {replays.map((r) => {
              const id = r.id ?? r.broadcast_id ?? '';
              const when = r.date ?? r.started_at;
              return (
                <li key={id} className="flex items-center justify-between gap-3 rounded-lg bg-[#0F0D0A] border border-[#2A2520] px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">{r.title || 'Live broadcast'}</p>
                    {when && <p className="text-[11px] text-[#6B5E50]">{new Date(when).toLocaleString('en-NG')}</p>}
                  </div>
                  {id && (
                    <button onClick={() => deleteReplay(id)} className="text-red-400 hover:text-red-300" aria-label="Delete replay">
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
