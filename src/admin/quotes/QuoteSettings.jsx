// Teklif varsayılanları ve bildirim ayarları (/admin/teklifler/ayarlar)
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { ApiError, api } from "../api";
import {
  ErrorList,
  LinesField,
  NumberInput,
  Panel,
  ProviderFields,
  SectionsEditor,
  Select,
  TextArea,
  TextInput,
  primaryButton,
  secondaryButton,
} from "./fields";
import { serverErrors, validate } from "./validation";

export default function QuoteSettings({ csrfToken, reportError }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.quoteSettings().then(
      (settings) => {
        setSaved(settings);
        setDraft(settings);
      },
      (error) => reportError(error, "Varsayılanlar yüklenemedi.")
    );
  }, [reportError]);

  if (!draft) return <p>Yükleniyor…</p>;

  const set = (key) => (value) => setDraft({ ...draft, [key]: value });
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const save = async () => {
    const found = validate("settings", draft);
    setErrors(found);
    if (found.length) return;
    setBusy(true);
    try {
      const result = await api.saveQuoteSettings(draft, csrfToken);
      setSaved(result);
      setDraft(result);
      toast.success("Varsayılanlar kaydedildi. Yeni teklifler bu metinlerle başlar.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) setErrors(serverErrors(error.details));
      reportError(error, "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const testMail = async () => {
    try {
      await api.testQuoteMail(csrfToken);
      toast.success(`Deneme e-postası gönderildi: ${saved.notifyEmail}. Gelen kutusunu (ve spam klasörünü) kontrol edin.`);
    } catch (error) {
      reportError(error, "E-posta gönderilemedi.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link to=".." className="text-sm text-brand-deep underline dark:text-brand-sky">
          ← Teklifler
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Teklif varsayılanları</h1>
        <p className="text-sm text-brand-charcoal dark:text-brand-slate">
          Yeni teklifler bu metinlerle dolu başlar. Mevcut teklifler değişmez.
        </p>
      </div>

      <ErrorList errors={errors} />

      <Panel title="Bildirimler" description="Teklif ilk kez açıldığında ve kabul edildiğinde e-posta gönderilir.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="Bildirimlerin gideceği adres" type="email" value={draft.notifyEmail} onChange={set("notifyEmail")} />
          <TextInput
            label="Gönderen adres"
            type="email"
            value={draft.mailFrom}
            onChange={set("mailFrom")}
            placeholder="noreply@gokhan.codes"
            hint="Alan adınıza ait bir adres olmalı; yoksa e-postalar spam'e düşebilir."
          />
        </div>
        <button type="button" className={secondaryButton} onClick={testMail} disabled={dirty || !saved.notifyEmail}>
          Deneme e-postası gönder
        </button>
        {dirty && <p className="text-xs text-brand-charcoal dark:text-brand-slate">Denemeden önce kaydedin.</p>}
      </Panel>

      <Panel title="Numara ve geçerlilik">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput label="Numara öneki" value={draft.numberPrefix} onChange={set("numberPrefix")} hint="GC → GC-2026-001" />
          <NumberInput label="Geçerlilik (gün)" value={draft.validityDays} onChange={(days) => set("validityDays")(Math.round(days))} />
          <Select
            label="Para birimi"
            value={draft.currency}
            onChange={set("currency")}
            options={[
              ["TRY", "TL (₺)"],
              ["USD", "Dolar ($)"],
              ["EUR", "Euro (€)"],
            ]}
          />
        </div>
        <TextInput label="KDV notu" value={draft.vatNote} onChange={set("vatNote")} />
      </Panel>

      <Panel title="Koşul metinleri">
        <LinesField label="Ödeme koşulları" value={draft.payment ?? []} onChange={set("payment")} rows={3} />
        <div>
          <p className="mb-2 text-sm font-semibold">Garanti ve destek</p>
          <SectionsEditor value={draft.warranty ?? []} onChange={set("warranty")} />
        </div>
        <TextArea label="Garanti notu" value={draft.warrantyNote} onChange={set("warrantyNote")} rows={2} />
        <LinesField label="Genel koşullar" value={draft.terms ?? []} onChange={set("terms")} />
        <LinesField label="Neden G.codes?" value={draft.whyUs ?? []} onChange={set("whyUs")} />
      </Panel>

      <Panel title="Hazırlayan">
        <ProviderFields value={draft.provider} onChange={set("provider")} />
      </Panel>

      <div className="sticky bottom-0 -mx-4 flex justify-end border-t border-brand-slate/30 bg-brand-paper/95 px-4 py-3 dark:bg-brand-night/95">
        <button type="button" className={primaryButton} onClick={save} disabled={busy || !dirty}>
          {busy ? "Kaydediliyor…" : dirty ? "Kaydet" : "Kaydedildi"}
        </button>
      </div>
    </div>
  );
}
