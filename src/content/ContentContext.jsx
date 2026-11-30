import { createContext, useContext, useEffect, useState } from "react";
import bundledContent from "./site.json";
import { loadRemoteContent } from "./contentSource";
import { LanguageContext } from "../Contexts/LnContext";

const ContentContext = createContext(bundledContent);

// Gömülü içerikle hemen render eder; uzak kaynak tanımlıysa gelince onunla değiştirir
export const ContentProvider = ({ children }) => {
  const [content, setContent] = useState(bundledContent);

  useEffect(() => {
    let active = true;
    loadRemoteContent().then((remote) => {
      if (active && remote) setContent(remote);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <ContentContext.Provider value={content}>{children}</ContentContext.Provider>
  );
};

// Bileşenlerin içerik erişimi:
//   t(alan)  → { tr, en } alanından aktif dildeki metni verir (yoksa varsayılan dile düşer)
//   ui       → aktif dilin arayüz etiketleri
export const useContent = () => {
  const content = useContext(ContentContext);
  const { languagePreference, setLanguagePreference } = useContext(LanguageContext);
  const locale = content.locales.includes(languagePreference)
    ? languagePreference
    : content.defaultLocale;

  const t = (value) =>
    typeof value === "string" ? value : value?.[locale] ?? value?.[content.defaultLocale] ?? "";

  return {
    content,
    locale,
    setLocale: setLanguagePreference,
    t,
    ui: content.ui[locale],
  };
};
