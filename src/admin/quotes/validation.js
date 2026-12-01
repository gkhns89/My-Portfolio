// Teklif ve teklif varsayılanları için istemci tarafı doğrulama (sunucu aynı şemayla tekrar doğrular).
import Ajv2020 from "ajv/dist/2020";
import quoteSchema from "../../quotes/quote.schema.json";
import settingsSchema from "../../quotes/quote-settings.schema.json";
import postSchema from "../../blog/post.schema.json";

const ajv = new Ajv2020({ allErrors: true });
const validators = {
  quote: ajv.compile(quoteSchema),
  settings: ajv.compile(settingsSchema),
  post: ajv.compile(postSchema),
};

const FIELD_LABELS = {
  status: "Durum",
  title: "Başlık",
  client: "Müşteri",
  name: "Ad",
  contactName: "Yetkili kişi",
  email: "E-posta",
  phone: "Telefon",
  website: "Web sitesi",
  about: "Müşteri hakkında",
  date: "Tarih",
  validUntil: "Geçerlilik",
  currency: "Para birimi",
  vatNote: "KDV notu",
  intro: "Giriş",
  packages: "Paketler",
  kind: "Tür",
  price: "Fiyat",
  description: "Açıklama",
  sections: "Bölümler",
  items: "Maddeler",
  extras: "Ek hizmetler",
  unit: "Birim",
  note: "Not",
  timeline: "Süreç",
  steps: "Adımlar",
  phase: "Aşama",
  duration: "Süre",
  total: "Toplam süre",
  payment: "Ödeme koşulları",
  warranty: "Garanti",
  warrantyNote: "Garanti notu",
  terms: "Genel koşullar",
  whyUs: "Neden biz",
  provider: "Hazırlayan",
  web: "Web",
  internalNote: "İç not",
  numberPrefix: "Numara öneki",
  validityDays: "Geçerlilik (gün)",
  notifyEmail: "Bildirim e-postası",
  mailFrom: "Gönderen adres",
  slug: "Adres",
  summary: "Özet",
  body: "Metin",
  cover: "Kapak görseli",
  coverAlt: "Kapak açıklaması",
  tags: "Etiketler",
  tr: "Türkçe",
  en: "İngilizce",
};

/** "/packages/0/sections/1/title" → "Paketler 1 › Bölümler 2 › Başlık" */
export const describePath = (path) =>
  path
    .split("/")
    .filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? String(Number(part) + 1) : FIELD_LABELS[part] ?? part))
    .join(" › ")
    .replace(/ › (\d+)/g, " $1");

const message = (error) => {
  switch (error.keyword) {
    case "required":
      return "zorunlu";
    case "minLength":
      return error.params.limit === 1 ? "boş bırakılamaz" : `en az ${error.params.limit} karakter`;
    case "maxLength":
      return `en fazla ${error.params.limit} karakter`;
    case "minimum":
      return `en az ${error.params.limit}`;
    case "maximum":
      return `en fazla ${error.params.limit}`;
    case "minItems":
      return `en az ${error.params.limit} öğe`;
    case "maxItems":
      return `en fazla ${error.params.limit} öğe`;
    case "pattern":
      if (error.instancePath === "/slug") return "yalnız küçük harf, rakam ve tire (ör. gumruk-io-mimarisi)";
      if (error.instancePath === "/cover") return "yüklenen görsel ya da https:// adresi olmalı";
      return error.instancePath.endsWith("email") || error.instancePath.endsWith("Email") || error.instancePath.endsWith("mailFrom")
        ? "geçerli bir e-posta adresi olmalı"
        : /web|website/.test(error.instancePath)
          ? "https:// ile başlamalı"
          : "biçimi hatalı";
    case "type":
      return "değer türü hatalı";
    default:
      return error.message;
  }
};

/** Hataları [{ path, label, message }] olarak döndürür (aynı alan için tek satır). */
export const validate = (kind, value) => {
  const validator = validators[kind];
  if (validator(value)) return [];
  const seen = new Set();
  const errors = [];
  for (const error of validator.errors) {
    const path =
      error.keyword === "required" ? `${error.instancePath}/${error.params.missingProperty}` : error.instancePath || "/";
    if (seen.has(path)) continue;
    seen.add(path);
    errors.push({ path, label: describePath(path), message: message(error) });
  }
  return errors;
};

/** Blog yazısı: şema + yayın kuralları (sunucu da aynılarını uygular, lib/blog.php). */
export const validatePost = (post) => {
  const errors = validate("post", post);
  const has = (map, locale) => Boolean(map?.[locale]?.trim());
  const add = (path, message) => errors.push({ path, label: describePath(path), message });
  if (post.status === "yayinda") {
    if (!has(post.title, "tr")) add("/title/tr", "yayınlamak için gerekli");
    if (!has(post.summary, "tr")) add("/summary/tr", "yayınlamak için gerekli");
    if (!has(post.body, "tr")) add("/body/tr", "yayınlamak için gerekli");
  }
  if (has(post.title, "en") !== has(post.body, "en")) {
    add(has(post.title, "en") ? "/body/en" : "/title/en", "İngilizce için başlık ve metin birlikte gerekli");
  }
  return errors;
};

/** Sunucunun 422 yanıtındaki hataları aynı biçime getirir. */
export const serverErrors = (details) =>
  (details?.errors ?? []).map((error) => ({
    path: error.path,
    label: describePath(error.path ?? ""),
    message: error.message,
  }));
