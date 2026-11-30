// Panel > Teklifler: liste, düzenleyici ve varsayılanlar (/admin/teklifler/*)
import React, { useCallback, useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { ApiError, api } from "../api";
import QuoteEditor from "./QuoteEditor";
import QuoteSettings from "./QuoteSettings";
import { copyText, primaryButton, secondaryButton } from "./fields";
import { StatusBadges, quoteUrl } from "./shared";
import { formatDateTime, formatDay } from "../../quotes/format";

function QuotesList({ csrfToken, reportError, onCreated }) {
  const [items, setItems] = useState(null);
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.quotes().then(setItems, (error) => {
      setItems([]);
      reportError(error, "Teklifler yüklenemedi.");
    });
  }, [reportError]);

  const create = async () => {
    setCreating(true);
    try {
      const { quote, code } = await api.createQuote(csrfToken);
      onCreated(quote.id, code);
      navigate(quote.id);
    } catch (error) {
      reportError(error, "Teklif oluşturulamadı.");
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Teklifler</h1>
          <p className="text-sm text-brand-charcoal dark:text-brand-slate">
            Müşteri teklifi gizli link + erişim koduyla açar; açılınca ve kabul edilince e-posta gelir.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="ayarlar" className={secondaryButton}>
            Varsayılanlar
          </Link>
          <button type="button" className={primaryButton} onClick={create} disabled={creating}>
            {creating ? "Oluşturuluyor…" : "+ Yeni teklif"}
          </button>
        </div>
      </div>

      {items === null && <p>Yükleniyor…</p>}
      {items?.length === 0 && (
        <p className="rounded-xl border border-dashed border-brand-slate/60 p-8 text-center text-brand-charcoal dark:text-brand-slate">
          Henüz teklif yok. “Yeni teklif” ile başlayın.
        </p>
      )}
      {items?.length > 0 && (
        <ul className="divide-y divide-brand-slate/20 overflow-hidden rounded-xl border border-brand-slate/30 bg-white dark:bg-brand-abyss">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-brand-charcoal dark:text-brand-slate">{item.number}</span>
                  <StatusBadges quote={item} />
                </div>
                <Link to={item.id} className="mt-1 block truncate font-semibold text-brand-deep hover:underline dark:text-brand-sky">
                  {item.title}
                </Link>
                <p className="text-sm text-brand-charcoal dark:text-brand-slate">
                  {item.clientName} · {formatDay(item.validUntil)} tarihine kadar geçerli
                </p>
                <p className="text-xs text-brand-charcoal dark:text-brand-slate">
                  {item.acceptance
                    ? `${item.acceptance.name} kabul etti · ${formatDateTime(item.acceptance.acceptedAt)}`
                    : item.tracking.views
                      ? `${item.tracking.views} kez görüntülendi · son ${formatDateTime(item.tracking.lastViewAt)}`
                      : "Henüz açılmadı"}
                </p>
              </div>
              <div className="flex gap-2">
                {item.status === "yayinda" && (
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={async () =>
                      toast.success((await copyText(quoteUrl(item.token))) ? "Link kopyalandı." : quoteUrl(item.token))
                    }
                  >
                    Linki kopyala
                  </button>
                )}
                <Link to={item.id} className={secondaryButton}>
                  Aç
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function QuotesAdmin({ csrfToken, onUnauthorized }) {
  // Erişim kodu yalnızca oluşturulduğu / yenilendiği an bilinir; sunucuda hash'i durur
  const [revealed, setRevealed] = useState(null); // { id, code }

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

  const shared = { csrfToken, reportError };
  const onCreated = (id, code) => setRevealed({ id, code });

  return (
    <Routes>
      <Route index element={<QuotesList {...shared} onCreated={onCreated} />} />
      <Route path="ayarlar" element={<QuoteSettings {...shared} />} />
      <Route
        path=":id"
        element={
          <QuoteEditor {...shared} revealed={revealed} onCodeRevealed={onCreated} onDismissCode={() => setRevealed(null)} />
        }
      />
    </Routes>
  );
}
