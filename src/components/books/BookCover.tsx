import type { Book } from '@/lib/books';

/** Shows the cover image, or a typographic placeholder until one is supplied. */
export default function BookCover({ book, className = '' }: { book: Book; className?: string }) {
  if (book.cover) {
    return (
      <img
        src={book.cover}
        alt={`Cover of ${book.title} by Jesse Falodun`}
        className={`aspect-[2/3] w-full object-cover rounded-lg shadow-2xl ${className}`}
        loading="lazy"
      />
    );
  }
  return (
    <div
      className={`aspect-[2/3] w-full rounded-lg shadow-2xl flex flex-col justify-between p-6 text-white border border-primary/30 ${className}`}
      style={{ background: 'linear-gradient(160deg, #2a1a0c 0%, #0f0a05 60%, #1a1008 100%)' }}
      role="img"
      aria-label={`${book.title} by Jesse Falodun`}
    >
      <span className="text-[10px] font-bold tracking-[4px] uppercase text-primary">Jesse Falodun</span>
      <span className="font-heading text-[clamp(22px,3vw,34px)] leading-[1.1]">{book.title}</span>
      <span className="w-10 h-px bg-primary" />
    </div>
  );
}
