// Teklif belgesi için biçimlendirme yardımcıları (panel önizlemesi ve müşteri sayfası ortak kullanır).
import React from "react";

export const KIND_LABELS = {
  "tek-seferlik": "Tek seferlik",
  aylik: "Aylık",
  yillik: "Yıllık",
};

export const KIND_SUFFIX = {
  "tek-seferlik": "",
  aylik: " / ay",
  yillik: " / yıl",
};

export const formatMoney = (amount, currency = "TRY") =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(Number(amount) || 0);

/** "2026-12-15" → "15 Aralık 2026" (saat dilimi kaymasın diye öğlen alınır). */
export const formatDay = (ymd) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd ?? "")) return ymd ?? "";
  return new Date(`${ymd}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
};

export const formatDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" }) : "";

/**
 * **kalın** işaretini destekleyen düz metin. HTML yorumlanmaz (dangerouslySetInnerHTML yok),
 * satır sonları korunur.
 */
export function RichText({ text, as: Tag = "span", className }) {
  if (!text) return null;
  const parts = String(text).split(/\*\*(.+?)\*\*/g);
  return (
    <Tag className={className}>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <strong key={index} className="font-semibold text-[#111827]">
            {part}
          </strong>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        )
      )}
    </Tag>
  );
}
