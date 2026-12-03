import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useScrollReveal } from '@/hooks/useScrollReveal';
import SEO, { breadcrumbJsonLd } from '@/components/SEO';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ScrollToTop from '@/components/ScrollToTop';
import BookCover from '@/components/books/BookCover';
import { books, effectiveStatus, statusLabel } from '@/lib/books';

export default function BooksPage() {
  const ref = useScrollReveal();
  // Feature the newest book still on pre-order, or the one just released.
  const featured = books.find((b) => b.status === 'preorder');
  const featuredStatus = featured && effectiveStatus(featured);
  const rest = books.filter((b) => b !== featured);

  return (
    <>
      <SEO
        title="Books by Jesse Falodun — Cherubs Cove"
        description="Books by Jesse Falodun, convener of the International Quivers Conference. New release: Offense Dey Off Sense. Order your hard copy today."
        path="/books"
        {...(featured?.shareImage && {
          image: `https://cherubscove.net${featured.shareImage}`,
          imageAlt: `${featured.title} by Jesse Falodun — book cover`,
          imageWidth: 1200,
          imageHeight: 630,
        })}
        jsonLd={breadcrumbJsonLd([{ name: 'Home', url: '/' }, { name: 'Books', url: '/books' }])}
      />
      <Navbar />
      <ScrollToTop />

      <main ref={ref} className="min-h-screen pt-[70px]">
        <section className="py-20 md:py-28 px-6 text-center">
          <div className="eyebrow reveal">Books by Jesse Falodun</div>
          <h1 className="section-title reveal">
            Words That <em>Build</em>
          </h1>
        </section>

        {featured && (
          <section className="px-6 pb-20">
            <div className="max-w-[1000px] mx-auto grid md:grid-cols-[320px_1fr] gap-10 md:gap-16 items-center reveal">
              <Link to={`/books/${featured.slug}`} className="max-w-[320px] mx-auto w-full">
                <BookCover book={featured} />
              </Link>
              <div>
                <span className="inline-block text-[10px] font-bold tracking-[3px] uppercase text-primary mb-4">
                  New release · {statusLabel[featuredStatus!]}
                </span>
                <h2 className="font-heading text-[clamp(32px,5vw,56px)] leading-[1.05] mb-4 text-foreground">
                  {featured.title}
                </h2>
                <p className="body-text mb-8">{featured.tagline}</p>
                <Link
                  to={`/books/${featured.slug}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  {featuredStatus === 'preorder' ? 'Pre-order your copy' : 'Order your copy'} <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </section>
        )}

        {rest.length > 0 && (
          <section className="px-6 pb-24">
            <div className="max-w-[1100px] mx-auto">
              <h2 className="font-heading text-2xl mb-8 text-foreground reveal">More books</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-8">
                {rest.map((book) => (
                  <Link key={book.slug} to={`/books/${book.slug}`} className="group reveal">
                    <BookCover book={book} className="transition-transform group-hover:-translate-y-1" />
                    <h3 className="mt-4 font-heading text-lg text-foreground">{book.title}</h3>
                    <p className="text-xs text-muted-foreground">{statusLabel[effectiveStatus(book)]}</p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
