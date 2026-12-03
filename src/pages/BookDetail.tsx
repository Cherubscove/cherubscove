import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Copy, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseClient';
import { useScrollReveal } from '@/hooks/useScrollReveal';
import SEO, { breadcrumbJsonLd } from '@/components/SEO';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ScrollToTop from '@/components/ScrollToTop';
import BookCover from '@/components/books/BookCover';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { effectiveStatus, getBook, statusLabel, takesOrders, type Book } from '@/lib/books';
import NotFound from './NotFound';

// Fallback when a book has no account of its own.
const DEFAULT_BANK = { bank: 'Ecobank', accountName: 'Cherubs Cove', accountNumber: '0250139663' };
const SITE_URL = 'https://cherubscove.net';
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

const emptyForm = {
  full_name: '', email: '', phone: '', quantity: 1, format: '',
  delivery_method: 'delivery' as 'delivery' | 'pickup',
  address: '', city: '', state: '', country: 'Nigeria', notes: '',
};

function Countdown({ to }: { to: string }) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, target - now);
  if (!left) return null;
  const parts = [
    ['Days', Math.floor(left / 86_400_000)],
    ['Hrs', Math.floor(left / 3_600_000) % 24],
    ['Min', Math.floor(left / 60_000) % 60],
    ['Sec', Math.floor(left / 1000) % 60],
  ] as const;
  return (
    <div className="flex gap-3" aria-label="Time until release">
      {parts.map(([label, n]) => (
        <div key={label} className="min-w-[64px] rounded-lg border border-border bg-card px-3 py-2 text-center">
          <div className="font-heading text-2xl tabular-nums text-foreground">{String(n).padStart(2, '0')}</div>
          <div className="text-[10px] uppercase tracking-[2px] text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  );
}

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

function BankDetails({ account }: { account: NonNullable<Book['bank']> }) {
  const rows = { Bank: account.bank, 'Account name': account.accountName, 'Account number': account.accountNumber };
  return (
    <dl className="rounded-lg border border-border divide-y divide-border">
      {Object.entries(rows).map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="flex items-center gap-2 font-medium text-foreground">
            {v}
            {k === 'Account number' && (
              <button type="button" aria-label="Copy account number" className="text-primary hover:text-primary/80"
                onClick={() => navigator.clipboard.writeText(v).then(() => toast.success('Account number copied'), () => {})}>
                <Copy size={14} />
              </button>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function OrderForm({ book, preorder }: { book: Book; preorder: boolean }) {
  const [form, setForm] = useState({ ...emptyForm, format: book.formats[0] ?? '' });
  const [receipt, setReceipt] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const total = book.priceNaira ? book.priceNaira * form.quantity : undefined;

  const pickReceipt = (file: File | undefined) => {
    if (!file) return setReceipt(null);
    if (!RECEIPT_TYPES.includes(file.type)) {
      toast.error('Upload a photo, screenshot or PDF of your receipt.');
      return setReceipt(null);
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      toast.error('That file is over 5 MB. Please upload a smaller one.');
      return setReceipt(null);
    }
    setReceipt(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.delivery_method === 'delivery' && (!form.address.trim() || !form.city.trim() || !form.state.trim())) {
      toast.error('Please enter your delivery address, city and state.');
      return;
    }
    if (!receipt) {
      toast.error('Please upload your proof of payment.');
      return;
    }
    setSubmitting(true);
    try {
      const ext = receipt.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `${book.slug}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('preorder-receipts')
        .upload(path, receipt, { contentType: receipt.type, upsert: false });
      if (upErr) throw upErr;

      const isDelivery = form.delivery_method === 'delivery';
      const { error } = await supabase.from('book_preorders').insert({
        book_slug: book.slug,
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        quantity: form.quantity,
        format: form.format || null,
        unit_price_naira: book.priceNaira ?? null,
        amount_naira: total ?? null,
        delivery_method: form.delivery_method,
        address: isDelivery ? form.address.trim() : null,
        city: isDelivery ? form.city.trim() : null,
        state: isDelivery ? form.state.trim() : null,
        country: form.country,
        notes: form.notes.trim() || null,
        payment_proof_path: path,
      });
      if (error) throw error;
      setDone(true);

      // Fire-and-forget: email the admin (ADMIN_NOTIFY_EMAIL) and a copy to the buyer.
      // Never blocks or fails the pre-order. The receipt is attached to the admin email only.
      supabase.functions.invoke('send-form-email', {
        body: {
          formType: 'book pre-order',
          eventTitle: `${book.title} (${form.quantity} ${form.quantity === 1 ? 'copy' : 'copies'})`,
          receiptPath: path,
          submitterEmail: form.email.trim().toLowerCase(),
          submitterName: form.full_name.trim(),
          fields: [
            { label: 'Book', value: book.title },
            { label: 'Full Name', value: form.full_name.trim() },
            { label: 'Email', value: form.email.trim().toLowerCase() },
            { label: 'Phone', value: form.phone.trim() },
            { label: 'Copies', value: String(form.quantity) },
            ...(total ? [{ label: 'Amount', value: naira(total) }] : []),
            {
              label: 'Delivery',
              value: isDelivery
                ? [form.address, form.city, form.state].map((v) => v.trim()).filter(Boolean).join(', ')
                : 'Pick up',
            },
            ...(form.notes.trim() ? [{ label: 'Notes', value: form.notes.trim() }] : []),
            { label: 'Status', value: 'Payment receipt received, awaiting confirmation' },
          ],
        },
      }).catch(() => {});
    } catch {
      toast.error(`Your ${preorder ? 'pre-order' : 'order'} could not be sent. Please try again.`);
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <CheckCircle2 size={40} className="mx-auto text-primary mb-4" />
        <h3 className="font-heading text-2xl mb-2 text-foreground">{preorder ? 'Pre-order received' : 'Order received'}</h3>
        <p className="body-text">
          Thank you, {form.full_name.trim().split(' ')[0]}. We’ll confirm your payment and reach you on{' '}
          {form.phone} or {form.email} about your {form.quantity > 1 ? `${form.quantity} copies` : 'copy'}.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-6 md:p-8 space-y-6">
      <div>
        <h3 className="font-heading text-2xl text-foreground">{preorder ? 'Pre-order your copy' : 'Order your copy'}</h3>
        <p className="text-sm text-muted-foreground mt-1">
          {book.formats.join(', ')}{book.priceNaira && <> · {naira(book.priceNaira)} per copy</>}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2 space-y-1.5">
          <Label htmlFor="full_name">Full name</Label>
          <Input id="full_name" required autoComplete="name" value={form.full_name} onChange={(e) => set('full_name', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone (WhatsApp)</Label>
          <Input id="phone" type="tel" required autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quantity">Copies</Label>
          <Input id="quantity" type="number" min={1} max={500} required value={form.quantity}
            onChange={(e) => set('quantity', Math.min(500, Math.max(1, Number(e.target.value) || 1)))} />
        </div>
        {book.formats.length > 1 && (
          <div className="space-y-1.5">
            <Label htmlFor="format">Format</Label>
            <select id="format" value={form.format} onChange={(e) => set('format', e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              {book.formats.map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium mb-2">How should we get it to you?</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {(['delivery', 'pickup'] as const).map((m) => (
            <label key={m} className="flex items-center gap-2 cursor-pointer">
              <input type="radio" name="delivery_method" checked={form.delivery_method === m} onChange={() => set('delivery_method', m)} className="accent-primary" />
              {m === 'delivery' ? 'Deliver to me' : 'Pick up'}
            </label>
          ))}
        </div>
      </fieldset>

      {form.delivery_method === 'delivery' && (
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="address">Delivery address</Label>
            <Input id="address" required autoComplete="street-address" value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="city">City</Label>
            <Input id="city" required autoComplete="address-level2" value={form.city} onChange={(e) => set('city', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="state">State</Label>
            <Input id="state" required autoComplete="address-level1" value={form.state} onChange={(e) => set('state', e.target.value)} />
          </div>
          <p className="sm:col-span-2 text-xs text-muted-foreground">Delivery fees, if any, will be confirmed with you directly.</p>
        </div>
      )}

      <div className="space-y-3 rounded-xl bg-muted/40 p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm font-medium text-foreground">Amount to pay</span>
          <span className="font-heading text-2xl text-primary">{total ? naira(total) : '—'}</span>
        </div>
        <p className="text-xs text-muted-foreground">Transfer the amount to the account below, then upload your receipt.</p>
        <BankDetails account={book.bank ?? DEFAULT_BANK} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="receipt">Proof of payment</Label>
        <label htmlFor="receipt"
          className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input px-4 py-4 text-sm hover:border-primary transition-colors">
          <Upload size={18} className="text-primary shrink-0" />
          <span className={receipt ? 'text-foreground truncate' : 'text-muted-foreground'}>
            {receipt ? receipt.name : 'Upload a screenshot, photo or PDF of your transfer (max 5 MB)'}
          </span>
        </label>
        <input id="receipt" type="file" required accept={RECEIPT_TYPES.join(',')} className="sr-only"
          onChange={(e) => pickReceipt(e.target.files?.[0])} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="notes">Anything else? (optional)</Label>
        <Textarea id="notes" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
      </div>

      <button type="submit" disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors">
        {submitting && <Loader2 size={16} className="animate-spin" />}
        {submitting ? 'Sending…' : preorder ? 'Place pre-order' : 'Place order'}
      </button>
    </form>
  );
}

export default function BookDetailPage() {
  const { slug = '' } = useParams();
  const ref = useScrollReveal();
  const book = getBook(slug);
  const [now, setNow] = useState(Date.now());

  // Flip from pre-order to available at the release time, even if the page is open.
  useEffect(() => {
    if (!book?.releaseDate) return;
    const wait = new Date(book.releaseDate).getTime() - Date.now();
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const id = setTimeout(() => setNow(Date.now()), wait + 500);
    return () => clearTimeout(id);
  }, [book?.releaseDate]);

  if (!book) return <NotFound />;
  const status = effectiveStatus(book, now);
  const preorder = status === 'preorder';

  const release = book.releaseDate
    ? new Date(book.releaseDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' })
    : undefined;

  return (
    <>
      <SEO
        title={`${book.title} by Jesse Falodun — ${preorder ? 'Pre-order' : takesOrders(status) ? 'Order' : 'Get'} Your Copy`}
        description={book.seoDescription ?? book.tagline}
        path={`/books/${book.slug}`}
        image={`${SITE_URL}${book.shareImage ?? book.cover ?? ''}`}
        imageAlt={`${book.title} by Jesse Falodun — book cover`}
        {...(book.shareImage && { imageWidth: 1200, imageHeight: 630 })}
        type="book"
        ogProperties={{
          'book:author': `${SITE_URL}/about-jesse`,
          ...(book.releaseDate && { 'book:release_date': book.releaseDate }),
          'book:tag': 'Christian living',
        }}
        jsonLd={[
          breadcrumbJsonLd([
            { name: 'Home', url: '/' },
            { name: 'Books', url: '/books' },
            { name: book.title, url: `/books/${book.slug}` },
          ]),
          {
            '@context': 'https://schema.org',
            '@type': 'Book',
            name: book.title,
            ...(book.subtitle && { alternativeHeadline: book.subtitle }),
            description: book.description.join(' '),
            url: `${SITE_URL}/books/${book.slug}`,
            inLanguage: 'en',
            author: { '@type': 'Person', name: 'Jesse Falodun', url: `${SITE_URL}/about-jesse` },
            ...(book.foreword && { contributor: { '@type': 'Person', name: book.foreword, roleName: 'Foreword' } }),
            ...(book.publisher && { publisher: { '@type': 'Organization', name: book.publisher } }),
            ...((book.shareImage || book.cover) && { image: `${SITE_URL}${book.shareImage ?? book.cover}` }),
            ...(book.releaseDate && { datePublished: book.releaseDate.slice(0, 10) }),
            ...(book.priceNaira && takesOrders(status) && {
              offers: {
                '@type': 'Offer',
                price: book.priceNaira,
                priceCurrency: 'NGN',
                availability: preorder ? 'https://schema.org/PreOrder' : 'https://schema.org/InStock',
                url: `${SITE_URL}/books/${book.slug}`,
                seller: { '@type': 'Organization', name: book.publisher ?? 'Cherubs Cove Ministry' },
              },
            }),
          },
        ]}
      />
      <Navbar />
      <ScrollToTop />

      <main ref={ref} className="min-h-screen pt-[70px]">
        <div className="max-w-[1100px] mx-auto px-6 pt-10">
          <Link to="/books" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
            <ArrowLeft size={14} /> All books
          </Link>
        </div>

        <section className="px-6 py-12 md:py-16">
          <div className="max-w-[1100px] mx-auto grid md:grid-cols-[minmax(0,360px)_1fr] gap-10 md:gap-16 items-start">
            <div className="reveal max-w-[360px] mx-auto w-full md:sticky md:top-[100px]">
              <BookCover book={book} />
            </div>
            <div className="space-y-8">
              <div className="reveal">
                <span className="inline-block text-[10px] font-bold tracking-[3px] uppercase text-primary mb-4">
                  {statusLabel[status]}{release && preorder && ` · Releases ${release}`}
                </span>
                <h1 className="font-heading text-[clamp(36px,5.5vw,64px)] leading-[1.05] text-foreground">{book.title}</h1>
                {book.subtitle && <p className="font-heading italic text-xl text-muted-foreground mt-2">{book.subtitle}</p>}
                <p className="mt-3 text-sm text-muted-foreground">
                  by <Link to="/about-jesse" className="text-primary hover:underline">Jesse Falodun</Link>
                  {book.foreword && <> · Foreword by {book.foreword}</>}
                  {book.publisher && <> · {book.publisher}</>}
                  {book.formats.length > 0 && <> · {book.formats.join(', ')}</>}
                </p>
                {book.releaseDate && preorder && <div className="mt-6"><Countdown to={book.releaseDate} /></div>}
              </div>
              <div className="reveal space-y-4">
                {book.description.map((p, i) => <p key={i} className="body-text">{p}</p>)}
              </div>
              <div className="reveal">
                {takesOrders(status) && <OrderForm book={book} preorder={preorder} />}
                {!takesOrders(status) && book.buyUrl && (
                  <a href={book.buyUrl} target="_blank" rel="noopener noreferrer"
                    className="inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                    Get this book
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
