// /teklif/:token — müşterinin teklifi açtığı sayfa (gizli link + erişim kodu).
// Ziyaretçiler bu dosyayı ana sayfada indirmez (App.jsx'te lazy yüklenir).
import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import QuoteDocument from "./QuoteDocument";
import { formatDateTime } from "./format";
import { quoteApi, storeAccess, storedAccess } from "./publicApi";

const TOKEN_PATTERN = /^[A-Za-z0-9]{22}$/;

const button =
  "rounded-lg bg-brand-deep px-5 py-2.5 font-semibold text-white hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-40";
const input =
  "w-full rounded-lg border border-brand-slate/70 bg-white px-3 py-2.5 text-[#111827] focus:outline-2 focus:outline-brand";

/** Başlık, arama motoru ve referrer ayarları: link (token) başka sitelere sızmasın. */
function usePageHead(title) {
  useEffect(() => {
    const previousTitle = document.title;
    const metas = [
      ["robots", "noindex, nofollow"],
      ["referrer", "no-referrer"],
    ].map(([name, content]) => {
      const meta = document.createElement("meta");
      meta.name = name;
      meta.content = content;
      document.head.appendChild(meta);
      return meta;
    });
    const hadDark = document.documentElement.classList.contains("dark");
    document.documentElement.classList.remove("dark"); // teklif her zaman açık temada
    return () => {
      document.title = previousTitle;
      metas.forEach((meta) => meta.remove());
      if (hadDark) document.documentElement.classList.add("dark");
    };
  }, []);
  useEffect(() => {
    document.title = title;
  }, [title]);
}

function Card({ children }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-8 text-[#374151] shadow-lg">
      <div className="mb-6 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" className="h-8 w-8" aria-hidden="true">
          <path
            fill="#1e87b4"
            d="M1003.8514,173.174C905.3471,82.2173,775.2055,26.8712,632.4968,26.8712c-307.37,0-556.5426,256.6343-556.5426,573.2091,0,261.247,169.6977,481.65,401.7474,550.7183Z"
          />
          <polygon fill="#82a1aa" points="1124.046 1173.129 609.642 1173.129 893.395 651.922 1124.042 651.922 1124.046 1173.129" />
        </svg>
        <span className="text-lg font-semibold text-brand-charcoal">G.Codes</span>
      </div>
      {children}
    </div>
  );
}

function CodeForm({ onSubmit, error, busy }) {
  const [code, setCode] = useState("");
  return (
    <Card>
      <h1 className="text-xl font-bold text-[#111827]">Teklifinizi görüntüleyin</h1>
      <p className="mt-2 text-sm">Size iletilen erişim kodunu girin.</p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(code);
        }}
      >
        <div>
          <label htmlFor="quote-code" className="mb-1 block text-sm font-semibold">
            Erişim kodu
          </label>
          <input
            id="quote-code"
            className={`${input} font-mono text-lg uppercase tracking-widest`}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="XXXX-XXXX-XXXX"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={30}
            required
            autoFocus
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" className={`${button} w-full`} disabled={busy || code.trim().length < 4}>
          {busy ? "Kontrol ediliyor…" : "Teklifi aç"}
        </button>
      </form>
    </Card>
  );
}

