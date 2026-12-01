// Tek teklifin düzenleyicisi (/admin/teklifler/:id)
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { ApiError, api } from "../api";
import { useConfirm } from "../ConfirmDialog";
import QuoteDocument from "../../quotes/QuoteDocument";
import { KIND_LABELS, formatDateTime } from "../../quotes/format";
import {
  ErrorList,
  ListEditor,
  LinesField,
  NumberInput,
  Panel,
  ProviderFields,
  SectionsEditor,
  Select,
  TextArea,
  TextInput,
  copyText,
  dangerButton,
  primaryButton,
  secondaryButton,
} from "./fields";
import { StatusBadges, quoteUrl } from "./shared";
import { serverErrors, validate } from "./validation";

const STATUS_OPTIONS = [
  ["taslak", "Taslak — müşteri açamaz"],
  ["yayinda", "Yayında — link + kodla açılır"],
  ["iptal", "İptal — link artık açılmaz"],
];
const CURRENCY_OPTIONS = [
  ["TRY", "TL (₺)"],
  ["USD", "Dolar ($)"],
  ["EUR", "Euro (€)"],
];
const KIND_OPTIONS = Object.entries(KIND_LABELS);

const nextPackageId = (packages) => {
  const used = new Set(packages.map((pkg) => pkg.id));
  let n = packages.length + 1;
  while (used.has(`paket-${n}`)) n += 1;
  return `paket-${n}`;
};

const shareMessage = (quote, code) =>
  `Merhaba, ${quote.data.title} teklifimizi aşağıdaki linkten inceleyebilirsiniz.\n\n${quoteUrl(quote.token)}\nErişim kodu: ${code}\n\nTeklif ${quote.data.validUntil.split("-").reverse().join(".")} tarihine kadar geçerlidir.`;

function CodeBanner({ quote, code, onDismiss }) {
  return (
    <div className="rounded-xl border-2 border-brand bg-brand-mist p-4 text-brand-ink dark:bg-brand-panel dark:text-brand-ice">
      <p className="text-sm font-semibold">Erişim kodu — yalnızca şimdi gösteriliyor, bir yere not edin:</p>
      <p className="my-2 select-all font-mono text-2xl font-bold tracking-widest">{code}</p>
      <p className="text-sm">
        Kaybederseniz “Kodu yenile” ile yenisini oluşturabilirsiniz.
        {quote.data.status !== "yayinda" && " Müşterinin açabilmesi için teklifin durumunu “Yayında” yapıp kaydedin."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryButton}
          onClick={async () =>
            toast.success((await copyText(shareMessage(quote, code))) ? "Link ve kod kopyalandı." : "Kopyalanamadı.")
          }
        >
          Link + kodu mesaj olarak kopyala
        </button>
        <button type="button" className={secondaryButton} onClick={onDismiss}>
          Not ettim, gizle
        </button>
      </div>
    </div>
  );
}

function Tracking({ quote }) {
  const { tracking, acceptance } = quote;
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
      <dt className="text-brand-charcoal dark:text-brand-slate">Görüntülenme</dt>
      <dd>
        {tracking.views
          ? `${tracking.views} kez · ilk ${formatDateTime(tracking.firstViewAt)} · son ${formatDateTime(tracking.lastViewAt)}`
          : "Henüz açılmadı"}
      </dd>
      {acceptance && (
        <>
          <dt className="text-brand-charcoal dark:text-brand-slate">Kabul</dt>
          <dd>
            {acceptance.name} · {formatDateTime(acceptance.acceptedAt)}
            {acceptance.packageId &&
              ` · ${acceptance.snapshot.packages.find((pkg) => pkg.id === acceptance.packageId)?.name ?? acceptance.packageId}`}
          </dd>
        </>
      )}
      {quote.sent?.length > 0 && (
        <>
          <dt className="text-brand-charcoal dark:text-brand-slate">E-postayla</dt>
          <dd>
            {quote.sent
              .slice(-3)
              .reverse()
              .map((entry) => `${formatDateTime(entry.at)} → ${entry.to}${entry.withCode ? " (kodlu)" : " (yalnız link)"}`)
              .join(" · ")}
          </dd>
        </>
      )}
      <dt className="text-brand-charcoal dark:text-brand-slate">Oluşturuldu</dt>
      <dd>{formatDateTime(quote.createdAt)}</dd>
    </dl>
  );
}

