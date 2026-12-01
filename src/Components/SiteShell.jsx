// Sitenin ortak kabuğu: üstte Footer'la aynı tonda bant (Header + sayfanın üst kısmı), dalga,
// içerik ve Footer. Ana sayfa bantta Hero'yu, blog sayfaları başlığını gösterir.
import Header from "./Header";
import Footer from "./Footer";
import Wave from "./Wave";

export default function SiteShell({ darkMode, toggleDarkMode, band, children }) {
  return (
    <>
      <div className="w-full font-normal dark:text-[#ffffff] dark:bg-brand-night text-[#6B7280] duration-1000">
        {/* Üst bant (Footer ile aynı ton) dalgayla içeriğe açılır; sayfa iki uçta aynı renkle kapanır */}
        <div className="bg-brand-paper dark:bg-brand-abyss duration-1000">
          {/* Ortak içerik kabı: geniş ekranlarda içerik yayılmasın (Footer da aynı genişlikte) */}
          <div className="mx-auto max-w-6xl px-5 pb-8 sm:px-8 lg:pb-12">
            <Header toggle={!darkMode} setToggle={toggleDarkMode} />
            {band}
          </div>
        </div>
        <Wave className="text-brand-paper dark:text-brand-abyss" />
        <div className="mx-auto max-w-6xl px-5 sm:px-8">{children}</div>
      </div>
      <Footer />
    </>
  );
}
