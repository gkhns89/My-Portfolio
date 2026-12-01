import { useNavigate } from "react-router-dom";
import { useContent } from "../content/ContentContext";

const Header = (props) => {
  const { content, locale, setLocale, ui } = useContent();
  const { toggle, setToggle } = props;
  const navigate = useNavigate();

  // İki dil var: düğme her zaman diğer dile geçirir
  const switchLanguage = () => {
    const next = content.locales.find((l) => l !== locale) ?? content.defaultLocale;
    setLocale(next);
    document.documentElement.lang = next;
  };

  const themeLabel = toggle ? ui.theme.switchToDark : ui.theme.switchToLight;

  return (
    <header>
      <div className="text-[0.938rem] max-[640px]:text-xs font-bold pt-8 flex flex-wrap justify-end max-[640px]:justify-center items-center gap-[0.65rem]">
        <button
          type="button"
          className={toggle ? "radio-btn bg" : "radio-btn"}
          onClick={setToggle}
          aria-label={themeLabel}
        >
          <div className={toggle ? "radio-inner active" : "radio-inner"}></div>
        </button>
        <span className="whitespace-nowrap dark:text-[#777777]">
          {themeLabel}
        </span>
        <span>|</span>
        <div className="whitespace-nowrap dark:text-[#777777]">
          <button
            className="text-brand-deep dark:text-brand-sky"
            onClick={switchLanguage}
          >
            {ui.languageSwitch.label}
          </button>
          {ui.languageSwitch.suffix}
        </div>
      </div>
      <nav className="mt-8 flex justify-between max-[640px]:flex-col max-[640px]:gap-4 items-center">
        <div>
          <button
            type="button"
            onClick={() => navigate("/")}
            aria-label="G.Codes"
            className="flex items-center justify-center w-16 h-16 rounded-full bg-brand-mist dark:bg-brand-panel duration-1000"
          >
            {/* G.codes ikonu (Logo Assets/aacc_g-codes_icon.svg) */}
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" className="w-9 h-9">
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
        </div>
        <div className="ml-4">
          <ul className="text-lg font-medium flex flex-row gap-8 max-[640px]:gap-4 items-center max-[640px]:flex-wrap max-[640px]:justify-center">
            <li>
              <a
                className="hover:text-brand-deep dark:text-[#6B7280] dark:hover:text-white"
                href="#skills"
              >
                {ui.nav.skills}
              </a>
            </li>
            <li>
              <a
                className="hover:text-brand-deep dark:text-[#6B7280] dark:hover:text-white"
                href="#projects"
              >
                {ui.nav.projects}
              </a>
            </li>
            <a className="hireButton" href={`mailto:${content.site.email}`}>
              {ui.nav.hire}
            </a>
          </ul>
        </div>
      </nav>
    </header>
  );
};

export default Header;