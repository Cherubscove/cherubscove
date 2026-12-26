import { useEffect, useMemo, useState } from 'react';
import { Headphones, Radio, Search, Play } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useSiteSettings, getSetting } from '@/hooks/useSiteSettings';

const SM = 'https://www.seraphmedia.com.ng';
const API = `${SM}/api/v1`;

interface Track {
  slug: string;
  title: string;
  artist: string;
  type: string;
  duration: string | null;
  release_year: string | null;
  image_url: string | null;
  published_at: string;
  url: string;
  embed_url: string;
}

interface LiveChannel {
  name?: string;
  on_air?: boolean;
  url?: string;
}

const CACHE_KEY = 'sm_tracks_v2';
const CACHE_MS = 6 * 60 * 60 * 1000; // Seraphmedia asks callers to cache answers.

// Fetch every page of a search, since the API caps a page at 50.
async function fetchTracks(query: string): Promise<Track[]> {
  const out: Track[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${API}/tracks?q=${encodeURIComponent(query)}&limit=50&page=${page}`);
    if (!res.ok) throw new Error(`Seraphmedia ${res.status}`);
    const json = await res.json();
    out.push(...(json.data as Track[]));
    if (!json.next) break;
  }
  return out;
}

async function loadTracks(query: string): Promise<Track[]> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw);
      if (c.q === query && Date.now() - c.at < CACHE_MS) return c.tracks;
    }
  } catch { /* ignore bad cache */ }
  // The setting holds comma-separated search words; merge them, skipping duplicates.
  const words = query.split(',').map((w) => w.trim()).filter(Boolean);
  const lists = await Promise.all(words.map(fetchTracks));
  const bySlug = new Map<string, Track>();
  for (const t of lists.flat()) if (!bySlug.has(t.slug)) bySlug.set(t.slug, t);
  const tracks = [...bySlug.values()].sort((a, b) => b.published_at.localeCompare(a.published_at));
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ q: query, at: Date.now(), tracks })); } catch { /* full storage */ }
  return tracks;
}

const cleanTitle = (t: string) => t.replace(/\.mp3$/i, '');

function TrackCard({ track }: { track: Track }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {playing ? (
        <iframe
          src={`${track.embed_url}?theme=light`}
          title={cleanTitle(track.title)}
          width="100%"
          height={152}
          loading="lazy"
          style={{ border: 0 }}
          allow="autoplay; encrypted-media"
        />
      ) : (
        <button
          onClick={() => setPlaying(true)}
          className="w-full flex items-center gap-4 p-4 text-left hover:bg-muted/50 transition-colors"
          aria-label={`Play ${cleanTitle(track.title)}`}
        >
          {track.image_url ? (
            <img src={track.image_url} alt="" loading="lazy" className="w-16 h-16 rounded-lg object-cover shrink-0" />
          ) : (
            <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center shrink-0">
              <Headphones size={20} className="text-primary" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-sm text-foreground line-clamp-2">{cleanTitle(track.title)}</p>
            <p className="text-xs text-muted-foreground mt-1 truncate">
              {track.artist}
              {track.duration ? ` · ${track.duration}` : ''}
              {track.release_year ? ` · ${track.release_year}` : ''}
            </p>
          </div>
          <span className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Play size={16} className="ml-0.5" />
          </span>
        </button>
      )}
    </div>
  );
}

export function SeraphmediaLive() {
  const settings = useSiteSettings();
  const slug = getSetting(settings, 'seraphmedia_live_slug', 'p-4c381392d7').trim();
  const [channel, setChannel] = useState<LiveChannel | null>(null);

  useEffect(() => {
    if (!slug) { setChannel(null); return; }
    let alive = true;
    const check = () =>
      fetch(`${API}/live/${encodeURIComponent(slug)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (alive) setChannel(j ? (j.data ?? j) : null); })
        .catch(() => { if (alive) setChannel(null); });
    check();
    const id = setInterval(check, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [slug]);

  if (!slug || !channel) return null;

  return (
    <div className="mb-12 reveal">
      <div className="flex items-center gap-2 mb-4">
        <Radio size={16} className={channel.on_air ? 'text-red-500 animate-pulse' : 'text-muted-foreground'} />
        <h3 className="text-[10px] font-bold tracking-[3px] uppercase text-muted-foreground">
          {channel.on_air ? 'Live now' : 'Live audio'}
        </h3>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <iframe
          src={`${SM}/embed/live/${encodeURIComponent(slug)}?theme=light`}
          title="Live audio"
          width="100%"
          height={200}
          loading="lazy"
          style={{ border: 0 }}
          allow="autoplay; encrypted-media"
          className="rounded-2xl"
        />
        {channel.on_air && (
          <iframe
            src={`${SM}/embed/chat/${encodeURIComponent(slug)}?theme=light`}
            title="Live chat"
            width="100%"
            height={440}
            loading="lazy"
            style={{ border: 0 }}
            className="rounded-2xl"
          />
        )}
      </div>
    </div>
  );
}

