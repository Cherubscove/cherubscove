// Vercel Serverless Function: live-chat
//
// Posts a visitor's message to the Cherubs Cove live chat on Seraphmedia.
// The Seraphmedia chat key stays on the server.
//
// Environment (set in Vercel dashboard):
//   SERAPHMEDIA_CHAT_KEY  — made in Seraphmedia Live studio > Your website
//   SERAPHMEDIA_LIVE_SLUG — optional, defaults to the Cherubs Cove channel
//
// Call from the frontend:
//   POST /api/live-chat
//   Body: { client_id: uuid, author: string, author_ref: string, text: string }

const CHAT_KEY = process.env.SERAPHMEDIA_CHAT_KEY ?? '';
const SLUG = process.env.SERAPHMEDIA_LIVE_SLUG || 'p-4c381392d7';
const SM_API = 'https://www.seraphmedia.com.ng/api/v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!CHAT_KEY) return res.status(503).json({ error: 'Chat is not set up yet.' });

  const { client_id, author, author_ref, text } = req.body ?? {};
  const name = typeof author === 'string' ? author.trim() : '';
  const ref = typeof author_ref === 'string' ? author_ref.trim() : '';
  const body = typeof text === 'string' ? text.trim() : '';

  if (!UUID_RE.test(String(client_id ?? ''))) return res.status(422).json({ error: 'Invalid message id' });
  if (name.length < 1 || name.length > 40) return res.status(422).json({ error: 'Name must be 1 to 40 characters' });
  if (ref.length < 1 || ref.length > 64) return res.status(422).json({ error: 'Invalid visitor id' });
  if (body.length < 1 || body.length > 500) return res.status(422).json({ error: 'Message must be 1 to 500 characters' });

  try {
    const upstream = await fetch(`${SM_API}/live/${encodeURIComponent(SLUG)}/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CHAT_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id, author: name, author_ref: ref, text: body }),
    });
    const raw = await upstream.text();
    let json;
    try { json = JSON.parse(raw); } catch { json = { error: raw || `Seraphmedia ${upstream.status}` }; }
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) res.setHeader('Retry-After', retryAfter);
    // Never pass Seraphmedia's 401 (bad key) through as-is: it is our config problem, not the visitor's.
    if (upstream.status === 401) return res.status(503).json({ error: 'Chat is temporarily unavailable.' });
    return res.status(upstream.status).json(json);
  } catch (err) {
    console.error('live-chat error:', err);
    return res.status(503).json({ error: 'Chat is temporarily unavailable.' });
  }
}
