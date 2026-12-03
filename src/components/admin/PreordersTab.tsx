import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, ExternalLink, Loader2, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AUDIT_ACTIONS, logAuditAction } from '@/lib/auditLogger';
import { books } from '@/lib/books';

const STATUSES = ['pending', 'paid', 'fulfilled', 'cancelled'] as const;
type Status = (typeof STATUSES)[number];

interface Preorder {
  id: number;
  book_slug: string;
  full_name: string;
  email: string;
  phone: string;
  quantity: number;
  format: string | null;
  unit_price_naira: number | null;
  amount_naira: number | null;
  delivery_method: 'delivery' | 'pickup';
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  notes: string | null;
  payment_proof_path: string;
  status: Status;
  created_at: string;
}

const STATUS_STYLE: Record<Status, string> = {
  pending: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  paid: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  fulfilled: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  cancelled: 'bg-red-500/15 text-red-400 border-red-500/30',
};

const naira = (n: number | null | undefined) => (n == null ? '—' : `₦${n.toLocaleString('en-NG')}`);
const bookTitle = (slug: string) => books.find((b) => b.slug === slug)?.title ?? slug;
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function PreordersTab({ adminEmail }: { adminEmail: string }) {
  const [rows, setRows] = useState<Preorder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all');
  const [bookFilter, setBookFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('book_preorders').select('*').order('created_at', { ascending: false });
    if (error) toast.error(`Could not load pre-orders: ${error.message}`);
    else setRows((data ?? []) as Preorder[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) =>
      (statusFilter === 'all' || r.status === statusFilter) &&
      (bookFilter === 'all' || r.book_slug === bookFilter) &&
      (!q || [r.full_name, r.email, r.phone, r.city, r.state].some((v) => v?.toLowerCase().includes(q))));
  }, [rows, statusFilter, bookFilter, query]);

  const stats = useMemo(() => {
    const live = rows.filter((r) => r.status !== 'cancelled');
    return {
      orders: live.length,
      copies: live.reduce((n, r) => n + r.quantity, 0),
      pending: rows.filter((r) => r.status === 'pending').length,
      confirmed: rows
        .filter((r) => r.status === 'paid' || r.status === 'fulfilled')
        .reduce((n, r) => n + (r.amount_naira ?? 0), 0),
    };
  }, [rows]);

  const viewReceipt = async (r: Preorder) => {
    // Open the tab first so pop-up blockers allow it, then point it at the signed URL.
    const win = window.open('', '_blank');
    const { data, error } = await supabase.storage.from('preorder-receipts').createSignedUrl(r.payment_proof_path, 300);
    if (error || !data) {
      win?.close();
      toast.error('Could not open the receipt.');
      return;
    }
    if (win) win.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  };

  const setStatus = async (r: Preorder, status: Status) => {
    if (status === r.status) return;
    setBusyId(r.id);
    const { error } = await supabase.from('book_preorders').update({ status }).eq('id', r.id);
    setBusyId(null);
    if (error) {
      toast.error(`Could not update: ${error.message}`);
      return;
    }
    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, status } : x)));
    toast.success(`Marked ${r.full_name} as ${status}.`);
    void logAuditAction(adminEmail, AUDIT_ACTIONS.PREORDER_STATUS_UPDATED, 'book_preorders', String(r.id), {
      from: r.status, to: status, name: r.full_name, book: r.book_slug,
    });
  };

  const exportCSV = () => {
    if (!filtered.length) { toast.error('No pre-orders to export.'); return; }
    const headers = ['Date', 'Book', 'Name', 'Email', 'Phone', 'Copies', 'Amount (NGN)', 'Delivery', 'Address', 'City', 'State', 'Notes', 'Status'];
    const data = filtered.map((r) => [
      new Date(r.created_at).toISOString(), bookTitle(r.book_slug), r.full_name, r.email, r.phone, r.quantity,
      r.amount_naira ?? '', r.delivery_method, r.address ?? '', r.city ?? '', r.state ?? '', r.notes ?? '', r.status,
    ]);
    const esc = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers, ...data].map((line) => line.map(esc).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `book-preorders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exported.');
  };

  const selectCls = 'h-9 rounded-md border border-[#2A2520] bg-[#0F0D0A] px-2 text-sm text-[#B5A898]';

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-semibold">Book Pre-orders</h2>
          <p className="text-sm text-[#6B5E50]">Check each receipt against the bank account, then mark it paid. Mark it fulfilled once the book is delivered or picked up.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={load} variant="outline" className="border-[#2A2520] text-[#B5A898] hover:bg-[#1A1814]" title="Refresh"><RefreshCw size={14} /></Button>
          <Button onClick={exportCSV} variant="outline" className="border-[#E8620A]/60 text-[#E8620A] hover:bg-[#E8620A]/10"><Download size={14} className="mr-1" /> Export CSV</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Orders', stats.orders.toLocaleString()],
          ['Copies', stats.copies.toLocaleString()],
          ['Awaiting check', stats.pending.toLocaleString()],
          ['Confirmed payments', naira(stats.confirmed)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[#2A2520] bg-[#1A1814] p-4">
            <p className="text-[11px] uppercase tracking-wider text-[#6B5E50]">{label}</p>
            <p className="mt-1 text-xl font-semibold text-white tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B5E50]" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, phone, city…"
            className="pl-8 bg-[#0F0D0A] border-[#2A2520]" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as Status | 'all')} className={selectCls} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        {books.length > 1 && (
          <select value={bookFilter} onChange={(e) => setBookFilter(e.target.value)} className={selectCls} aria-label="Filter by book">
            <option value="all">All books</option>
            {books.map((b) => <option key={b.slug} value={b.slug}>{b.title}</option>)}
          </select>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12 text-[#6B5E50]"><Loader2 className="animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-[#6B5E50]">
          <BookOpen className="mx-auto mb-2" size={28} />
          {rows.length ? 'No pre-orders match.' : 'No pre-orders yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div key={r.id} className="rounded-xl border border-[#2A2520] bg-[#1A1814] p-4 grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-center">
              <div className="min-w-0">
                <p className="font-medium text-white truncate">{r.full_name}</p>
                <p className="text-xs text-[#B5A898] truncate">
                  <a href={`mailto:${r.email}`} className="hover:text-[#E8620A]">{r.email}</a> ·{' '}
                  <a href={`https://wa.me/${r.phone.replace(/\D/g, '').replace(/^0/, '234')}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#E8620A]">{r.phone}</a>
                </p>
                <p className="text-[11px] text-[#6B5E50] mt-0.5">{fmtDate(r.created_at)}{books.length > 1 && ` · ${bookTitle(r.book_slug)}`}</p>
              </div>
              <div className="text-sm">
                <p className="text-white">{r.quantity} {r.quantity === 1 ? 'copy' : 'copies'} · <span className="tabular-nums">{naira(r.amount_naira)}</span></p>
                <p className="text-xs text-[#6B5E50]">
                  {r.delivery_method === 'pickup' ? 'Pick up at event' : [r.address, r.city, r.state].filter(Boolean).join(', ')}
                </p>
                {r.notes && <p className="text-xs text-[#B5A898] mt-1 italic line-clamp-2" title={r.notes}>“{r.notes}”</p>}
              </div>
              <div>
                <button onClick={() => viewReceipt(r)} className="inline-flex items-center gap-1.5 text-sm text-[#E8620A] hover:underline">
                  <ExternalLink size={13} /> View receipt
                </button>
              </div>
              <div className="flex items-center gap-2">
                {busyId === r.id && <Loader2 size={14} className="animate-spin text-[#6B5E50]" />}
                <select value={r.status} disabled={busyId === r.id} onChange={(e) => setStatus(r, e.target.value as Status)}
                  aria-label={`Status for ${r.full_name}`}
                  className={`h-8 rounded-full border px-3 text-xs font-medium capitalize ${STATUS_STYLE[r.status]}`}>
                  {STATUSES.map((s) => <option key={s} value={s} className="bg-[#1A1814] text-white">{s}</option>)}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
