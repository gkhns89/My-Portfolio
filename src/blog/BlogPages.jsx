// /blog ve /blog/:slug — sitenin kabuğu (Header, dalga, Footer) içinde.
// Paylaşım önizlemesi için başlık/görseli sunucu ekler (public/api/lib/blog.php); burası sayfa içi gezinmede
// sekme başlığını ve açıklamayı günceller.
import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SiteShell from "../Components/SiteShell";
import { useContent } from "../content/ContentContext";
import { BLOG_TEXT, Markdown, formatPostDate, pick } from "./blogShared";

async function getJson(path) {
  const response = await fetch(path, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function useHead(title, description) {
  useEffect(() => {
    const previousTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta?.getAttribute("content");
    if (title) document.title = title;
    if (meta && description) meta.setAttribute("content", description);
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription != null) meta.setAttribute("content", previousDescription);
    };
  }, [title, description]);
}

function useBlogText() {
  const { locale } = useContent();
  return { locale, text: BLOG_TEXT[locale] ?? BLOG_TEXT.tr };
}

/** Bant içindeki sayfa başlığı (ana sayfadaki isim çizgisiyle aynı dil) */
function Eyebrow({ children }) {
  return (
    <p className="flex items-center text-base font-medium text-brand-deep dark:text-brand-sky before:mr-4 before:h-px before:w-12 before:bg-brand-deep dark:before:bg-brand-sky">
      {children}
    </p>
  );
}

