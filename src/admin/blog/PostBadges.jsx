// Yazı durumu ve dil rozetleri (liste ve düzenleyici)
import React from "react";

export const POST_STATUS = {
  taslak: { label: "Taslak", className: "bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100" },
  yayinda: { label: "Yayında", className: "bg-brand-mist text-brand-ink dark:bg-brand-panel dark:text-brand-sky" },
};

export function PostBadges({ status, languages = ["tr"] }) {
  const s = POST_STATUS[status] ?? POST_STATUS.taslak;
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>
      {languages.map((code) => (
        <span key={code} className="rounded border border-brand-slate/50 px-1.5 py-0.5 text-[11px] font-bold uppercase text-brand-charcoal dark:text-brand-slate">
          {code}
        </span>
      ))}
    </span>
  );
}
