import { createContext, useContext, useEffect, useState } from "react";
import bundledContent from "./site.json";
import { SUPPORTED_VERSION, loadRemoteContent, remoteContentUrl } from "./contentSource";
import { LanguageContext } from "../Contexts/LnContext";

const ContentContext = createContext(bundledContent);

const CACHE_KEY = "site-content-cache";
// İlk ziyarette uzak içerik bu kadar beklenir; gelmezse gömülü içerikle açılır
export const REMOTE_WAIT_MS = 1500;

const readCachedContent = () => {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
    return cached?.version === SUPPORTED_VERSION ? cached : null;
  } catch {
    return null;
  }
};

export const writeContentCache = (content) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(content));
  } catch {
    // Gizli sekme / dolu depolama: önbelleksiz devam
  }
};

// Uzak kaynak yoksa gömülü içerikle hemen render eder. Varsa: önbellekteki son içerikle
// (yoksa kısa bir bekleme sonrası gömülü içerikle) açılır ve sunucudaki içerik gelince günceller.
export const ContentProvider = ({ children }) => {
  const remoteEnabled = Boolean(remoteContentUrl());
  const [content, setContent] = useState(() =>
    remoteEnabled ? readCachedContent() : bundledContent
  );

  useEffect(() => {
    if (!remoteEnabled) return undefined;
    let active = true;
    const fallback = () => setContent((current) => current ?? bundledContent);
    const timer = setTimeout(() => active && fallback(), REMOTE_WAIT_MS);

    loadRemoteContent().then((remote) => {
      if (!active) return;
      clearTimeout(timer);
      if (remote) {
        setContent(remote);
        writeContentCache(remote);
      } else {
        fallback();
      }
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [remoteEnabled]);

  if (!content) return null;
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
