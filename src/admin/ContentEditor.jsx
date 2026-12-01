import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import bundledContent from "../content/site.json";
import { writeContentCache } from "../content/ContentContext";
import { ApiError, api } from "./api";
import { useConfirm } from "./ConfirmDialog";
import { ObjectField } from "./SchemaField";
import { SECTIONS, countErrors, schema, validateContent } from "./schemaUtils";

const primaryButton =
  "rounded-md bg-brand-deep px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink disabled:opacity-40 disabled:cursor-not-allowed";
const secondaryButton =
  "rounded-md border border-brand-slate/60 px-4 py-2 text-sm text-brand-deep dark:text-brand-sky hover:bg-brand-mist dark:hover:bg-brand-panel disabled:opacity-40 disabled:cursor-not-allowed";

const formatDate = (iso) =>
  new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });

export default function ContentEditor({ csrfToken, onUnauthorized }) {
  const confirm = useConfirm();
  const [loadState, setLoadState] = useState({ status: "loading" });
  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState(null); // son yayınlanan içeriğin JSON metni
  const [etag, setEtag] = useState(null);
  const [published, setPublished] = useState(false);
  // Seçili sekme adreste tutulur (/admin#projects): yenileyince aynı sekmede kalınır
  const [tab, setTabState] = useState(() => {
    const fromHash = window.location.hash.slice(1);
    return SECTIONS.some((section) => section.key === fromHash) ? fromHash : SECTIONS[0].key;
  });
  const setTab = (key) => {
    setTabState(key);
    window.history.replaceState(null, "", `#${key}`);
  };
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState(null);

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

  const load = useCallback(async () => {
    setLoadState({ status: "loading" });
    try {
      const { data, etag: currentEtag } = await api.getContent();
      const initial = data ?? bundledContent;
      setDraft(initial);
      setSaved(JSON.stringify(initial));
      setEtag(currentEtag);
      setPublished(Boolean(data));
      setLoadState({ status: "ready" });
    } catch (error) {
      setLoadState({ status: "error", message: error.message });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const errors = useMemo(() => (draft ? validateContent(draft) : {}), [draft]);
  const errorCount = Object.keys(errors).length;
  const dirty = draft !== null && JSON.stringify(draft) !== saved;

  // Yayınlanmamış değişiklik varken sayfadan çıkarken uyar
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const upload = useCallback(
    async (file) => {
      try {
        return (await api.uploadMedia(file, csrfToken)).url;
      } catch (error) {
        if (error.status === 401) onUnauthorized();
        throw error;
      }
    },
    [csrfToken, onUnauthorized]
  );

  const publish = async () => {
    setSaving(true);
    try {
      const { data } = await api.saveContent(draft, { csrfToken, etag });
      setSaved(JSON.stringify(draft));
      setEtag(data.etag);
      setPublished(true);
      setHistory(null);
      writeContentCache(draft);
      toast.success("Değişiklikler yayınlandı.");
    } catch (error) {
      const first = error.details?.errors?.[0];
      if (error.status === 422 && first) {
        toast.error(`Sunucu içeriği reddetti: ${first.path} — ${first.message}`);
      } else {
        reportError(error, "Kaydedilemedi.");
      }
    } finally {
      setSaving(false);
    }
  };

  // Repodaki site.json (build'e gömülü) yayındakinden farklıysa: geliştirici tarafında
  // eklenen içerik (ör. yeni projeler) panelden incelenip yayınlanabilsin
  const bundledJson = useMemo(() => JSON.stringify(bundledContent), []);
  const bundledDiffers = published && saved !== bundledJson;
  const loadBundled = async () => {
    const ok = await confirm({
      title: "Repodaki sürüm taslağa alınsın mı?",
      message: dirty
        ? "Yayınlanmamış değişiklikleriniz kaybolacak."
        : "İnceleyip “Yayınla”ya basana kadar sitede değişiklik olmaz.",
      confirmLabel: "Taslağa al",
      tone: dirty ? "danger" : "default",
    });
    if (ok) setDraft(structuredClone(bundledContent));
  };

  const discard = async () => {
    const ok = await confirm({
      title: "Değişiklikler silinsin mi?",
      message: "Yayınlanmamış tüm değişiklikler silinecek ve yayındaki içerik geri gelecek.",
      confirmLabel: "Değişiklikleri sil",
      tone: "danger",
    });
    if (ok) setDraft(JSON.parse(saved));
  };

  const loadHistory = async () => {
    try {
      setHistory(await api.history());
    } catch (error) {
      reportError(error, "Geçmiş alınamadı.");
    }
  };

  const restore = async (item) => {
    const ok = await confirm({
      title: `${formatDate(item.savedAt)} tarihli sürüm geri yüklensin mi?`,
      message: `Bu sürüm hemen yayınlanır.${dirty ? " Yayınlanmamış değişiklikleriniz kaybolacak." : ""}`,
      confirmLabel: "Geri yükle ve yayınla",
      tone: dirty ? "danger" : "default",
    });
    if (!ok) return;
    try {
      await api.restore(item.id, csrfToken);
      await load();
      setHistory(null);
      toast.success("Sürüm geri yüklendi.");
    } catch (error) {
      reportError(error, "Geri yüklenemedi.");
    }
  };

  if (loadState.status === "loading") return <p>İçerik yükleniyor…</p>;
  if (loadState.status === "error") {
    return (
      <div role="alert" className="space-y-3">
        <p>İçerik alınamadı: {loadState.message}</p>
        <button type="button" className={secondaryButton} onClick={load}>
          Tekrar dene
        </button>
      </div>
    );
  }

  const ctx = { errors, upload };
  const activeSection = SECTIONS.find((section) => section.key === tab);

  return (
    <div className="space-y-6">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-brand-slate/30 bg-brand-paper/95 px-4 py-3 backdrop-blur dark:bg-brand-night/95">
        <p className="text-sm" role="status">
          {!published && !dirty && "Sunucuda henüz yayınlanmış içerik yok — sitedeki mevcut içerik gösteriliyor. Yayınlayınca panelden yönetilmeye başlar."}
          {published && !dirty && "Tüm değişiklikler yayında."}
          {dirty && errorCount === 0 && "Yayınlanmamış değişiklikler var."}
          {dirty && errorCount > 0 && `${errorCount} alanda hata var — düzeltmeden yayınlanamaz.`}
        </p>
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={discard} disabled={!dirty || saving}>
            Geri al
          </button>
          <button
            type="button"
            className={primaryButton}
            onClick={publish}
            disabled={(!dirty && published) || errorCount > 0 || saving}
          >
            {saving ? "Yayınlanıyor…" : "Yayınla"}
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="İçerik bölümleri" className="flex flex-wrap gap-2">
        {SECTIONS.map((section) => {
          const count = countErrors(errors, `/${section.key}`);
          const selected = section.key === tab;
          return (
            <button
              key={section.key}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="editor-panel"
              onClick={() => setTab(section.key)}
              className={`rounded-full px-4 py-1.5 text-sm ${
                selected
                  ? "bg-brand-deep text-white"
                  : "border border-brand-slate/60 text-brand-deep dark:text-brand-sky hover:bg-brand-mist dark:hover:bg-brand-panel"
              }`}
            >
              {section.label}
              {count > 0 && (
                <span className="ml-2 rounded-full bg-red-600 px-1.5 text-xs text-white">{count}</span>
              )}
            </button>
          );
        })}
      </div>

      <section
        id="editor-panel"
        role="tabpanel"
        aria-label={activeSection.label}
        className="rounded-xl border border-brand-slate/30 bg-white p-5 shadow-sm dark:bg-brand-abyss"
      >
        <ObjectField
          node={schema.properties[tab]}
          value={draft[tab]}
          onChange={(next) => setDraft({ ...draft, [tab]: next })}
          path={`/${tab}`}
          ctx={ctx}
        />
      </section>

      {bundledDiffers && (
        <section className="space-y-3 rounded-xl border border-brand/40 bg-brand-mist/60 p-4 dark:bg-brand-panel/60">
          <h2 className="text-lg font-semibold">Repodaki sürüm farklı</h2>
          <p className="text-sm">
            Sitenin koduyla gelen içerik (<code>site.json</code>) yayındakinden farklı — örneğin geliştirme
            sırasında eklenen yeni projeler. Taslağa alıp sekmelerde inceleyebilir, uygunsa yayınlayabilirsiniz.
          </p>
          <button type="button" className={secondaryButton} onClick={loadBundled}>
            Repodaki sürümü taslağa al
          </button>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Geçmiş sürümler</h2>
        <p className="text-sm text-brand-charcoal dark:text-brand-slate">
          Her yayında önceki sürüm saklanır (son 30).
        </p>
        {history === null ? (
          <button type="button" className={secondaryButton} onClick={loadHistory}>
            Geçmişi göster
          </button>
        ) : history.length === 0 ? (
          <p className="text-sm">Henüz kayıtlı sürüm yok.</p>
        ) : (
          <ul className="divide-y divide-brand-slate/30 rounded-lg border border-brand-slate/30">
            {history.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                <span>{formatDate(item.savedAt)}</span>
                <button type="button" className={secondaryButton} onClick={() => restore(item)}>
                  Geri yükle
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
