import "./App.css";
import "./index.css";
import React, { Suspense, lazy, useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { toast, Slide, ToastContainer } from "react-toastify";

// Ana sayfa component'leri
import Header from "./Components/Header";
import Hero from "./Components/Hero";
import Skills from "./Components/Skills";
import Profile from "./Components/Profile";
import Projects from "./Components/Projects";
import Footer from "./Components/Footer";
import Wave from "./Components/Wave";
import { useContent } from "./content/ContentContext";

// Yönetim paneli ayrı chunk: ziyaretçiler indirmez
const AdminApp = lazy(() => import("./admin/AdminApp"));
// Müşteri teklif sayfası (gizli link + kod)
const QuotePage = lazy(() => import("./quotes/QuotePage"));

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
    <>
      <div className="w-full font-normal dark:text-[#ffffff] dark:bg-brand-night text-[#6B7280] duration-1000">
        {/* Üst bant (Footer ile aynı ton) dalgayla içeriğe açılır; sayfa iki uçta aynı renkle kapanır */}
        <div className="bg-brand-paper dark:bg-brand-abyss duration-1000">
          {/* Ortak içerik kabı: geniş ekranlarda içerik yayılmasın (Footer da aynı genişlikte) */}
          <div className="mx-auto max-w-6xl px-5 pb-8 sm:px-8 lg:pb-12">
            <Header toggle={!darkMode} setToggle={toggleDarkMode} />
            <Hero />
          </div>
        </div>
        <Wave className="text-brand-paper dark:text-brand-abyss" />
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <Skills />
          <Profile />
          <Projects />
        </div>
      </div>
      <Footer />
    </>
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
      <Routes>
        {/* Ana sayfa */}
        <Route
          path="/"
          element={<HomePage darkMode={darkMode} toggleDarkMode={toggleDarkMode} />}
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