/** Teklifi müşteriye e-postayla gönderme kutusu (kaydettikten sonra sorulur ya da düğmeyle açılır). */
function SendPanel({ quote, knownCode, prompt, onSend, onClose, busy }) {
  const [to, setTo] = useState(quote.data.client?.email ?? "");
  // Sunucu kodu bilmez (yalnız hash): panelde görünüyorsa o eklenir; yoksa yeni kod ya da yalnız link
  const [mode, setMode] = useState(knownCode ? "known" : "link");
  const ref = useRef(null);
  useEffect(() => ref.current?.scrollIntoView?.({ behavior: "smooth", block: "center" }), []);

  const options = [
    knownCode && ["known", `Ekranda görünen kodu ekle (${knownCode})`],
    ["new", "Yeni kod oluştur ve ekle — eski kod geçersiz olur"],
    ["link", "Yalnız link gönder — kodu ayrıca (WhatsApp, telefon) iletirim"],
  ].filter(Boolean);

  return (
    <section
      ref={ref}
      aria-label="E-postayla gönder"
      className="rounded-xl border-2 border-brand bg-white p-5 shadow-sm dark:bg-brand-abyss"
    >
      <h2 className="text-lg font-semibold">{prompt ? "Teklif müşteriye e-postayla gönderilsin mi?" : "Teklifi e-postayla gönder"}</h2>
      <p className="mt-1 text-sm text-brand-charcoal dark:text-brand-slate">
        E-postada teklif linki ve geçerlilik tarihi yer alır; müşteri yanıtlarsa yanıt teklifteki “Hazırlayan” e-postasına gelir.
      </p>
      <form
        className="mt-4 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSend({ to: to.trim(), ...(mode === "known" ? { code: knownCode } : mode === "new" ? { newCode: true } : {}) });
        }}
      >
        <TextInput label="Alıcı" type="email" value={to} onChange={setTo} required />
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Erişim kodu</legend>
          <div className="space-y-1.5">
            {options.map(([value, label]) => (
              <label key={value} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="send-code"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="mt-1 accent-brand-deep"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={busy || !to.trim()}>
            {busy ? "Gönderiliyor…" : "Gönder"}
          </button>
          <button type="button" className={secondaryButton} onClick={onClose} disabled={busy}>
            {prompt ? "Şimdi değil" : "Vazgeç"}
          </button>
        </div>
      </form>
    </section>
  );
}

function QuoteForm({ draft, setDraft }) {
  const set = (key) => (value) => setDraft({ ...draft, [key]: value });
  const setIn = (key, sub) => (value) => setDraft({ ...draft, [key]: { ...draft[key], [sub]: value } });
  const timeline = draft.timeline ?? {};

  return (
    <div className="space-y-6">
      <Panel title="Genel">
        <Select label="Durum" value={draft.status} onChange={set("status")} options={STATUS_OPTIONS} />
        <TextInput label="Teklif başlığı" value={draft.title} onChange={set("title")} placeholder="Kurumsal Web Sitesi Teklifi" />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput label="Tarih" type="date" value={draft.date} onChange={set("date")} />
          <TextInput label="Geçerlilik (son gün)" type="date" value={draft.validUntil} onChange={set("validUntil")} />
          <Select label="Para birimi" value={draft.currency} onChange={set("currency")} options={CURRENCY_OPTIONS} />
        </div>
        <TextArea
          label="Giriş metni"
          value={draft.intro}
          onChange={set("intro")}
          rows={4}
          hint="Teklifin başında görünür. **kalın** desteklenir."
        />
      </Panel>

      <Panel title="Müşteri">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Firma / müşteri adı" value={draft.client.name} onChange={setIn("client", "name")} />
          <TextInput label="Yetkili kişi" value={draft.client.contactName} onChange={setIn("client", "contactName")} />
          <TextInput label="E-posta" type="email" value={draft.client.email} onChange={setIn("client", "email")} />
          <TextInput label="Telefon" value={draft.client.phone} onChange={setIn("client", "phone")} />
          <TextInput
            label="Web sitesi"
            value={draft.client.website}
            onChange={setIn("client", "website")}
            placeholder="https://"
            className="sm:col-span-2"
          />
        </div>
        <TextArea label="Müşteri / proje hakkında" value={draft.client.about} onChange={setIn("client", "about")} />
      </Panel>

      <Panel title="Paketler" description="En az bir paket gerekir. Fiyatlar KDV notuyla birlikte gösterilir.">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 accent-brand-deep"
            checked={Boolean(draft.packagesAreAlternatives)}
            onChange={(event) => set("packagesAreAlternatives")(event.target.checked)}
          />
          <span>
            <strong>Paketler alternatif</strong> — müşteri kabul ederken birini seçer. (İşaretli değilse tüm paketler birlikte
            kabul edilir; ör. kurulum + aylık bakım.)
          </span>
        </label>
        <ListEditor
          items={draft.packages}
          onChange={set("packages")}
          addLabel="Paket ekle"
          max={10}
          itemTitle={(pkg, index) => pkg.name || `Paket ${index + 1}`}
          createItem={(packages) => ({ id: nextPackageId(packages), name: "", kind: "tek-seferlik", price: 0, description: "", sections: [] })}
          renderItem={(pkg, setPkg) => (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <TextInput label="Paket adı" value={pkg.name} onChange={(name) => setPkg({ ...pkg, name })} />
                <Select label="Ücret türü" value={pkg.kind} onChange={(kind) => setPkg({ ...pkg, kind })} options={KIND_OPTIONS} />
                <NumberInput label="Fiyat" value={pkg.price} onChange={(price) => setPkg({ ...pkg, price })} />
              </div>
              <TextArea label="Açıklama" value={pkg.description} onChange={(description) => setPkg({ ...pkg, description })} rows={2} />
              <div>
                <p className="mb-2 text-sm font-semibold">Kapsam bölümleri</p>
                <SectionsEditor value={pkg.sections ?? []} onChange={(sections) => setPkg({ ...pkg, sections })} />
              </div>
            </div>
          )}
        />
        <TextInput label="KDV notu" value={draft.vatNote} onChange={set("vatNote")} />
      </Panel>

      <Panel title="İsteğe bağlı ek hizmetler">
        <ListEditor
          items={draft.extras ?? []}
          onChange={set("extras")}
          addLabel="Ek hizmet ekle"
          itemTitle={(extra, index) => extra.name || `Ek hizmet ${index + 1}`}
          createItem={() => ({ name: "", price: 0, unit: "", note: "" })}
          renderItem={(extra, setExtra) => (
            <div className="grid gap-4 sm:grid-cols-4">
              <TextInput label="Hizmet" value={extra.name} onChange={(name) => setExtra({ ...extra, name })} className="sm:col-span-2" />
              <NumberInput label="Fiyat" value={extra.price} onChange={(price) => setExtra({ ...extra, price })} />
              <TextInput label="Birim" value={extra.unit} onChange={(unit) => setExtra({ ...extra, unit })} placeholder="ay, sayfa, adet" />
              <TextInput label="Not" value={extra.note} onChange={(note) => setExtra({ ...extra, note })} className="sm:col-span-4" />
            </div>
          )}
        />
      </Panel>

      <Panel title="Proje süreci">
        <TextArea label="Açıklama" value={timeline.intro} onChange={(intro) => set("timeline")({ ...timeline, intro })} rows={2} />
        <ListEditor
          items={timeline.steps ?? []}
          onChange={(steps) => set("timeline")({ ...timeline, steps })}
          addLabel="Aşama ekle"
          itemTitle={(step, index) => `${index + 1}. ${step.phase || "Aşama"}`}
          createItem={() => ({ phase: "", description: "", duration: "" })}
          renderItem={(step, setStep) => (
            <div className="grid gap-4 sm:grid-cols-3">
              <TextInput label="Aşama" value={step.phase} onChange={(phase) => setStep({ ...step, phase })} className="sm:col-span-2" />
              <TextInput label="Süre" value={step.duration} onChange={(duration) => setStep({ ...step, duration })} placeholder="1 hafta" />
              <TextInput
                label="Açıklama"
                value={step.description}
                onChange={(description) => setStep({ ...step, description })}
                className="sm:col-span-3"
              />
            </div>
          )}
        />
        <TextInput label="Toplam süre" value={timeline.total} onChange={(total) => set("timeline")({ ...timeline, total })} placeholder="Toplam: 3–4 hafta" />
      </Panel>

      <Panel title="Koşullar" description="Yeni teklifler “Varsayılanlar” sayfasındaki metinlerle başlar; burada bu teklif için değiştirebilirsiniz.">
        <LinesField label="Ödeme koşulları" value={draft.payment ?? []} onChange={set("payment")} rows={3} />
        <div>
          <p className="mb-2 text-sm font-semibold">Garanti ve destek</p>
          <SectionsEditor value={draft.warranty ?? []} onChange={set("warranty")} />
        </div>
        <TextArea label="Garanti notu" value={draft.warrantyNote} onChange={set("warrantyNote")} rows={2} />
        <LinesField label="Genel koşullar" value={draft.terms ?? []} onChange={set("terms")} />
        <LinesField label="Neden G.Codes?" value={draft.whyUs ?? []} onChange={set("whyUs")} />
      </Panel>

      <Panel title="Hazırlayan">
        <ProviderFields value={draft.provider} onChange={set("provider")} />
      </Panel>

      <Panel title="İç not" description="Yalnızca panelde görünür; müşteriye hiçbir zaman gönderilmez.">
        <TextArea label="Not" value={draft.internalNote} onChange={set("internalNote")} />
      </Panel>
    </div>
  );
}

export default function QuoteEditor({ csrfToken, reportError, revealed, onCodeRevealed, onDismissCode }) {
  const confirm = useConfirm();
  const { id } = useParams();
  const navigate = useNavigate();
  const [quote, setQuote] = useState(null);
  const [draft, setDraft] = useState(null);
  const [view, setView] = useState("edit");
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [sendPanel, setSendPanel] = useState(null); // null | { prompt: bool }

  useEffect(() => {
    let cancelled = false;
    api.getQuote(id).then(
      (loaded) => {
        if (cancelled) return;
        setQuote(loaded);
        setDraft(loaded.data);
      },
      (error) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 404) setMissing(true);
        else reportError(error, "Teklif yüklenemedi.");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [id, reportError]);

  const dirty = useMemo(() => quote && JSON.stringify(draft) !== JSON.stringify(quote.data), [quote, draft]);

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
        Teklif bulunamadı. <Link to=".." className="text-brand-deep underline dark:text-brand-sky">Tekliflere dön</Link>
      </p>
    );
  }
  if (!quote || !draft) return <p>Yükleniyor…</p>;

  const locked = Boolean(quote.acceptance);
  const code = revealed?.id === quote.id ? revealed.code : null;

  const save = async () => {
    const found = validate("quote", draft);
    setErrors(found);
    if (found.length) {
      toast.error("Teklifte düzeltilmesi gereken alanlar var.");
      return;
    }
    setBusy(true);
    try {
      const wasPublished = quote.data.status === "yayinda";
      const saved = await api.saveQuote(quote.id, draft, csrfToken);
      setQuote(saved);
      setDraft(saved.data);
      toast.success(saved.data.status === "yayinda" ? "Kaydedildi — teklif yayında." : "Kaydedildi.");
      // Yeni yayına alındıysa ya da hiç gönderilmediyse sor (müşteri e-postası varsa)
      if (saved.data.status === "yayinda" && saved.data.client?.email && (!wasPublished || !saved.sent?.length)) {
        setSendPanel({ prompt: true });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) setErrors(serverErrors(error.details));
      reportError(error, "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const sendQuote = async (body) => {
    setBusy(true);
    try {
      const result = await api.sendQuote(quote.id, body, csrfToken);
      setQuote(result.quote);
      if (result.code) onCodeRevealed(quote.id, result.code);
      setSendPanel(null);
      toast.success(`Teklif ${body.to} adresine gönderildi.`);
    } catch (error) {
      reportError(error, "Gönderilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const renewCode = async () => {
    const ok = await confirm({
      title: "Yeni erişim kodu oluşturulsun mu?",
      message: "Eski kod ve teklifi şu an açık olan oturumlar hemen geçersiz olur. Yeni kodu müşteriye iletmeniz gerekir.",
      confirmLabel: "Yeni kod oluştur",
      tone: "danger",
    });
    if (!ok) return;
    try {
      onCodeRevealed(quote.id, await api.newQuoteCode(quote.id, csrfToken));
    } catch (error) {
      reportError(error, "Kod yenilenemedi.");
    }
  };

  const duplicate = async () => {
    setBusy(true);
    try {
      const { quote: created, code: newCode } = await api.createQuote(csrfToken);
      const source = quote.acceptance?.snapshot ?? draft;
      await api.saveQuote(
        created.id,
        { ...source, internalNote: draft.internalNote ?? "", status: "taslak", date: created.data.date, validUntil: created.data.validUntil },
        csrfToken
      );
      onCodeRevealed(created.id, newCode);
      navigate(`../${created.id}`);
      toast.success(`Kopya oluşturuldu: ${created.number}`);
    } catch (error) {
      reportError(error, "Kopya oluşturulamadı.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `${quote.number} silinsin mi?`,
      message: "Teklif linki çalışmaz hale gelir. Bu işlem geri alınamaz.",
      confirmLabel: "Teklifi sil",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.deleteQuote(quote.id, csrfToken);
      toast.success("Teklif silindi.");
      navigate("..");
    } catch (error) {
      reportError(error, "Silinemedi.");
    }
  };

  const documentData = locked ? quote.acceptance.snapshot : draft;

  return (
    <div className="space-y-6">
      <div>
        <Link to=".." className="text-sm text-brand-deep underline dark:text-brand-sky">
          ← Teklifler
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{quote.data.title}</h1>
          <StatusBadges quote={quote} />
        </div>
        <p className="font-mono text-sm text-brand-charcoal dark:text-brand-slate">{quote.number}</p>
      </div>

      {code && <CodeBanner quote={quote} code={code} onDismiss={onDismissCode} />}

      {sendPanel && !locked && (
        <SendPanel
          key={`${quote.id}-${code ?? ""}`}
          quote={quote}
          knownCode={code}
          prompt={sendPanel.prompt}
          busy={busy}
          onSend={sendQuote}
          onClose={() => setSendPanel(null)}
        />
      )}

      <Panel title="Paylaşım ve takip">
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded bg-brand-paper px-2 py-1.5 text-sm dark:bg-brand-panel">{quoteUrl(quote.token)}</code>
          <button
            type="button"
            className={secondaryButton}
            onClick={async () => toast.success((await copyText(quoteUrl(quote.token))) ? "Link kopyalandı." : "Kopyalanamadı.")}
          >
            Linki kopyala
          </button>
          {!locked && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setSendPanel({ prompt: false })}
              disabled={quote.data.status !== "yayinda" || dirty}
              title={quote.data.status !== "yayinda" ? "Önce durumu “Yayında” yapıp kaydedin" : dirty ? "Önce kaydedin" : undefined}
            >
              E-postayla gönder
            </button>
          )}
          <button type="button" className={secondaryButton} onClick={renewCode}>
            Kodu yenile
          </button>
        </div>
        <Tracking quote={quote} />
      </Panel>

      {locked && (
        <p className="rounded-lg bg-green-50 p-4 text-sm text-green-900 dark:bg-green-950 dark:text-green-100">
          Bu teklif kabul edildiği için kilitli; aşağıda kabul edilen hali görünüyor. Değişiklik gerekiyorsa “Kopyasını oluştur” ile
          yeni bir teklif hazırlayın.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {!locked ? (
          <div role="tablist" className="flex gap-1 rounded-lg bg-white p-1 dark:bg-brand-abyss">
            {[
              ["edit", "Düzenle"],
              ["preview", "Önizleme"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => setView(key)}
                className={`rounded-md px-4 py-1.5 text-sm font-semibold ${
                  view === key ? "bg-brand-deep text-white" : "text-brand-deep dark:text-brand-sky"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} onClick={duplicate} disabled={busy}>
            Kopyasını oluştur
          </button>
          <button type="button" className={dangerButton} onClick={remove} disabled={busy}>
            Sil
          </button>
          {!locked && (
            <button type="button" className={primaryButton} onClick={save} disabled={busy || !dirty}>
              {busy ? "Kaydediliyor…" : dirty ? "Kaydet" : "Kaydedildi"}
            </button>
          )}
        </div>
      </div>

      <ErrorList errors={errors} />

      {!locked && view === "edit" ? (
        <QuoteForm draft={draft} setDraft={setDraft} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-brand-slate/30 shadow-sm">
          <QuoteDocument data={documentData} number={quote.number} acceptance={quote.acceptance} />
        </div>
      )}

      {!locked && view === "edit" && (
        <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-brand-slate/30 bg-brand-paper/95 px-4 py-3 dark:bg-brand-night/95">
          <button type="button" className={primaryButton} onClick={save} disabled={busy || !dirty}>
            {busy ? "Kaydediliyor…" : dirty ? "Kaydet" : "Kaydedildi"}
          </button>
        </div>
      )}
    </div>
  );
}
