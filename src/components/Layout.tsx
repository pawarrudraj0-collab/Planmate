import { Outlet } from 'react-router-dom';
import { CookieConsentBanner } from './CookieConsentBanner';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import { SupabaseConfigBanner } from './SupabaseConfigBanner';

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Navbar />
      <SupabaseConfigBanner />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <CookieConsentBanner />
    </div>
  );
}
