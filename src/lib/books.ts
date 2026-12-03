import offenseCover from '@/assets/books/offense-dey-off-sense.png';

/**
 * Jesse Falodun's books.
 *
 * TODO: add Jesse's other titles when provided.
 * Covers live in src/assets/books/ (or use a hosted URL).
 */
export type BookStatus = 'preorder' | 'available' | 'coming-soon';

export interface Book {
  slug: string;
  title: string;
  subtitle?: string;
  status: BookStatus;
  /** Cover image URL; a styled placeholder is shown when empty. */
  cover?: string;
  /** One-line hook for cards. */
  tagline: string;
  /** Paragraphs shown on the book's page. */
  description: string[];
  /** ISO date or date-time, e.g. "2027-01-15". */
  releaseDate?: string;
  /** Price per copy in Naira; leave undefined until confirmed. */
  priceNaira?: number;
  formats: string[];
  /** External store link for books already on sale elsewhere. */
  buyUrl?: string;
  publisher?: string;
  /** 1200×630 link-preview image in /public (absolute path), for WhatsApp/Facebook/X. */
  shareImage?: string;
  /** Search/social description, ~150 characters. Falls back to the tagline. */
  seoDescription?: string;
  /** Account buyers transfer to for this book. */
  bank?: { bank: string; accountName: string; accountNumber: string };
  foreword?: string;
}

export const books: Book[] = [
  {
    slug: 'offense-dey-off-sense',
    title: 'Offense Dey Off Sense',
    subtitle: 'A Biblical and Psychological Analysis of Offenses, Their Mechanics, and How to Handle Them for Lasting Resolution',
    status: 'preorder',
    cover: offenseCover,
    foreword: 'Prophet Cherub Obadare',
    tagline: 'When offense takes hold, wisdom goes offline.',
    description: [
      'In a fast-paced world of delicate relationships, offense has become a quiet yet destructive force. Often dismissed as minor hurt feelings, its real consequence is far more severe: when offense takes hold, wisdom goes offline.',
      'As the West African street parlance "Offense dey off sense" accurately diagnoses, offense triggers a biological, psychological, and spiritual hijack. Threat-response mechanisms override executive logic, forcing clarity to yield to survival and reason to surrender to defense.',
      'In this groundbreaking 12-chapter masterclass, creative strategist and author Jesse Falodun fuses biblical theology, neurobiology, and psychoanalysis into a practical blueprint for mastering internal governance and building unshakeable emotional resilience.',
    ],
    // Launch time from the Mura listing, assumed West Africa Time.
    releaseDate: '2026-12-04T11:00:00+01:00',
    priceNaira: 5500,
    formats: ['Hard copy'],
    shareImage: '/books/offense-dey-off-sense-og.png',
    seoDescription:
      'Offense Dey Off Sense by Jesse Falodun: a biblical and psychological guide to handling offense for lasting resolution. Order your hard copy for ₦5,500.',
    bank: { bank: 'WEMA', accountName: 'Lohbahtahn Xpressionz', accountNumber: '0127264219' },
    publisher: 'Lohbahtahn Xpressionz',
  },
  // Add Jesse's other books here.
];

export const getBook = (slug: string) => books.find((b) => b.slug === slug);

/** A pre-order book becomes "available" once its release time has passed. */
export const effectiveStatus = (book: Book, now = Date.now()): BookStatus =>
  book.status === 'preorder' && book.releaseDate && new Date(book.releaseDate).getTime() <= now
    ? 'available'
    : book.status;

/** Books that take orders through the site's own form. */
export const takesOrders = (status: BookStatus) => status === 'preorder' || status === 'available';

export const statusLabel: Record<BookStatus, string> = {
  preorder: 'Pre-order now',
  available: 'Available now',
  'coming-soon': 'Coming soon',
};
