import React, { useCallback, useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { api } from "./api";
import { ConfirmProvider } from "./ConfirmDialog";
import ContentEditor from "./ContentEditor";
import LoginForm from "./LoginForm";
import QuotesAdmin from "./quotes/QuotesAdmin";
import SettingsPage from "./settings/SettingsPage";
import BlogAdmin from "./blog/BlogAdmin";

const navLink = ({ isActive }) =>
  `rounded-md px-3 py-2 text-center text-sm font-semibold md:py-1.5 ${
    isActive ? "bg-brand-deep text-white" : "text-brand-deep hover:bg-brand-mist dark:text-brand-sky dark:hover:bg-brand-panel"
  }`;

// /admin — ziyaretçiler bu dosyayı indirmez (App.jsx'te lazy yüklenir)
export default function AdminApp() {
  const [session, setSession] = useState({ status: "loading" });

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Yönetim Paneli · G.Codes";
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    // Kaydırma çubuğu şeridi panel zemin rengiyle boyansın (index.css)
    document.documentElement.classList.add("admin-page");
    return () => {
      document.title = previousTitle;
      robots.remove();
      document.documentElement.classList.remove("admin-page");
    };
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const result = await api.session();
      setSession(result.authenticated ? { status: "in", csrfToken: result.csrfToken } : { status: "out" });
    } catch (error) {
      setSession({ status: "error", message: error.message });
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const signedOut = useCallback(() => setSession({ status: "out" }), []);

  const logout = async () => {
    try {
      await api.logout(session.csrfToken);
    } catch {
      // Oturum zaten düşmüş olabilir; her durumda giriş ekranına dön
    }
    signedOut();
  };

  return (
    <ConfirmProvider>
      <div className="min-h-screen bg-brand-paper text-[#1F2937] dark:bg-brand-night dark:text-[#e5e7eb]">
        {/* Mobil: 1. satır logo + Site/Çıkış, 2. satır tam genişlik sekme çubuğu. md+: tek satır */}
        <header className="border-b border-brand-slate/30 bg-white dark:bg-brand-abyss">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
            <div className="order-1 flex items-center gap-3">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" className="h-8 w-8" aria-hidden="true">
                <path
                  fill="#1e87b4"
                  d="M1003.8514,173.174C905.3471,82.2173,775.2055,26.8712,632.4968,26.8712c-307.37,0-556.5426,256.6343-556.5426,573.2091,0,261.247,169.6977,481.65,401.7474,550.7183Z"
                />
                <polygon fill="#82a1aa" points="1124.046 1173.129 609.642 1173.129 893.395 651.922 1124.042 651.922 1124.046 1173.129" />
              </svg>
              <span className="whitespace-nowrap font-semibold">Yönetim Paneli</span>
            </div>
            {session.status === "in" && (
              <nav
                aria-label="Bölümler"
                className="order-3 grid w-full grid-cols-4 gap-1 rounded-lg bg-brand-paper p-1 dark:bg-brand-night md:order-2 md:flex md:w-auto md:bg-transparent md:p-0 md:dark:bg-transparent"
              >
                <NavLink to="/admin" end className={navLink}>
                  <span className="sm:hidden">İçerik</span>
                  <span className="hidden sm:inline">Site içeriği</span>
                </NavLink>
                <NavLink to="/admin/teklifler" className={navLink}>
                  Teklifler
                </NavLink>
                <NavLink to="/admin/blog" className={navLink}>
                  Blog
                </NavLink>
                <NavLink to="/admin/ayarlar" className={navLink}>
                  Ayarlar
                </NavLink>
              </nav>
            )}
            <div className="order-2 ml-auto flex items-center gap-4 text-sm md:order-3">
              {/* Tam sayfa yükleme: site güncel içerikle açılsın */}
              <a href="/" aria-label="Siteyi görüntüle" className="whitespace-nowrap text-brand-deep underline dark:text-brand-sky">
                <span className="sm:hidden">Site</span>
                <span className="hidden sm:inline">Siteyi görüntüle</span>
              </a>
              {session.status === "in" && (
                <button type="button" onClick={logout} className="text-brand-deep underline dark:text-brand-sky">
                  Çıkış
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-8">
          {session.status === "loading" && <p>Yükleniyor…</p>}
          {session.status === "error" && (
            <div role="alert" className="space-y-2">
              <p className="font-semibold">API'ye ulaşılamadı.</p>
              <p className="text-sm">{session.message}</p>
              <p className="text-sm text-brand-charcoal dark:text-brand-slate">
                Yerelde çalışıyorsanız ayrı bir terminalde <code>npm run api</code> komutunu çalıştırın.
              </p>
            </div>
          )}
          {session.status === "out" && (
            <LoginForm onLogin={(result) => setSession({ status: "in", csrfToken: result.csrfToken })} />
          )}
          {session.status === "in" && (
            <Routes>
              <Route index element={<ContentEditor csrfToken={session.csrfToken} onUnauthorized={signedOut} />} />
              <Route
                path="teklifler/*"
                element={<QuotesAdmin csrfToken={session.csrfToken} onUnauthorized={signedOut} />}
              />
              <Route
                path="blog/*"
                element={<BlogAdmin csrfToken={session.csrfToken} onUnauthorized={signedOut} />}
              />
              <Route
                path="ayarlar"
                element={<SettingsPage csrfToken={session.csrfToken} onUnauthorized={signedOut} />}
              />
              <Route path="*" element={<p>Sayfa bulunamadı.</p>} />
            </Routes>
          )}
        </main>
      </div>
    </ConfirmProvider>
  );
}
