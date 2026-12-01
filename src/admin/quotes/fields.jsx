// Teklif formlarının küçük yapı taşları.
import React, { useEffect, useId, useState } from "react";
import { useConfirm } from "../ConfirmDialog";

export const inputClass =
  "w-full rounded-md border border-brand-slate/60 bg-white px-3 py-2 text-[#1F2937] focus:outline-2 focus:outline-brand dark:bg-brand-panel dark:text-white disabled:opacity-60";
export const primaryButton =
  "rounded-md bg-brand-deep px-4 py-2 text-sm font-semibold text-white hover:bg-brand-ink disabled:opacity-40 disabled:cursor-not-allowed";
export const secondaryButton =
  "rounded-md border border-brand-slate/60 px-4 py-2 text-sm text-brand-deep dark:text-brand-sky hover:bg-brand-mist dark:hover:bg-brand-panel disabled:opacity-40 disabled:cursor-not-allowed";
export const smallButton =
  "rounded border border-brand-slate/60 px-2 py-1 text-xs text-brand-deep dark:text-brand-sky hover:bg-brand-mist dark:hover:bg-brand-panel disabled:opacity-30";
export const dangerButton =
  "rounded-md border border-red-400 px-4 py-2 text-sm text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950";

export function Field({ label, hint, children, className = "" }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {React.cloneElement(children, { id })}
      {hint && <p className="mt-1 text-xs text-brand-charcoal dark:text-brand-slate">{hint}</p>}
    </div>
  );
}

export function TextInput({ label, hint, value, onChange, className, ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <input className={inputClass} value={value ?? ""} onChange={(event) => onChange(event.target.value)} {...rest} />
    </Field>
  );
}

export function TextArea({ label, hint, value, onChange, rows = 3, className, ...rest }) {
  return (
    <Field label={label} hint={hint} className={className}>
      <textarea
        className={inputClass}
        rows={rows}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        {...rest}
      />
    </Field>
  );
}

export function NumberInput({ label, hint, value, onChange, className, ...rest }) {
  // Yazarken "12," gibi ara değerler kaybolmasın diye metin olarak tutulur
  const [text, setText] = useState(String(value ?? 0));
  useEffect(() => {
    if (Number(text.replace(",", ".")) !== value) setText(String(value ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field label={label} hint={hint} className={className}>
      <input
        className={inputClass}
        inputMode="decimal"
        value={text}
        onChange={(event) => {
          const next = event.target.value.replace(/[^\d.,]/g, "");
          setText(next);
          const parsed = Number(next.replace(",", "."));
          onChange(Number.isFinite(parsed) ? parsed : 0);
        }}
        {...rest}
      />
    </Field>
  );
}

export function Select({ label, value, onChange, options, className }) {
  return (
    <Field label={label} className={className}>
      <select className={inputClass} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </Field>
  );
}

const toLines = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Her satır bir madde. **kalın** desteklenir. */
export function LinesField({ label, hint = "Her satıra bir madde. **kalın** yazmak için iki yıldız kullanın.", value = [], onChange, rows = 5 }) {
  const [text, setText] = useState(value.join("\n"));
  useEffect(() => {
    if (JSON.stringify(toLines(text)) !== JSON.stringify(value)) setText(value.join("\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field label={label} hint={hint}>
      <textarea
        className={inputClass}
        rows={Math.max(rows, Math.min(value.length + 1, 14))}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange(toLines(event.target.value));
        }}
      />
    </Field>
  );
}

/** Ekle / sil / yukarı-aşağı taşı ile düzenlenen liste. */
export function ListEditor({ items = [], onChange, renderItem, createItem, addLabel, itemTitle, max = 50 }) {
  const confirm = useConfirm();
  const removeAt = async (index) => {
    const ok = await confirm({
      title: `“${itemTitle(items[index], index)}” silinsin mi?`,
      message: "Kaydedene kadar teklif değişmez.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (ok) onChange(items.filter((_, i) => i !== index));
  };
  const update = (index, next) => onChange(items.map((item, i) => (i === index ? next : item)));
  const move = (index, delta) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={index} className="rounded-lg border border-brand-slate/40 p-4 dark:border-brand-slate/30">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-brand-ink dark:text-brand-sky">{itemTitle(item, index)}</span>
            <div className="flex gap-1">
              <button type="button" className={smallButton} disabled={index === 0} onClick={() => move(index, -1)} aria-label="Yukarı taşı">
                ↑
              </button>
              <button
                type="button"
                className={smallButton}
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
                aria-label="Aşağı taşı"
              >
                ↓
              </button>
              <button
                type="button"
                className={`${smallButton} text-red-700 dark:text-red-300`}
                onClick={() => removeAt(index)}
              >
                Sil
              </button>
            </div>
          </div>
          {renderItem(item, (next) => update(index, next), index)}
        </div>
      ))}
      {items.length < max && (
        <button type="button" className={secondaryButton} onClick={() => onChange([...items, createItem(items)])}>
          + {addLabel}
        </button>
      )}
    </div>
  );
}

/** Başlık + maddeler bölümleri (paket kapsamı, garanti). */
export function SectionsEditor({ value = [], onChange, addLabel = "Bölüm ekle" }) {
  return (
    <ListEditor
      items={value}
      onChange={onChange}
      addLabel={addLabel}
      itemTitle={(section, index) => section.title || `Bölüm ${index + 1}`}
      createItem={() => ({ title: "", items: [] })}
      renderItem={(section, set) => (
        <div className="space-y-3">
          <TextInput label="Bölüm başlığı" value={section.title} onChange={(title) => set({ ...section, title })} />
          <LinesField label="Maddeler" value={section.items ?? []} onChange={(items) => set({ ...section, items })} rows={3} />
        </div>
      )}
    />
  );
}

export function ProviderFields({ value = {}, onChange }) {
  const set = (key) => (next) => onChange({ ...value, [key]: next });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextInput label="Ad / unvan" value={value.name} onChange={set("name")} />
      <TextInput label="E-posta" type="email" value={value.email} onChange={set("email")} />
      <TextInput label="Telefon" value={value.phone} onChange={set("phone")} />
      <TextInput label="Web" value={value.web} onChange={set("web")} placeholder="https://" />
    </div>
  );
}

export function Panel({ title, description, children }) {
  return (
    <section className="rounded-xl border border-brand-slate/30 bg-white p-5 shadow-sm dark:bg-brand-abyss">
      <h2 className="text-lg font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-brand-charcoal dark:text-brand-slate">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function ErrorList({ errors }) {
  if (!errors.length) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
      <p className="font-semibold">Kaydetmeden önce düzeltin:</p>
      <ul className="mt-2 list-disc pl-5">
        {errors.map((error) => (
          <li key={error.path}>
            {error.label || "Teklif"}: {error.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
