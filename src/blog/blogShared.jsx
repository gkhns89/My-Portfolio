// Blog ortak parçaları: arayüz metinleri (TR/EN), dil seçimi, tarih, güvenli Markdown gösterimi.
// Hem site sayfaları hem panel önizlemesi kullanır.
import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const BLOG_TEXT = {
  tr: {
    title: "Blog",
    intro: "SaaS, web ve entegrasyon projelerimden notlar: neyi neden öyle kurduğumu ve yol boyunca öğrendiklerimi paylaşıyorum.",
    readMore: "Yazıyı oku",
    minutes: (n) => `${n} dk okuma`,
    back: "Tüm yazılar",
    empty: "Henüz yayınlanmış yazı yok. Yakında burada!",
    notFound: "Yazı bulunamadı",
    notFoundText: "Bu adreste bir yazı yok ya da kaldırılmış.",
    onlyTurkish: "Bu yazı şimdilik yalnızca Türkçe.",
    loading: "Yükleniyor…",
    error: "Yazılar yüklenemedi. Biraz sonra tekrar deneyin.",
    contact: "Benzer bir proje mi düşünüyorsunuz?",
    contactCta: "E-posta gönderin",
  },
  en: {
    title: "Blog",
    intro: "Notes from my SaaS, web and integration projects: why I built things the way I did and what I learned along the way.",
    readMore: "Read post",
    minutes: (n) => `${n} min read`,
    back: "All posts",
    empty: "No posts yet. Coming soon!",
    notFound: "Post not found",
    notFoundText: "There is no post at this address, or it has been removed.",
    onlyTurkish: "This post is currently available in Turkish only.",
    loading: "Loading…",
    error: "Posts could not be loaded. Please try again shortly.",
    contact: "Planning a similar project?",
    contactCta: "Send an email",
  },
};

/** Aktif dilde metin; yoksa Türkçe (TR zorunlu). */
export const pick = (map, locale) => (locale === "en" && map?.en?.trim() ? map.en : map?.tr ?? "");

export const formatPostDate = (ymd, locale) =>
  /^\d{4}-\d{2}-\d{2}$/.test(ymd ?? "")
    ? new Date(`${ymd}T12:00:00`).toLocaleDateString(locale === "en" ? "en-GB" : "tr-TR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

const isExternal = (href = "") => /^https?:\/\//i.test(href) && !href.startsWith(window.location.origin);

// Ham HTML işlenmez (react-markdown varsayılanı), javascript: gibi bağlantılar temizlenir.
const components = {
  // Sayfanın başlığı h1; metindeki # başlıklar h2'ye iner
  h1: ({ node, ...props }) => <h2 {...props} />,
  a: ({ node, href, children, ...props }) =>
    isExternal(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    ) : (
      <a href={href} {...props}>
        {children}
      </a>
    ),
  img: ({ node, alt, ...props }) => <img alt={alt ?? ""} loading="lazy" {...props} />,
};

export function Markdown({ children, className = "" }) {
  return (
    <div
      className={`prose max-w-none prose-slate dark:prose-invert prose-headings:font-semibold prose-headings:text-[#1F2937] dark:prose-headings:text-[#e5e7eb] prose-a:text-brand-deep dark:prose-a:text-brand-sky prose-img:rounded-xl prose-code:before:content-none prose-code:after:content-none ${className}`}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children ?? ""}
      </ReactMarkdown>
    </div>
  );
}