function Tags({ tags }) {
  if (!tags?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {tags.map((tag) => (
        <li
          key={tag}
          className="rounded border border-brand-deep px-2.5 py-1 text-xs font-medium text-brand-deep dark:border-brand-sky dark:text-brand-ice"
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}

function Meta({ post, locale, text }) {
  return (
    <p className="text-sm text-brand-charcoal dark:text-brand-slate">
      <time dateTime={post.date}>{formatPostDate(post.date, locale)}</time>
      <span aria-hidden="true"> · </span>
      {text.minutes(post.readingMinutes)}
    </p>
  );
}

function Cover({ post, locale, className = "" }) {
  if (!post.cover) {
    return (
      <div className={`flex items-center justify-center bg-brand-mist dark:bg-brand-panel ${className}`} aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" className="h-12 w-12 opacity-80">
          <path
            fill="#1e87b4"
            d="M1003.8514,173.174C905.3471,82.2173,775.2055,26.8712,632.4968,26.8712c-307.37,0-556.5426,256.6343-556.5426,573.2091,0,261.247,169.6977,481.65,401.7474,550.7183Z"
          />
          <polygon fill="#82a1aa" points="1124.046 1173.129 609.642 1173.129 893.395 651.922 1124.042 651.922 1124.046 1173.129" />
        </svg>
      </div>
    );
  }
  return <img src={post.cover} alt={pick(post.coverAlt, locale)} className={`object-cover object-top ${className}`} loading="lazy" />;
}

function PostCard({ post, locale, text }) {
  const title = pick(post.title, locale);
  const onlyTurkish = locale === "en" && !post.languages.includes("en");
  return (
    <article className="group flex flex-col">
      <Link to={`/blog/${post.slug}`} className="block overflow-hidden rounded-xl" tabIndex={-1} aria-hidden="true">
        <Cover post={post} locale={locale} className="aspect-[16/9] w-full transition duration-500 group-hover:scale-[1.03]" />
      </Link>
      <div className="mt-4 flex items-center gap-2">
        <Meta post={post} locale={locale} text={text} />
        {onlyTurkish && (
          <span className="rounded bg-brand-mist px-1.5 py-0.5 text-[11px] font-bold text-brand-deep dark:bg-brand-panel dark:text-brand-sky" title={text.onlyTurkish}>
            TR
          </span>
        )}
      </div>
      <h2 className="mt-2 text-2xl font-medium leading-snug text-brand dark:text-brand-sky">
        <Link to={`/blog/${post.slug}`} className="hover:underline">
          {title}
        </Link>
      </h2>
      <p className="mt-2 flex-1">{pick(post.summary, locale)}</p>
      <div className="mt-4">
        <Tags tags={post.tags} />
      </div>
    </article>
  );
}

export function BlogIndexPage({ darkMode, toggleDarkMode }) {
  const { locale, text } = useBlogText();
  const [state, setState] = useState({ status: "loading" });
  useHead(`${text.title} | G.Codes`, text.intro);

  useEffect(() => {
    let cancelled = false;
    getJson("/api/blog")
      .then((data) => !cancelled && setState({ status: "ready", items: data?.items ?? [] }))
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const band = (
    <div className="mt-10 sm:mt-14 lg:mt-20">
      <Eyebrow>Gökhan Şişman</Eyebrow>
      <h1 className="mt-6 text-4xl font-bold text-[#1F2937] dark:text-[#AEBCCF] sm:text-6xl lg:text-5xl xl:text-6xl">{text.title}</h1>
      <p className="mt-6 max-w-2xl">{text.intro}</p>
    </div>
  );

  return (
    <SiteShell darkMode={darkMode} toggleDarkMode={toggleDarkMode} band={band}>
      <div className="mt-10 pb-20 lg:mt-14">
        {state.status === "loading" && <p>{text.loading}</p>}
        {state.status === "error" && <p role="alert">{text.error}</p>}
        {state.status === "ready" && state.items.length === 0 && <p>{text.empty}</p>}
        {state.status === "ready" && state.items.length > 0 && (
          <div className="grid gap-x-10 gap-y-14 md:grid-cols-2">
            {state.items.map((post) => (
              <PostCard key={post.slug} post={post} locale={locale} text={text} />
            ))}
          </div>
        )}
      </div>
    </SiteShell>
  );
}

export function BlogPostPage({ darkMode, toggleDarkMode }) {
  const { slug } = useParams();
  const { locale, text } = useBlogText();
  const { content } = useContent();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    getJson(`/api/blog/${encodeURIComponent(slug)}`)
      .then((data) => !cancelled && setState(data ? { status: "ready", post: data.post } : { status: "missing" }))
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const post = state.post;
  const useEnglish = locale === "en" && post?.languages.includes("en");
  const title = post ? pick(post.title, useEnglish ? "en" : "tr") : state.status === "missing" ? text.notFound : "";
  useHead(title ? `${title} | G.Codes Blog` : null, post ? pick(post.summary, useEnglish ? "en" : "tr") : null);

  const backLink = (
    <Link to="/blog" className="inline-flex items-center gap-2 text-sm font-medium text-brand-deep hover:underline dark:text-brand-sky">
      <span aria-hidden="true">←</span> {text.back}
    </Link>
  );

  const band = (
    <div className="mt-10 sm:mt-14 lg:mt-16">
      {backLink}
      {state.status === "ready" && (
        <div className="mt-6 max-w-3xl">
          <Meta post={post} locale={locale} text={text} />
          <h1 className="mt-3 text-3xl font-bold leading-tight text-[#1F2937] dark:text-[#AEBCCF] sm:text-5xl">{title}</h1>
          <p className="mt-5 text-lg">{pick(post.summary, useEnglish ? "en" : "tr")}</p>
          <div className="mt-6">
            <Tags tags={post.tags} />
          </div>
        </div>
      )}
      {state.status === "missing" && (
        <div className="mt-6">
          <h1 className="text-3xl font-bold text-[#1F2937] dark:text-[#AEBCCF] sm:text-5xl">{text.notFound}</h1>
          <p className="mt-4">{text.notFoundText}</p>
        </div>
      )}
    </div>
  );

  return (
    <SiteShell darkMode={darkMode} toggleDarkMode={toggleDarkMode} band={band}>
      <div className="mx-auto max-w-3xl pb-20">
        {state.status === "loading" && <p className="mt-10">{text.loading}</p>}
        {state.status === "error" && (
          <p role="alert" className="mt-10">
            {text.error}
          </p>
        )}
        {state.status === "ready" && (
          <article lang={useEnglish ? "en" : "tr"} className="mt-6 lg:mt-10">
            {post.cover && <Cover post={post} locale={locale} className="mb-10 aspect-[16/9] w-full rounded-xl" />}
            {locale === "en" && !useEnglish && (
              <p className="mb-8 rounded-lg bg-brand-mist px-4 py-3 text-sm text-brand-ink dark:bg-brand-panel dark:text-brand-ice">
                {text.onlyTurkish}
              </p>
            )}
            <Markdown className="text-[17px] leading-relaxed">{pick(post.body, useEnglish ? "en" : "tr")}</Markdown>
            <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-brand-slate/30 pt-8">
              <p className="font-medium text-[#1F2937] dark:text-[#e5e7eb]">
                {text.contact}{" "}
                <a className="text-brand-deep underline dark:text-brand-sky" href={`mailto:${content.site.email}`}>
                  {text.contactCta}
                </a>
              </p>
              {backLink}
            </div>
          </article>
        )}
      </div>
    </SiteShell>
  );
}
