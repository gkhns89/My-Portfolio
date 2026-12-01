// Markdown düzenleyici: araç çubuğu (seçili metni biçimlendirir), görsel yükleme ve canlı önizleme.
// Önizleme sitedeki gösterimle aynı bileşen (blogShared Markdown) — ham HTML işlenmez.
import React, { useId, useRef, useState } from "react";
import { Markdown } from "../../blog/blogShared";
import { inputClass } from "../quotes/fields";

// [etiket, ekran okuyucu adı, işlem]
const ACTIONS = [
  ["B", "Kalın", { wrap: ["**", "**"], placeholder: "kalın metin" }],
  ["I", "İtalik", { wrap: ["_", "_"], placeholder: "italik metin" }],
  ["H2", "Başlık ekle (H2)", { prefix: "## ", placeholder: "Başlık" }],
  ["H3", "Alt başlık ekle (H3)", { prefix: "### ", placeholder: "Alt başlık" }],
  ["•", "Madde listesi", { prefix: "- ", placeholder: "madde" }],
  ["1.", "Numaralı liste", { prefix: "1. ", placeholder: "madde" }],
  ["❝", "Alıntı", { prefix: "> ", placeholder: "alıntı" }],
  ["</>", "Kod", { wrap: ["`", "`"], placeholder: "kod", block: ["```\n", "\n```"] }],
  ["🔗", "Bağlantı", { wrap: ["[", "](https://)"], placeholder: "bağlantı metni" }],
];

const toolButton =
  "min-w-9 rounded px-2 py-1 text-sm font-semibold text-brand-deep hover:bg-brand-mist disabled:opacity-40 dark:text-brand-sky dark:hover:bg-brand-panel";

export default function MarkdownEditor({ label, value = "", onChange, onUpload, rows = 18, hint }) {
  const id = useId();
  const textarea = useRef(null);
  const fileInput = useRef(null);
  const [tab, setTab] = useState("write"); // dar ekranda: write | preview
  const [uploading, setUploading] = useState(false);

  // Metni değiştirir ve seçimi/imleci yeniden yerleştirir
  const replace = (start, end, insert, selectFrom, selectTo) => {
    const next = value.slice(0, start) + insert + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      const el = textarea.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + selectFrom, start + selectTo);
    });
  };

  const apply = ({ wrap, prefix, placeholder, block }) => {
    const el = textarea.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);

    if (prefix) {
      // Seçili satırların başına ekle (seçim yoksa yeni satır)
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const text = value.slice(lineStart, end) || placeholder;
      const lines = text.split("\n").map((line, i) => (prefix === "1. " ? `${i + 1}. ` : prefix) + line);
      const insert = lines.join("\n");
      replace(lineStart, Math.max(end, lineStart), insert, insert.length, insert.length);
      return;
    }
    const [before, after] = block && selected.includes("\n") ? block : wrap;
    const inner = selected || placeholder;
    replace(start, end, before + inner + after, before.length, before.length + inner.length);
  };

  const uploadImage = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await onUpload(file);
      const el = textarea.current;
      const at = el?.selectionEnd ?? value.length;
      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      const insert = `${at > 0 && value[at - 1] !== "\n" ? "\n\n" : ""}![${alt}](${url})\n`;
      replace(at, at, insert, insert.length, insert.length);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const tabButton = (key, text) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === key}
      onClick={() => setTab(key)}
      className={`rounded-md px-3 py-1 text-sm font-semibold lg:hidden ${tab === key ? "bg-brand-deep text-white" : "text-brand-deep dark:text-brand-sky"}`}
    >
      {text}
    </button>
  );

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-end justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        <div role="tablist" aria-label={`${label} görünümü`} className="flex gap-1">
          {tabButton("write", "Yaz")}
          {tabButton("preview", "Önizleme")}
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className={tab === "write" ? "" : "hidden lg:block"}>
          <div role="toolbar" aria-label="Biçimlendirme" className="flex flex-wrap gap-0.5 rounded-t-md border border-b-0 border-brand-slate/60 bg-brand-paper p-1 dark:bg-brand-night">
            {ACTIONS.map(([text, name, action]) => (
              <button key={name} type="button" className={toolButton} title={name} aria-label={name} onClick={() => apply(action)}>
                {text}
              </button>
            ))}
            <button
              type="button"
              className={toolButton}
              title="Görsel ekle"
              aria-label="Görsel ekle"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? "…" : "🖼"}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(event) => uploadImage(event.target.files?.[0])}
            />
          </div>
          <textarea
            ref={textarea}
            id={id}
            rows={rows}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            spellCheck
            className={`${inputClass} rounded-t-none font-mono text-sm leading-relaxed`}
          />
          {hint && <p className="mt-1 text-xs text-brand-charcoal dark:text-brand-slate">{hint}</p>}
        </div>
        <div
          className={`${tab === "preview" ? "" : "hidden lg:block"} max-h-[38rem] overflow-y-auto rounded-md border border-brand-slate/40 bg-white p-4 dark:bg-brand-night`}
          aria-label={`${label} önizleme`}
        >
          {value.trim() ? <Markdown>{value}</Markdown> : <p className="text-sm text-brand-charcoal dark:text-brand-slate">Önizleme burada görünür.</p>}
        </div>
      </div>
    </div>
  );
}