function AcceptForm({ quote, onAccept, busy, error }) {
  const { data } = quote;
  const alternatives = Boolean(data.packagesAreAlternatives) && data.packages.length > 1;
  const [packageId, setPackageId] = useState(alternatives ? "" : data.packages[0]?.id ?? "");
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const ready = name.trim().length >= 2 && confirm && (!alternatives || packageId);

  return (
    <section className="mx-auto mt-8 max-w-4xl rounded-2xl border-2 border-brand bg-white p-6 text-[#374151] sm:p-8 print:hidden">
      <h2 className="text-xl font-bold text-[#111827]">Teklifi onayla</h2>
      <p className="mt-1 text-sm">
        Onayladığınızda teklif bu haliyle kayıt altına alınır ve çalışmaya başlamak için sizinle iletişime geçilir.
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onAccept({ name: name.trim(), packageId: alternatives ? packageId : undefined, confirm });
        }}
      >
        {alternatives && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Seçtiğiniz paket</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {data.packages.map((pkg) => (
                <label
                  key={pkg.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${
                    packageId === pkg.id ? "border-brand bg-brand-mist" : "border-brand-slate/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="package"
                    value={pkg.id}
                    checked={packageId === pkg.id}
                    onChange={() => setPackageId(pkg.id)}
                    className="accent-brand-deep"
                  />
                  {pkg.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div>
          <label htmlFor="accept-name" className="mb-1 block text-sm font-semibold">
            Ad soyad
          </label>
          <input
            id="accept-name"
            className={input}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            maxLength={120}
            required
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={confirm}
            onChange={(event) => setConfirm(event.target.checked)}
            className="mt-1 accent-brand-deep"
          />
          <span>
            {data.client?.name} adına teklifi okuduğumu ve koşullarıyla kabul ettiğimi onaylıyorum.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <button type="submit" className={button} disabled={busy || !ready}>
          {busy ? "Kaydediliyor…" : "Teklifi kabul ediyorum"}
        </button>
      </form>
    </section>
  );
}

export default function QuotePage() {
  const { token = "" } = useParams();
  const validToken = TOKEN_PATTERN.test(token);
  const [state, setState] = useState(() =>
    !validToken ? { status: "missing" } : storedAccess(token) ? { status: "loading" } : { status: "code" }
  );
  const [access, setAccess] = useState(() => (validToken ? storedAccess(token) : null));
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const quote = state.quote;
  usePageHead(quote ? `${quote.number} · ${quote.data.title}` : "Teklif · G.Codes");

  const handleError = useCallback(
    (error) => {
      if (error.status === 404) setState({ status: "missing" });
      else if (error.status === 410) setState({ status: "expired", message: error.message });
      else if (error.status === 401) {
        storeAccess(token, null);
        setAccess(null);
        setState({ status: "code" });
      } else setFormError(error.message);
    },
    [token]
  );

  // Daha önce kod girildiyse (aynı sekmede) doğrudan aç
  useEffect(() => {
    if (state.status !== "loading" || !access) return;
    let cancelled = false;
    quoteApi
      .view(token, access)
      .then((result) => !cancelled && setState({ status: "ready", quote: result.quote }))
      .catch((error) => !cancelled && handleError(error));
    return () => {
      cancelled = true;
    };
  }, [state.status, access, token, handleError]);

  const unlock = async (code) => {
    setBusy(true);
    setFormError("");
    try {
      const result = await quoteApi.unlock(token, code);
      storeAccess(token, result.access);
      setAccess(result.access);
      setState({ status: "ready", quote: result.quote });
    } catch (error) {
      if (error.status === 401) setFormError(error.message);
      else handleError(error);
    } finally {
      setBusy(false);
    }
  };

  const accept = async (body) => {
    setBusy(true);
    setFormError("");
    try {
      const result = await quoteApi.accept(token, access, body);
      setState({ status: "ready", quote: result.quote, justAccepted: true });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (error.status === 409) {
        // Başka bir sekmede kabul edilmiş olabilir: güncel hali göster
        try {
          setState({ status: "ready", quote: (await quoteApi.view(token, access)).quote });
        } catch (inner) {
          handleError(inner);
        }
      } else handleError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#e9eff2] px-4 pb-16 pt-6 print:bg-white print:p-0">
      <style>{"@page { size: A4; margin: 14mm 12mm; }"}</style>

      {state.status === "missing" && (
        <Card>
          <h1 className="text-xl font-bold text-[#111827]">Teklif bulunamadı</h1>
          <p className="mt-2 text-sm">Linki eksiksiz kopyaladığınızdan emin olun ya da teklifi gönderen kişiyle iletişime geçin.</p>
        </Card>
      )}
      {state.status === "expired" && (
        <Card>
          <h1 className="text-xl font-bold text-[#111827]">Teklifin süresi doldu</h1>
          <p className="mt-2 text-sm">{state.message}</p>
        </Card>
      )}
      {state.status === "code" && <CodeForm onSubmit={unlock} error={formError} busy={busy} />}
      {state.status === "loading" && <p className="mt-16 text-center text-[#374151]">Teklif yükleniyor…</p>}

      {state.status === "ready" && quote && (
        <>
          <div className="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 print:hidden">
            <p className="text-sm text-[#4b5563]">
              {quote.acceptance
                ? `Kabul edildi · ${formatDateTime(quote.acceptance.acceptedAt)}`
                : "Teklifi inceleyip sayfanın sonundan onaylayabilirsiniz."}
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border border-brand-deep bg-white px-4 py-2 text-sm font-semibold text-brand-deep hover:bg-brand-mist"
            >
              PDF olarak indir
            </button>
          </div>

          {state.justAccepted && (
            <div role="status" className="mx-auto mb-4 max-w-4xl rounded-xl bg-brand-deep p-4 text-white print:hidden">
              Teşekkürler! Teklif kabulünüz kaydedildi. En kısa sürede sizinle iletişime geçeceğim.
            </div>
          )}

          <div className="mx-auto max-w-4xl overflow-hidden rounded-2xl shadow-lg print:max-w-none print:rounded-none print:shadow-none">
            <QuoteDocument data={quote.data} number={quote.number} acceptance={quote.acceptance} />
          </div>

          {!quote.acceptance && !quote.expired && (
            <AcceptForm quote={quote} onAccept={accept} busy={busy} error={formError} />
          )}
        </>
      )}
    </div>
  );
}
