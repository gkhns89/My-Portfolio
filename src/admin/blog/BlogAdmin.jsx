// Panel > Blog (/admin/blog/*): yazı listesi, hazır taslaklar ve düzenleyici
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Route, Routes, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { ApiError, api } from "../api";
import { formatPostDate } from "../../blog/blogShared";
import starter from "../../blog/starter-posts.json";
import { primaryButton, secondaryButton } from "../quotes/fields";
import PostEditor from "./PostEditor";
import { PostBadges } from "./PostBadges";

// Hazır taslak, aynı adresle (ya da -2, -3 ekli haliyle) eklenmişse tekrar önerilmez
const isImported = (slug, items) => items.some((item) => item.slug === slug || item.slug.startsWith(`${slug}-`));

function PostList({ csrfToken, reportError }) {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(() => {
    api.posts().then(setItems, (error) => {
      setItems([]);
      reportError(error, "Yazılar yüklenemedi.");
    });
  }, [reportError]);
  useEffect(load, [load]);

  const pendingStarters = useMemo(
    () => (items ? starter.posts.filter((post) => !isImported(post.slug, items)) : []),
    [items]
  );

  const create = async () => {
    setBusy(true);
    try {
      const post = await api.createPost(csrfToken);
      navigate(post.id);
    } catch (error) {
      reportError(error, "Yazı oluşturulamadı.");
      setBusy(false);
    }
  };

  const importStarters = async (posts) => {
    setBusy(true);
    try {
      for (const post of posts) {
        await api.createPost(csrfToken, { ...post, status: "taslak" });
      }
      toast.success(posts.length === 1 ? "Taslak eklendi." : `${posts.length} taslak eklendi.`);
      load();
    } catch (error) {
      reportError(error, "Taslak eklenemedi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Blog</h1>
          <p className="text-sm text-brand-charcoal dark:text-brand-slate">
            Yazılar Markdown ile yazılır; “Yayında” olanlar <a className="underline" href="/blog">/blog</a> sayfasında görünür.
          </p>
        </div>
        <button type="button" className={primaryButton} onClick={create} disabled={busy}>
          + Yeni yazı
        </button>
      </div>

      {pendingStarters.length > 0 && (
        <section className="rounded-xl border-2 border-dashed border-brand/60 bg-white p-5 dark:bg-brand-abyss" aria-label="Hazır taslaklar">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Hazır taslaklar ({pendingStarters.length})</h2>
              <p className="text-sm text-brand-charcoal dark:text-brand-slate">
                Projelerinizden hazırlanmış yazılar. Taslak olarak eklenir; okuyup düzenledikten sonra yayınlarsınız.
              </p>
            </div>
            <button type="button" className={secondaryButton} onClick={() => importStarters(pendingStarters)} disabled={busy}>
              Hepsini taslak olarak ekle
            </button>
          </div>
          <ul className="mt-4 divide-y divide-brand-slate/20">
            {pendingStarters.map((post) => (
              <li key={post.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <p className="font-medium">{post.title.tr}</p>
                  <p className="line-clamp-2 text-sm text-brand-charcoal dark:text-brand-slate">{post.summary.tr}</p>
                </div>
                <button type="button" className={secondaryButton} onClick={() => importStarters([post])} disabled={busy}>
                  Taslak olarak ekle
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items === null && <p>Yükleniyor…</p>}
      {items?.length === 0 && (
        <p className="rounded-xl border border-dashed border-brand-slate/60 p-8 text-center text-brand-charcoal dark:text-brand-slate">
          Henüz yazı yok. “Yeni yazı” ile başlayın{pendingStarters.length ? " ya da hazır taslakları ekleyin" : ""}.
        </p>
      )}
      {items?.length > 0 && (
        <ul className="divide-y divide-brand-slate/20 overflow-hidden rounded-xl border border-brand-slate/30 bg-white dark:bg-brand-abyss">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1 basis-full sm:basis-0">
                <PostBadges status={item.status} languages={item.languages} />
                <Link to={item.id} className="mt-1 block font-semibold sm:truncate text-brand-deep hover:underline dark:text-brand-sky">
                  {item.title || "(Başlıksız)"}
                </Link>
                <p className="break-all text-sm text-brand-charcoal dark:text-brand-slate sm:break-normal">
                  {formatPostDate(item.date, "tr")} · /blog/{item.slug}
                </p>
              </div>
              <div className="flex gap-2">
                {item.status === "yayinda" && (
                  <a className={secondaryButton} href={`/blog/${item.slug}`} target="_blank" rel="noreferrer">
                    Sitede gör
                  </a>
                )}
                <Link to={item.id} className={secondaryButton}>
                  Düzenle
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function BlogAdmin({ csrfToken, onUnauthorized }) {
  const reportError = useCallback(
    (error, fallback) => {
      if (error instanceof ApiError && error.status === 401) {
        onUnauthorized();
        return;
      }
      toast.error(error.message || fallback);
    },
    [onUnauthorized]
  );
  return (
    <Routes>
      <Route index element={<PostList csrfToken={csrfToken} reportError={reportError} />} />
      <Route path=":id" element={<PostEditor csrfToken={csrfToken} reportError={reportError} />} />
    </Routes>
  );
}
