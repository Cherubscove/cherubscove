import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radio, ArrowRight, Users } from 'lucide-react';
import { useSiteSettings, getSetting } from '@/hooks/useSiteSettings';
import { useTheme } from '@/hooks/useTheme';

const SM = 'https://www.seraphmedia.com.ng';
const API = `${SM}/api/v1`;
export const DEFAULT_LIVE_SLUG = 'p-4c381392d7';

export interface LiveChannel {
  slug: string;
  name?: string;
  title?: string | null;
  on_air?: boolean;
  listeners?: number;
  live_since?: string | null;
  last_live_at?: string | null;
  url?: string;
  replays_rss_url?: string;
}

interface Replay {
  id?: string;
  broadcast_id?: string;
  title?: string | null;
  date?: string;
  started_at?: string;
  length?: string | number;
  duration?: string | number;
  audio_url?: string;
  audio?: string;
}

export function useLiveSlug() {
  const settings = useSiteSettings();
  return getSetting(settings, 'seraphmedia_live_slug', DEFAULT_LIVE_SLUG).trim();
}

/** Polls the Seraphmedia live channel so on-air status stays current. */
export function useLiveChannel(intervalMs = 60_000) {
  const slug = useLiveSlug();
  const [channel, setChannel] = useState<LiveChannel | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = () =>
      fetch(`${API}/live/${encodeURIComponent(slug)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (alive) setChannel(j?.data ?? null); })
        .catch(() => { /* keep last known state */ })
        .finally(() => { if (alive) setLoaded(true); });
    check();
    const id = setInterval(check, intervalMs);
    return () => { alive = false; clearInterval(id); };
  }, [slug, intervalMs]);

  return { slug, channel, loaded };
}

function useEmbedTheme() {
  const { isDark } = useTheme();
  return isDark ? '' : '?theme=light';
}

export function LivePlayer({ slug }: { slug: string }) {
  const theme = useEmbedTheme();
  return (
    <iframe
      key={theme}
      src={`${SM}/embed/live/${encodeURIComponent(slug)}${theme}`}
      title="Cherubs Cove live audio"
      width="100%"
      height={200}
      loading="lazy"
      style={{ border: 0 }}
      allow="autoplay; encrypted-media"
      className="rounded-2xl"
    />
  );
}

export function LiveChat({ slug }: { slug: string }) {
  const theme = useEmbedTheme();
  return (
    <iframe
      key={theme}
      src={`${SM}/embed/chat/${encodeURIComponent(slug)}${theme}`}
      title="Cherubs Cove live chat"
      width="100%"
      height={440}
      loading="lazy"
      style={{ border: 0 }}
      className="rounded-2xl"
    />
  );
}

export function OnAirBadge({ channel }: { channel: LiveChannel | null }) {
  const onAir = !!channel?.on_air;
  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold tracking-[2px] uppercase ${
        onAir ? 'bg-red-500/15 text-red-500' : 'bg-muted text-muted-foreground'
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${onAir ? 'bg-red-500 animate-pulse' : 'bg-muted-foreground/50'}`} />
      {onAir ? 'Live now' : 'Off air'}
      {onAir && typeof channel?.listeners === 'number' && (
        <span className="inline-flex items-center gap-1 font-medium normal-case tracking-normal">
          · <Users size={11} /> {channel.listeners}
        </span>
      )}
    </span>
  );
}

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '';

const fmtLength = (v?: string | number) => {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  const m = Math.floor(v / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`;
};

export function LiveReplays({ slug }: { slug: string }) {
  const [replays, setReplays] = useState<Replay[] | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    fetch(`${API}/live/${encodeURIComponent(slug)}/replays`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!alive) return; setReplays(j?.data ?? []); setNote(j?.note ?? ''); })
      .catch(() => { if (alive) setReplays([]); });
    return () => { alive = false; };
  }, [slug]);

  if (!replays) return <p className="text-sm text-muted-foreground">Loading replays…</p>;
  if (replays.length === 0)
    return <p className="text-sm text-muted-foreground">No recent replays. Past broadcasts appear here for a few days after they end.</p>;

  return (
    <div className="space-y-4">
      {replays.map((r, i) => {
        const src = r.audio_url ?? r.audio;
        return (
          <div key={r.id ?? r.broadcast_id ?? i} className="rounded-2xl border border-border bg-card p-4">
            <p className="font-semibold text-sm text-foreground">{r.title || 'Live broadcast'}</p>
            <p className="text-xs text-muted-foreground mt-1 mb-3">
              {fmtDate(r.date ?? r.started_at)}
              {fmtLength(r.length ?? r.duration) ? ` · ${fmtLength(r.length ?? r.duration)}` : ''}
            </p>
            {src && <audio controls preload="none" src={src} className="w-full" />}
          </div>
        );
      })}
      {note && <p className="text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Homepage section: live player with a link to the full Live page. */
export function LiveHomeSection() {
  const { slug, channel } = useLiveChannel();
  const onAir = !!channel?.on_air;

  return (
    <section className="py-20 px-6">
      <div className="max-w-[1160px] mx-auto grid gap-10 lg:grid-cols-2 items-center">
        <div>
          <div className="inline-flex items-center gap-2.5 text-[10px] font-bold tracking-[5px] uppercase text-primary mb-5">
            <Radio size={14} />
            Cherubs Cove Live
          </div>
          <h2 className="font-heading text-[clamp(32px,4.5vw,52px)] font-normal leading-[1.1] mb-4 text-foreground">
            {onAir ? <>We're <em className="text-primary italic">live</em> right now</> : <>Listen <em className="text-primary italic">live</em> with us</>}
          </h2>
          <p className="text-muted-foreground leading-relaxed mb-6 max-w-[480px]">
            {onAir && channel?.title
              ? `Now on air: ${channel.title}. Tune in and join the conversation in the live chat.`
              : 'Prayer, teaching and worship broadcast live. Tune in when we go on air and join the chat.'}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/live" className="btn-solid-custom inline-flex items-center gap-2 text-[10.5px] tracking-[2px]">
              {onAir ? 'Join the broadcast' : 'Go to Live'} <ArrowRight size={14} />
            </Link>
            <OnAirBadge channel={channel} />
          </div>
        </div>
        <div>
          <LivePlayer slug={slug} />
        </div>
      </div>
    </section>
  );
}
