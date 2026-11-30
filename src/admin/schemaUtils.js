import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import schema from "../content/content.schema.json";

export { schema };

// Panelde sekme olarak gösterilen bölümler (sıra önemli)
export const SECTIONS = [
  { key: "hero", label: "Giriş" },
  { key: "skills", label: "Yetenekler" },
  { key: "profile", label: "Profil" },
  { key: "projects", label: "Projeler" },
  { key: "footer", label: "Alt bilgi" },
  { key: "site", label: "Site ayarları" },
  { key: "ui", label: "Arayüz metinleri" },
];

// Alan adı → panelde görünen etiket. Şemaya yeni alan eklenirse buraya da eklenmeli;
// eklenmezse şemadaki "title" ya da alan adı gösterilir.
export const LABELS = {
  name: "Ad soyad",
  email: "E-posta",
  links: "Bağlantılar",
  github: "GitHub",
  linkedin: "LinkedIn",
  blog: "Blog",
  title: "Başlık",
  intro: "Giriş metni",
  hireButton: "İletişim butonu",
  items: "Öğeler",
  id: "Kimlik (id)",
  description: "Açıklama",
  detailsTitle: "Bilgiler başlığı",
  aboutTitle: "Hakkımda başlığı",
  facts: "Bilgiler",
  label: "Etiket",
  value: "Değer",
  about: "Hakkımda metni",
  image: "Görsel",
  tags: "Etiketler (virgülle ayırın)",
  githubUrl: "GitHub adresi (boş bırakılırsa link gösterilmez)",
  siteUrl: "Site adresi (boş bırakılırsa link gösterilmez)",
  tr: "Türkçe",
  en: "English",
  theme: "Tema düğmesi",
  switchToDark: "Koyu moda geç",
  switchToLight: "Açık moda geç",
  languageSwitch: "Dil düğmesi",
  suffix: "Ek metin",
  nav: "Menü",
  skills: "Yetenekler",
  projects: "Projeler",
  hire: "İletişim",
  projectLinks: "Proje kartı link yazıları",
  site: "Site bağlantısı",
  footer: "Alt bilgi",
  mailTitle: "E-posta ipucu",
  welcomeToast: "Karşılama mesajı",
};

// Panelde düzenlenmeyen yapısal alanlar
export const HIDDEN_KEYS = new Set(["$schema", "version", "defaultLocale", "locales"]);

// Çok satırlı metin kutusu kullanılan alanlar
export const LONG_TEXT_KEYS = new Set(["intro", "description", "about"]);

// Aynı alan adı farklı bölümlerde farklı anlama geliyorsa yola göre etiket
export const PATH_LABELS = {
  "/skills/items": "Yetenek listesi",
  "/projects/items": "Proje listesi",
  "/profile/facts": "Bilgi satırları",
  // Proje kartındaki iki linkin yazısı (adresleri her projenin kendi alanlarında)
  ...Object.fromEntries(
    ["tr", "en"].flatMap((locale) => [
      [`/ui/${locale}/projectLinks/github`, "GitHub linkinin yazısı (projenin GitHub adresine gider)"],
      [`/ui/${locale}/projectLinks/site`, "Site linkinin yazısı (projenin site adresine gider)"],
    ])
  ),
};

export const labelFor = (name, node, path) =>
  PATH_LABELS[path] ?? LABELS[name] ?? node?.title ?? name;

export const isLocalized = (node) => node?.$ref === "#/$defs/localized";

export const resolve = (node) => {
  let current = node;
  while (current?.$ref) {
    const key = current.$ref.replace("#/$defs/", "");
    current = schema.$defs[key];
  }
  return current ?? {};
};

let idCounter = 0;
export const newId = () => `yeni-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

// Şemaya uyan boş bir değer üretir (listeye yeni öğe eklerken)
export const createDefault = (node, key) => {
  if (isLocalized(node)) return { tr: "", en: "" };
  const r = resolve(node);
  if (r.const !== undefined) return r.const;
  if (r.enum) return r.enum[0];
  if (key === "id") return newId();
  switch (r.type) {
    case "object":
      return Object.fromEntries(
        (r.required ?? []).map((prop) => [prop, createDefault(r.properties[prop], prop)])
      );
    case "array":
      return [];
    default:
      return "";
  }
};

const validator = addFormats(new Ajv2020({ allErrors: true })).compile(schema);

const MESSAGES = {
  required: () => "Zorunlu alan.",
  minLength: (e) => (e.params.limit === 1 ? "Boş bırakılamaz." : `En az ${e.params.limit} karakter olmalı.`),
  pattern: (e) =>
    e.params.pattern.startsWith("^(https?")
      ? "Adres https:// ya da / ile başlamalı."
      : "Yalnızca harf, rakam ve tire kullanın.",
  format: () => "Geçerli bir e-posta adresi girin.",
  minItems: (e) => `En az ${e.params.limit} öğe olmalı.`,
};

// { "/hero/title/tr": "Boş bırakılamaz.", ... } — alanlar kendi yollarına göre okur
export const validateContent = (content) => {
  if (validator(content)) return {};
  const errors = {};
  for (const error of validator.errors) {
    const path =
      error.keyword === "required"
        ? `${error.instancePath}/${error.params.missingProperty}`
        : error.instancePath || "/";
    errors[path] ??= MESSAGES[error.keyword]?.(error) ?? error.message;
  }
  return errors;
};

export const countErrors = (errors, prefix) =>
  Object.keys(errors).filter((path) => path === prefix || path.startsWith(`${prefix}/`)).length;
