import { Outlet } from 'react-router-dom';
import { CookieConsentBanner } from './CookieConsentBanner';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';
import { Navbar } from './Navbar';
import { SupabaseConfigBanner } from './SupabaseConfigBanner';

export function Layout() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas pb-20 text-ink md:pb-0">
      <Navbar />
      <SupabaseConfigBanner />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CookieConsentBanner />
      <MobileBottomNav />
    </div>
  );
}
