// Vercel Serverless Function: admin-live
//
// Lets a signed-in admin start or end a Seraphmedia live broadcast, or delete a
// replay, without the Seraphmedia control key ever reaching the browser.
//
// Environment (set in Vercel dashboard):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — as for the other admin functions
//   SERAPHMEDIA_CONTROL_KEY — made in Seraphmedia Live studio > Your website
//   SERAPHMEDIA_LIVE_SLUG   — optional, defaults to the Cherubs Cove channel
//
// Call from the frontend:
//   POST /api/admin-live
//   Authorization: Bearer <supabase access token>
//   Body: { action: 'start', title?: string }
//       | { action: 'end' }
//       | { action: 'delete_replay', replay_id: string }

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const CONTROL_KEY = process.env.SERAPHMEDIA_CONTROL_KEY ?? '';
const SLUG = process.env.SERAPHMEDIA_LIVE_SLUG || 'p-4c381392d7';
const SUPER_ADMIN_EMAIL = 'cherubscove@gmail.com';
const SM_API = 'https://www.seraphmedia.com.ng/api/v1';

async function isAdmin(authHeader) {
  const callerClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error } = await callerClient.auth.getUser();
  if (error || !user?.email) return false;
  const email = user.email.toLowerCase();
  if (email === SUPER_ADMIN_EMAIL) return true;

  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data } = await adminClient
    .from('site_settings')
    .select('value')
    .eq('key', 'admin_users_json')
    .single();
  let list = [];
  try { list = JSON.parse(data?.value ?? '[]'); } catch { /* ignore */ }
  return list.some((a) => a?.email?.toLowerCase() === email);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'Missing Authorization header' });

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return res.status(500).json({ error: 'Server configuration error' });
    }
    if (!CONTROL_KEY) {
      return res.status(503).json({
        error: 'SERAPHMEDIA_CONTROL_KEY is not set. Create a control key in Seraphmedia Live studio > Your website and add it in Vercel.',
      });
    }
    if (!(await isAdmin(authHeader))) {
      return res.status(403).json({ error: 'Only admins can control the live broadcast.' });
    }

    const { action, title, replay_id } = req.body ?? {};
    const slug = encodeURIComponent(SLUG);
    let url;
    let init = { headers: { Authorization: `Bearer ${CONTROL_KEY}` } };

    if (action === 'start') {
      url = `${SM_API}/live/${slug}/start`;
      const body = {};
      if (typeof title === 'string' && title.trim()) body.title = title.trim().slice(0, 120);
      init = {
        method: 'POST',
        headers: { ...init.headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      };
    } else if (action === 'end') {
      url = `${SM_API}/live/${slug}/end`;
      init = { ...init, method: 'POST' };
    } else if (action === 'delete_replay') {
      if (!replay_id || typeof replay_id !== 'string') {
        return res.status(400).json({ error: 'replay_id is required' });
      }
      url = `${SM_API}/live/${slug}/replays/${encodeURIComponent(replay_id)}`;
      init = { ...init, method: 'DELETE' };
    } else {
      return res.status(400).json({ error: 'Unknown action' });
    }

    const upstream = await fetch(url, init);
    const text = await upstream.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { error: text || `Seraphmedia ${upstream.status}` }; }
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) res.setHeader('Retry-After', retryAfter);
    return res.status(upstream.status).json(json);
  } catch (err) {
    console.error('admin-live error:', err);
    return res.status(500).json({ error: String(err) });
  }
}
