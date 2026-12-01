import React, { useEffect, useState } from "react";
import { useConfirm } from "./ConfirmDialog";
import {
  HIDDEN_KEYS,
  LONG_TEXT_KEYS,
  createDefault,
  isLocalized,
  labelFor,
  resolve,
} from "./schemaUtils";

// content.schema.json'dan form üreten bileşenler. Her alan kendi JSON yolunu (path) bilir;
// doğrulama hataları ctx.errors[path] üzerinden gösterilir.

const inputClass = (error) =>
  `w-full rounded-md border bg-white dark:bg-brand-panel px-3 py-2 text-sm text-[#1F2937] dark:text-white focus:outline-2 focus:outline-brand ${
    error ? "border-red-500" : "border-brand-slate/60"
  }`;
const labelClass = "block mb-1 text-sm font-semibold text-[#1F2937] dark:text-[#e5e7eb]";
const buttonClass =
  "inline-flex items-center justify-center rounded-md border border-brand-slate/60 px-2.5 py-1 text-sm text-brand-deep dark:text-brand-sky hover:bg-brand-mist dark:hover:bg-brand-panel disabled:opacity-40 disabled:cursor-not-allowed";

const FieldError = ({ message }) =>
  message ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{message}</p> : null;

const fieldId = (path) => `field${path.replaceAll("/", "-")}`;

export function SchemaField({ name, node, value, onChange, path, ctx }) {
  if (isLocalized(node)) {
    return <LocalizedField name={name} node={node} value={value} onChange={onChange} path={path} ctx={ctx} />;
  }
  const r = resolve(node);
  if (r.type === "object") {
    return <ObjectField name={name} node={node} value={value} onChange={onChange} path={path} ctx={ctx} legend />;
  }
  if (r.type === "array") {
    return resolve(r.items).type === "object" ? (
      <ListField name={name} node={node} value={value} onChange={onChange} path={path} ctx={ctx} />
    ) : (
      <TagsField name={name} node={node} value={value} onChange={onChange} path={path} ctx={ctx} />
    );
  }
  if (name === "image") {
    return <ImageField name={name} node={node} value={value} onChange={onChange} path={path} ctx={ctx} />;
  }
  return <TextField name={name} node={node} value={value} onChange={onChange} path={path} ctx={ctx} />;
}

function TextField({ name, node, value, onChange, path, ctx }) {
  const id = fieldId(path);
  const error = ctx.errors[path];
  const multiline = LONG_TEXT_KEYS.has(name);
  const Tag = multiline ? "textarea" : "input";
  const typeProps = multiline
    ? { rows: 4 }
    : { type: resolve(node).format === "email" ? "email" : "text" };
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {labelFor(name, node, path)}
      </label>
      <Tag
        id={id}
        {...typeProps}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        className={inputClass(error)}
      />
      <FieldError message={error} />
    </div>
  );
}

function LocalizedField({ name, node, value, onChange, path, ctx }) {
  const multiline = LONG_TEXT_KEYS.has(name);
  const Tag = multiline ? "textarea" : "input";
  return (
    <fieldset>
      <legend className={labelClass}>{labelFor(name, node, path)}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {["tr", "en"].map((locale) => {
          const id = fieldId(`${path}/${locale}`);
          const error = ctx.errors[`${path}/${locale}`];
          return (
            <div key={locale}>
              <label htmlFor={id} lang={locale} className="block mb-1 text-xs uppercase tracking-wide text-brand-charcoal dark:text-brand-slate">
                {labelFor(locale)}
              </label>
              <Tag
                id={id}
                {...(multiline ? { rows: 4 } : { type: "text" })}
                lang={locale}
                value={value?.[locale] ?? ""}
                onChange={(event) => onChange({ ...value, [locale]: event.target.value })}
                aria-invalid={Boolean(error)}
                className={inputClass(error)}
              />
              <FieldError message={error} />
            </div>
          );
        })}
      </div>
      <FieldError message={ctx.errors[path]} />
    </fieldset>
  );
}

export function ObjectField({ name, node, value, onChange, path, ctx, legend = false }) {
  const r = resolve(node);
  const keys = Object.keys(r.properties ?? {}).filter((key) => !HIDDEN_KEYS.has(key));
  const fields = (
    <div className="space-y-5">
      {keys.map((key) => (
        <SchemaField
          key={key}
          name={key}
          node={r.properties[key]}
          value={value?.[key]}
          onChange={(next) => {
            // İsteğe bağlı alan boşaltılırsa tamamen kaldırılır (boş metin şemaya uymaz)
            const copy = { ...value, [key]: next };
            if (next === "" && !(r.required ?? []).includes(key)) delete copy[key];
            onChange(copy);
          }}
          path={`${path}/${key}`}
          ctx={ctx}
        />
      ))}
    </div>
  );
  if (!legend) return fields;
  return (
    <fieldset className="rounded-lg border border-brand-slate/40 p-4">
      <legend className="px-1 text-sm font-semibold text-brand-deep dark:text-brand-sky">
        {labelFor(name, node, path)}
      </legend>
      {fields}
    </fieldset>
  );
}