export default function SeraphmediaAudio() {
  const settings = useSiteSettings();
  const query = getSetting(settings, 'seraphmedia_artist_query', 'jefal, jesse falodun');
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [error, setError] = useState(false);
  const [type, setType] = useState<'all' | 'message' | 'music'>('all');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(12);

  useEffect(() => {
    let alive = true;
    setError(false);
    loadTracks(query)
      .then((t) => { if (alive) setTracks(t); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [query]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tracks ?? []).filter((t) =>
      (type === 'all' || (type === 'music' ? t.type === 'music' : t.type !== 'music')) &&
      (!q || t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q))
    );
  }, [tracks, type, search]);

  useEffect(() => { setShown(12); }, [type, search]);

  return (
    <section className="container pt-16">
      <div className="mb-8 reveal">
        <p className="text-[10px] font-bold tracking-[3px] uppercase text-primary mb-2">Listen</p>
        <h2 className="font-display text-3xl md:text-4xl text-foreground">
          Jesse Falodun <em className="text-primary">(Jefal)</em>
        </h2>
        <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
          Sermons, ministrations and spoken word, streamed from Seraphmedia.
        </p>
      </div>

      <SeraphmediaLive />

      {error ? (
        <p className="text-sm text-muted-foreground">
          Couldn't load audio right now. <a href={`${SM}/downloads`} target="_blank" rel="noopener noreferrer" className="text-primary underline">Listen on Seraphmedia</a>.
        </p>
      ) : !tracks ? (
        <p className="text-sm text-muted-foreground">Loading audio…</p>
      ) : (
        <>
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search Jefal's audio…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 h-11 rounded-xl border-border bg-card text-sm"
              />
            </div>
            <div className="flex gap-2">
              {(['all', 'message', 'music'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setType(f)}
                  className={`px-4 py-2 rounded-full border-[1.5px] text-[10px] font-bold tracking-[2px] uppercase transition-all ${
                    type === f
                      ? 'bg-primary border-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:bg-primary hover:border-primary hover:text-primary-foreground'
                  }`}
                >
                  {f === 'all' ? 'All' : f === 'message' ? 'Messages' : 'Music & Spoken Word'}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-muted-foreground mb-4">
            {filtered.length} track{filtered.length === 1 ? '' : 's'}
          </p>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.slice(0, shown).map((t) => <TrackCard key={t.slug} track={t} />)}
          </div>

          {shown < filtered.length && (
            <div className="text-center mt-6">
              <button
                onClick={() => setShown((n) => n + 12)}
                className="px-6 py-2.5 rounded-full border-[1.5px] border-primary text-primary text-[10px] font-bold tracking-[2px] uppercase hover:bg-primary hover:text-primary-foreground transition-all"
              >
                Show more
              </button>
            </div>
          )}
        </>
      )}

      <p className="text-[11px] text-muted-foreground mt-6">
        Audio by <a href={SM} target="_blank" rel="noopener noreferrer" className="text-primary underline">Seraphmedia</a>.
      </p>
    </section>
  );
}
