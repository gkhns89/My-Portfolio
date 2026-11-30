import { createContext, useEffect } from "react";
import useLocalStorage from "../lsLanguage";

export const LanguageContext = createContext();

const LanguagePreferenceProvider = ({ children }) => {
  const [languagePreference, setLanguagePreference] =
    useLocalStorage("language");

  // Kayıtlı tercihle gelen ziyaretçide de sayfa dili doğru olsun (ekran okuyucu, arama motoru)
  useEffect(() => {
    if (languagePreference) document.documentElement.lang = languagePreference;
  }, [languagePreference]);

  return (
    <LanguageContext.Provider
      value={{ languagePreference, setLanguagePreference }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export default LanguagePreferenceProvider;
