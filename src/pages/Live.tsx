import { Rss } from 'lucide-react';
import { useScrollReveal } from '@/hooks/useScrollReveal';
import { useSiteSettings, getSetting } from '@/hooks/useSiteSettings';
import SEO, { breadcrumbJsonLd } from '@/components/SEO';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import ScrollToTop from '@/components/ScrollToTop';
import { useLiveChannel, LivePlayer, LiveReplays, OnAirBadge } from '@/components/SeraphmediaLive';
import LiveChatBox from '@/components/LiveChatBox';

export default function LivePage() {
  const ref = useScrollReveal();
  const s = useSiteSettings();
  const { slug, channel } = useLiveChannel(30_000);
  const onAir = !!channel?.on_air;

  return (
    <>
      <SEO
        title={getSetting(s, 'seo_live_title', 'Live — Cherubs Cove')}
        description={getSetting(s, 'seo_live_description', 'Listen live to Cherubs Cove Ministry: prayer, teaching and worship broadcasts with live chat.')}
        path="/live"
        jsonLd={breadcrumbJsonLd([{ name: 'Home', url: 'https://cherubscove.net/' }, { name: 'Live', url: 'https://cherubscove.net/live' }])}
      />
      <Navbar />
      <ScrollToTop />

      <main ref={ref} className="min-h-screen pt-[70px]">
        <section className="relative py-20 md:py-28 px-6 overflow-hidden">
          <div
            className="absolute inset-0 z-0"
            style={{ background: 'linear-gradient(135deg, rgba(8,5,2,0.95) 0%, rgba(26,16,8,0.9) 50%, rgba(8,5,2,0.95) 100%)' }}
          />
          <div className="relative z-[1] max-w-[700px] mx-auto text-center">
            <div className="inline-flex items-center gap-2.5 text-[10px] font-bold tracking-[5px] uppercase text-primary mb-5">
              <span className="w-[18px] h-px bg-primary inline-block" />
              Cherubs Cove Live
              <span className="w-[18px] h-px bg-primary inline-block" />
            </div>
            <h1 className="font-heading text-[clamp(40px,6vw,72px)] font-normal leading-[1.05] mb-5 text-white">
              {onAir ? <>We're <em className="text-primary italic">Live</em></> : <>Listen <em className="text-primary italic">Live</em></>}
            </h1>
            <p className="font-heading text-[clamp(15px,1.8vw,19px)] italic leading-relaxed text-white/60 max-w-[560px] mx-auto mb-6">
              {onAir && channel?.title ? `Now on air: ${channel.title}` : 'Prayer, teaching and worship, broadcast live. Tune in when we go on air.'}
            </p>
            <OnAirBadge channel={channel} />
          </div>
        </section>

        <section className="px-6 -mt-10 relative z-[2] pb-16">
          <div className="max-w-[1160px] mx-auto grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <LivePlayer slug={slug} />
              {!onAir && (
                <p className="text-sm text-muted-foreground">
                  We're off air right now. Keep this page open: it updates by itself when the broadcast starts.
                </p>
              )}
            </div>
            <LiveChatBox slug={slug} onAir={onAir} height={480} />
          </div>
        </section>

        <section className="px-6 pb-24">
          <div className="max-w-[1160px] mx-auto">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="font-heading text-3xl text-foreground">Recent <em className="text-primary italic">Replays</em></h2>
              {channel?.replays_rss_url && (
                <a href={channel.replays_rss_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
                  <Rss size={14} /> Podcast feed
                </a>
              )}
            </div>
            <LiveReplays slug={slug} />
            <p className="text-[11px] text-muted-foreground mt-8">
              Live audio by <a href="https://www.seraphmedia.com.ng/" target="_blank" rel="noopener noreferrer" className="text-primary underline">Seraphmedia</a>.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
