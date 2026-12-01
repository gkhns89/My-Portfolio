// Tek yazının düzenleyicisi (/admin/blog/:id)
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ApiError, api } from "../api";
import { useConfirm } from "../ConfirmDialog";
import {
  ErrorList,
  Field,
  Panel,
  Select,
  TextArea,
  TextInput,
  dangerButton,
  inputClass,
  primaryButton,
  secondaryButton,
} from "../quotes/fields";
import { serverErrors, validatePost } from "../quotes/validation";
import { PostBadges } from "./PostBadges";
import MarkdownEditor from "./MarkdownEditor";

const STATUS_OPTIONS = [
  ["taslak", "Taslak — sitede görünmez"],
  ["yayinda", "Yayında — /blog'da görünür"],
];

/** Sunucudaki slugify ile aynı (public/api/lib/blog.php) */
export const slugify = (text) => {
  const map = { ç: "c", ğ: "g", ı: "i", İ: "i", I: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };
  const slug = text
    .replace(/[çğıİIöşüÇĞÖŞÜ]/g, (ch) => map[ch])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return slug || "yazi";
};

const languagesOf = (data) => (data.title?.en?.trim() && data.body?.en?.trim() ? ["tr", "en"] : ["tr"]);

function TagsInput({ value = [], onChange }) {
  const [text, setText] = useState(value.join(", "));
  useEffect(() => {
    const parsed = text.split(",").map((t) => t.trim()).filter(Boolean);
    if (JSON.stringify(parsed) !== JSON.stringify(value)) setText(value.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field label="Etiketler" hint="Virgülle ayırın (en fazla 10).">
      <input
        className={inputClass}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange(event.target.value.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 10));
        }}
      />
    </Field>
  );
}

function CoverField({ value, alt, onChange, onAltChange, onUpload }) {
  const [uploading, setUploading] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">Kapak görseli</p>
      {value ? (
        <img src={value} alt="" className="aspect-[16/9] w-full max-w-md rounded-lg border border-brand-slate/30 object-cover object-top" />
      ) : (
        <p className="text-sm text-brand-charcoal dark:text-brand-slate">Kapak yok — listede ve paylaşımda logo kullanılır.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className={`${secondaryButton} cursor-pointer`}>
          {uploading ? "Yükleniyor…" : value ? "Değiştir" : "Görsel yükle"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            disabled={uploading}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                onChange(await onUpload(file));
              } finally {
                setUploading(false);
                event.target.value = "";
              }
            }}
          />
        </label>
        {value && (
          <button type="button" className={secondaryButton} onClick={() => onChange("")}>
            Kaldır
          </button>
        )}
      </div>
      <TextInput label="Kapak açıklaması (alt metin)" value={alt} onChange={onAltChange} hint="Görseli göremeyenler için kısa açıklama." />
    </div>
  );
}