const itemTitle = (item, index) =>
  item?.title?.tr || item?.label?.tr || item?.id || `Öğe ${index + 1}`;

let keySeed = 0;
const nextKey = () => `k${keySeed++}`;

function ListField({ name, node, value, onChange, path, ctx }) {
  const confirm = useConfirm();
  const items = value ?? [];
  const itemNode = resolve(node).items;
  // Kimlik (id) düzenlenebildiği için React anahtarları ayrı tutulur; yoksa yazarken odak kaçar
  const [keys, setKeys] = useState(() => items.map(nextKey));
  const syncedKeys = keys.length === items.length ? keys : items.map((_, i) => keys[i] ?? nextKey());
  useEffect(() => {
    if (syncedKeys !== keys) setKeys(syncedKeys);
  }, [syncedKeys, keys]);

  const update = (index, next) => onChange(items.map((item, i) => (i === index ? next : item)));
  const move = (index, delta) => {
    const swap = (list) => {
      const copy = [...list];
      [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
      return copy;
    };
    setKeys(swap(syncedKeys));
    onChange(swap(items));
  };
  const remove = async (index) => {
    const ok = await confirm({
      title: `“${itemTitle(items[index], index)}” silinsin mi?`,
      message: "Öğe listeden kaldırılır; “Yayınla”ya basana kadar sitede değişiklik olmaz.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setKeys(syncedKeys.filter((_, i) => i !== index));
    onChange(items.filter((_, i) => i !== index));
  };
  const add = () => {
    setKeys([...syncedKeys, nextKey()]);
    onChange([...items, createDefault(itemNode)]);
  };

  return (
    <section>
      <h3 className={labelClass}>
        {labelFor(name, node, path)} <span className="font-normal text-brand-charcoal dark:text-brand-slate">({items.length})</span>
      </h3>
      <ol className="space-y-4">
        {items.map((item, index) => (
          <li key={syncedKeys[index]} className="rounded-lg border border-brand-slate/40 bg-white/60 dark:bg-brand-abyss/40 p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <strong className="text-brand-deep dark:text-brand-sky">{itemTitle(item, index)}</strong>
              <div className="flex gap-1">
                <button type="button" className={buttonClass} onClick={() => move(index, -1)} disabled={index === 0} aria-label="Yukarı taşı">
                  ↑
                </button>
                <button type="button" className={buttonClass} onClick={() => move(index, 1)} disabled={index === items.length - 1} aria-label="Aşağı taşı">
                  ↓
                </button>
                <button type="button" className={`${buttonClass} text-red-700 dark:text-red-400`} onClick={() => remove(index)}>
                  Sil
                </button>
              </div>
            </div>
            <ObjectField node={itemNode} value={item} onChange={(next) => update(index, next)} path={`${path}/${index}`} ctx={ctx} />
          </li>
        ))}
      </ol>
      <button type="button" className={`${buttonClass} mt-4`} onClick={add}>
        + Yeni ekle
      </button>
      <FieldError message={ctx.errors[path]} />
    </section>
  );
}

const parseTags = (text) =>
  text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

function TagsField({ name, node, value, onChange, path, ctx }) {
  const tags = value ?? [];
  const [text, setText] = useState(tags.join(", "));
  // Dışarıdan değişirse (geri al, geri yükle) metni eşitle; yazarken araya giren virgülü bozma
  useEffect(() => {
    if (parseTags(text).join("\u0000") !== tags.join("\u0000")) setText(tags.join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags.join("\u0000")]);
  const id = fieldId(path);
  const error = Object.entries(ctx.errors).find(([p]) => p === path || p.startsWith(`${path}/`))?.[1];
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {labelFor(name, node, path)}
      </label>
      <input
        id={id}
        type="text"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange(parseTags(event.target.value));
        }}
        aria-invalid={Boolean(error)}
        className={inputClass(error)}
      />
      <FieldError message={error} />
    </div>
  );
}

function ImageField({ name, node, value, onChange, path, ctx }) {
  const [status, setStatus] = useState({ uploading: false, error: "" });
  const id = fieldId(path);
  const error = ctx.errors[path] || status.error;

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setStatus({ uploading: true, error: "" });
    try {
      onChange(await ctx.upload(file));
      setStatus({ uploading: false, error: "" });
    } catch (uploadError) {
      setStatus({ uploading: false, error: uploadError.message });
    }
  };

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {labelFor(name, node, path)}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {value ? (
          <img src={value} alt="" className="h-24 w-36 shrink-0 rounded-md border border-brand-slate/40 object-cover" />
        ) : null}
        <div className="flex-1 space-y-2">
          <input
            id={id}
            type="text"
            value={value ?? ""}
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={Boolean(error)}
            className={inputClass(error)}
          />
          <label className={`${buttonClass} cursor-pointer`}>
            {status.uploading ? "Yükleniyor…" : "Görsel yükle"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={handleFile}
              disabled={status.uploading}
            />
          </label>
        </div>
      </div>
      <FieldError message={error} />
    </div>
  );
}
