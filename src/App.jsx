import "./App.css";
import "./index.css";
import React, { Suspense, lazy, useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import { toast, Slide, ToastContainer } from "react-toastify";

// Ana sayfa bölümleri
import Hero from "./Components/Hero";
import Skills from "./Components/Skills";
import Profile from "./Components/Profile";
import Projects from "./Components/Projects";
import SiteShell from "./Components/SiteShell";
import { useContent } from "./content/ContentContext";

// Yönetim paneli ayrı chunk: ziyaretçiler indirmez
const AdminApp = lazy(() => import("./admin/AdminApp"));
// Müşteri teklif sayfası (gizli link + kod)
const QuotePage = lazy(() => import("./quotes/QuotePage"));
// Blog (Markdown oluşturucu bu parçada; ana sayfa indirmez)
const BlogIndexPage = lazy(() => import("./blog/BlogPages").then((m) => ({ default: m.BlogIndexPage })));
const BlogPostPage = lazy(() => import("./blog/BlogPages").then((m) => ({ default: m.BlogPostPage })));

// Sayfa değişince başa dön; "/#skills" gibi adreslerde ilgili bölüme kaydır
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    // Bölüm (ör. içerik yüklenince) birkaç kare sonra oluşabilir
    let tries = 0;
    const timer = setInterval(() => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target || ++tries > 20) {
        clearInterval(timer);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 50);
    return () => clearInterval(timer);
  }, [pathname, hash]);
  return null;
}

// Ana sayfa component'i
function HomePage({ darkMode, toggleDarkMode }) {
  const { ui } = useContent();

  useEffect(() => {
    // Toast sadece ana sayfa yüklendiğinde göster
    // sessionStorage ile sadece oturum başına bir kez göster
    const hasShownToast = sessionStorage.getItem('welcomeToastShown');
    
    if (!hasShownToast) {
      toast(ui.welcomeToast, {
        position: "top-center",
        autoClose: 3000,
        theme: "dark",
      });
      sessionStorage.setItem('welcomeToastShown', 'true');
    }
  }, [ui.welcomeToast]);

  return (
    <SiteShell darkMode={darkMode} toggleDarkMode={toggleDarkMode} band={<Hero />}>
      <Skills />
      <Profile />
      <Projects />
    </SiteShell>
  );
}

function App() {
  const [darkMode, setDarkMode] = useState(true);
  
  useEffect(() => {
    // Page Load Theme Check
    const handleThemeChange = () => {
      if (
        localStorage.getItem("theme") === JSON.stringify("dark") ||
        (!("theme" in localStorage) &&
          window.matchMedia("(prefers-color-scheme: dark)").matches)
      ) {
        document.documentElement.classList.add("dark");
        setDarkMode(true);
      } else {
        document.documentElement.classList.remove("dark");
        setDarkMode(false);
      }
    };

    const darkModeQuery = window.matchMedia("(prefers-color-scheme: dark)");

    // Theme control on page first load
    handleThemeChange();
    // Control for user system preference for dark mode
    darkModeQuery.addEventListener("change", handleThemeChange);
    
    // Cleanup
    return () => {
      darkModeQuery.removeEventListener("change", handleThemeChange);
    };
  }, []);

  const toggleDarkMode = () => {
    const newDarkMode = !darkMode;
    setDarkMode(newDarkMode);
    document.documentElement.classList.toggle("dark", newDarkMode);
    localStorage.setItem("theme", JSON.stringify(newDarkMode ? "dark" : "light"));
  };

  return (
    <Router>
      <ToastContainer limit={1} transition={Slide} />
      <ScrollManager />
      <Routes>
        {/* Ana sayfa */}
        <Route
          path="/"
          element={<HomePage darkMode={darkMode} toggleDarkMode={toggleDarkMode} />}
        />
        
        {/* Blog */}
        <Route
          path="/blog"
          element={
            <Suspense fallback={null}>
              <BlogIndexPage darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
            </Suspense>
          }
        />
        <Route
          path="/blog/:slug"
          element={
            <Suspense fallback={null}>
              <BlogPostPage darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
            </Suspense>
          }
        />

        {/* Yönetim paneli */}
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={null}>
              <AdminApp />
            </Suspense>
          }
        />

        {/* Teklif (müşteri) */}
        <Route
          path="/teklif/:token"
          element={
            <Suspense fallback={null}>
              <QuotePage />
            </Suspense>
          }
        />

        {/* 404 - Bulunamayan sayfalar için ana sayfaya yönlendir */}
        <Route path="*" element={<HomePage darkMode={darkMode} toggleDarkMode={toggleDarkMode} />} />
      </Routes>
    </Router>
  );
}

export default App;