export default function PostEditor({ csrfToken, reportError }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [post, setPost] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [lang, setLang] = useState("tr");
  // Adres, kullanıcı elle değiştirene kadar Türkçe başlıktan üretilir
  const [slugLocked, setSlugLocked] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api.getPost(id).then(
      (loaded) => {
        if (cancelled) return;
        setPost(loaded);
        setDraft(loaded.data);
        setSlugLocked(Boolean(loaded.publishedAt) || !/^yeni-yazi(-\d+)?$/.test(loaded.data.slug));
      },
      (error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) setMissing(true);
        else reportError(error, "Yazı yüklenemedi.");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [id, reportError]);

  const dirty = useMemo(() => post && JSON.stringify(draft) !== JSON.stringify(post.data), [post, draft]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (missing) {
    return (
      <p>
        Yazı bulunamadı.{" "}
        <Link to=".." className="text-brand-deep underline dark:text-brand-sky">
          Yazılara dön
        </Link>
      </p>
    );
  }
  if (!post || !draft) return <p>Yükleniyor…</p>;

  const set = (key) => (value) => setDraft({ ...draft, [key]: value });
  const setLocalized = (key) => (value) => {
    const next = { ...draft, [key]: { ...draft[key], [lang]: value } };
    if (key === "title" && lang === "tr" && !slugLocked) next.slug = slugify(value);
    setDraft(next);
  };
  const upload = async (file) => {
    try {
      return (await api.uploadMedia(file, csrfToken)).url;
    } catch (error) {
      reportError(error, "Görsel yüklenemedi.");
      throw error;
    }
  };

  const save = async () => {
    const found = validatePost(draft);
    setErrors(found);
    if (found.length) {
      toast.error("Yazıda düzeltilmesi gereken alanlar var.");
      return;
    }
    setBusy(true);
    try {
      const saved = await api.savePost(post.id, draft, csrfToken);
      setPost(saved);
      setDraft(saved.data);
      setSlugLocked(true);
      toast.success(saved.data.status === "yayinda" ? "Kaydedildi — yazı yayında." : "Taslak kaydedildi.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) setErrors(serverErrors(error.details));
      reportError(error, "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `“${draft.title.tr || "Başlıksız yazı"}” silinsin mi?`,
      message: post.publishedAt ? "Yazı sitedeki adresinden kalkar. Bu işlem geri alınamaz." : "Bu işlem geri alınamaz.",
      confirmLabel: "Yazıyı sil",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.deletePost(post.id, csrfToken);
      toast.success("Yazı silindi.");
      navigate("..");
    } catch (error) {
      reportError(error, "Silinemedi.");
    }
  };

  const published = post.data.status === "yayinda";
  const saveButton = (
    <button type="button" className={primaryButton} onClick={save} disabled={busy || !dirty}>
      {busy ? "Kaydediliyor…" : dirty ? "Kaydet" : "Kaydedildi"}
    </button>
  );

  return (
    <div className="space-y-6">
      <div>
        <Link to=".." className="text-sm text-brand-deep underline dark:text-brand-sky">
          ← Yazılar
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{post.data.title.tr || "Başlıksız yazı"}</h1>
          <PostBadges status={post.data.status} languages={languagesOf(post.data)} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Dil" className="flex gap-1 rounded-lg bg-white p-1 dark:bg-brand-abyss">
          {[
            ["tr", "Türkçe"],
            ["en", "English (isteğe bağlı)"],
          ].map(([code, label]) => (
            <button
              key={code}
              type="button"
              role="tab"
              aria-selected={lang === code}
              onClick={() => setLang(code)}
              className={`rounded-md px-4 py-1.5 text-sm font-semibold ${lang === code ? "bg-brand-deep text-white" : "text-brand-deep dark:text-brand-sky"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {published && (
            <a className={secondaryButton} href={`/blog/${post.data.slug}`} target="_blank" rel="noreferrer">
              Sitede gör
            </a>
          )}
          <button type="button" className={dangerButton} onClick={remove} disabled={busy}>
            Sil
          </button>
          {saveButton}
        </div>
      </div>

      <ErrorList errors={errors} />

      <Panel title={lang === "tr" ? "Yazı (Türkçe)" : "Yazı (English)"} description={lang === "en" ? "İngilizce isteğe bağlı: başlık ve metni birlikte doldurun ya da ikisini de boş bırakın. Boşsa İngilizce ziyaretçi Türkçe sürümü görür." : undefined}>
        <TextInput label="Başlık" value={draft.title[lang] ?? ""} onChange={setLocalized("title")} />
        <TextArea
          label="Özet"
          value={draft.summary[lang] ?? ""}
          onChange={setLocalized("summary")}
          rows={2}
          hint="Listede ve paylaşım önizlemesinde görünür (en fazla 400 karakter)."
          maxLength={400}
        />
        <MarkdownEditor
          label="Metin"
          value={draft.body[lang] ?? ""}
          onChange={setLocalized("body")}
          onUpload={upload}
          hint="## başlık, **kalın**, _italik_, - madde, [bağlantı](https://…). Görsel için 🖼 düğmesini kullanın."
        />
      </Panel>

      <Panel title="Yayın ve adres">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Durum" value={draft.status} onChange={set("status")} options={STATUS_OPTIONS} />
          <TextInput label="Tarih" type="date" value={draft.date} onChange={set("date")} />
        </div>
        <TextInput
          label="Adres"
          value={draft.slug}
          onChange={(value) => {
            setSlugLocked(true);
            set("slug")(value.toLowerCase());
          }}
          hint={`gokhan.codes/blog/${draft.slug}${!slugLocked ? " — Türkçe başlıktan otomatik oluşuyor" : ""}${post.publishedAt ? " · Yayındaki bir yazının adresini değiştirmek eski paylaşılan linkleri bozar." : ""}`}
          spellCheck={false}
        />
        <TagsInput value={draft.tags ?? []} onChange={set("tags")} />
      </Panel>

      <Panel title="Kapak">
        <CoverField
          value={draft.cover ?? ""}
          alt={draft.coverAlt?.[lang] ?? ""}
          onChange={set("cover")}
          onAltChange={(value) => set("coverAlt")({ ...(draft.coverAlt ?? { tr: "" }), [lang]: value })}
          onUpload={upload}
        />
      </Panel>

      <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-brand-slate/30 bg-brand-paper/95 px-4 py-3 dark:bg-brand-night/95">
        {saveButton}
      </div>
    </div>
  );
}
