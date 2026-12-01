import { Link, useLocation, useNavigate } from "react-router-dom";
import { useContent } from "../content/ContentContext";

const LANGUAGE_NAMES = { tr: "Türkçe", en: "English" };

const Header = (props) => {
  const { content, locale, setLocale, ui } = useContent();
  const { toggle, setToggle } = props;
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const changeLanguage = (next) => {
    setLocale(next);
    document.documentElement.lang = next;
  };

  // toggle = açık tema aktif. Simge aktif modu gösterir; etiket (ekran okuyucu/ipucu) yapılacak işi söyler
  const themeLabel = toggle ? ui.theme.switchToDark : ui.theme.switchToLight;

  const navLink = "hover:text-brand-deep dark:text-[#9ca3af] dark:hover:text-white";

  return (
    // Mobil: 1. satır logo + dil/tema, 2. satır menü + E-Posta. md+: hepsi tek satır.
    <header className="pt-6 md:pt-8">
      <nav className="flex flex-wrap items-center justify-between gap-x-8 gap-y-6">
        <button
          type="button"
          onClick={() => navigate("/")}
          aria-label="G.Codes"
          className="order-1 flex items-center justify-center w-14 h-14 md:w-16 md:h-16 rounded-full bg-brand-mist dark:bg-brand-panel duration-1000"
        >
          {/* G.Codes ikonu (Logo Assets/aacc_g-codes_icon.svg) */}
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" className="w-8 h-8 md:w-9 md:h-9" aria-hidden="true">
            <path
              fill="#1e87b4"
              d="M1003.8514,173.174C905.3471,82.2173,775.2055,26.8712,632.4968,26.8712c-307.37,0-556.5426,256.6343-556.5426,573.2091,0,261.247,169.6977,481.65,401.7474,550.7183Z"
            />
            <polygon
              fill="#82a1aa"
              points="1124.046 1173.129 609.642 1173.129 893.395 651.922 1124.042 651.922 1124.046 1173.129"
            />
          </svg>
        </button>

        {/* Dil (TR | EN) ve tema (güneş/ay): yazısız, sade kontroller */}
        <div className="order-2 md:order-3 flex items-center gap-3 md:border-l md:border-brand-slate/30 md:pl-8">
          <div className="flex h-8 w-[72px] items-center rounded-full border border-brand-slate/50 p-[2px] text-xs font-bold">
            {content.locales.map((code) => {
              const active = code === locale;
              return (
                <button
                  key={code}
                  type="button"
                  lang={code}
                  onClick={() => changeLanguage(code)}
                  aria-pressed={active}
                  aria-label={LANGUAGE_NAMES[code] ?? code}
                  title={LANGUAGE_NAMES[code] ?? code}
                  className={`flex h-full flex-1 items-center justify-center rounded-full tracking-wide duration-300 ${
                    active
                      ? "bg-brand-deep text-white dark:bg-brand-sky dark:text-brand-night"
                      : "text-brand-charcoal hover:text-brand-deep dark:text-[#9ca3af] dark:hover:text-white"
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              );
            })}
          </div>
          {/* Eski kaydırmalı güneş/ay düğmesi; etiket yalnız ekran okuyucu ve ipucu için */}
          <button
            type="button"
            className={toggle ? "radio-btn bg" : "radio-btn"}
            onClick={setToggle}
            aria-label={themeLabel}
            title={themeLabel}
          >
            <div className={toggle ? "radio-inner active" : "radio-inner"}></div>
          </button>
        </div>

        <ul className="order-3 md:order-2 w-full md:w-auto md:ml-auto flex items-center gap-4 max-[359px]:gap-3 sm:gap-6 md:gap-8 text-[15px] max-[359px]:text-sm sm:text-base font-medium">
          <li>
            {/* Başka sayfadayken de ana sayfadaki bölüme gider (App.jsx ScrollManager kaydırır) */}
            <Link className={navLink} to="/#skills">
              {ui.nav.skills}
            </Link>
          </li>
          <li>
            <Link className={navLink} to="/#projects">
              {ui.nav.projects}
            </Link>
          </li>
          <li>
            <Link
              className={pathname.startsWith("/blog") ? `${navLink} text-brand-deep dark:!text-white` : navLink}
              to="/blog"
              aria-current={pathname.startsWith("/blog") ? "page" : undefined}
            >
              Blog
            </Link>
          </li>
          <li className="ml-auto md:ml-0">
            <a className="hireButton" href={`mailto:${content.site.email}`}>
              {ui.nav.hire}
            </a>
          </li>
        </ul>
      </nav>
    </header>
  );
};

export default Header;