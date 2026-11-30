// Teklif paneli ortak parçaları
import React from "react";

export const quoteUrl = (token) => `${window.location.origin}/teklif/${token}`;

export const STATUS_LABELS = { taslak: "Taslak", yayinda: "Yayında", iptal: "İptal" };

export function StatusBadges({ quote }) {
  const status = quote.status ?? quote.data?.status;
  const styles = {
    taslak: "bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100",
    yayinda: "bg-brand-mist text-brand-ink dark:bg-brand-panel dark:text-brand-sky",
    iptal: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  };
  return (
    <span className="flex flex-wrap gap-1.5">
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${styles[status]}`}>{STATUS_LABELS[status]}</span>
      {quote.acceptance && (
        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800 dark:bg-green-950 dark:text-green-200">
          Kabul edildi
        </span>
      )}
      {quote.expired && !quote.acceptance && (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Süresi doldu
        </span>
      )}
    </span>
  );
}
