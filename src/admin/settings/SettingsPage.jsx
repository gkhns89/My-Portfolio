// Panel > Ayarlar (/admin/ayarlar): site geneli ayarlar — şimdilik e-posta gönderimi (SMTP).
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { ApiError, api } from "../api";
import { ErrorList, NumberInput, Panel, Select, TextInput, primaryButton, secondaryButton } from "../quotes/fields";
import { serverErrors } from "../quotes/validation";

const SECURE_OPTIONS = [
  ["ssl", "SSL (genelde port 465)"],
  ["tls", "STARTTLS (genelde port 587)"],
];

const pick = ({ host, port, secure, user, from }) => ({ host, port, secure, user, from });

function MailSettings({ csrfToken, reportError }) {
  const [saved, setSaved] = useState(null); // sunucudaki hal (hasPassword vb. dahil)
  const [draft, setDraft] = useState(null);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState("");

  useEffect(() => {
    api.mailSettings().then(
      (settings) => {
        setSaved(settings);
        setDraft(pick(settings));
        setTestTo(settings.from || settings.user || "");
      },
      (error) => reportError(error, "Ayarlar yüklenemedi.")
    );
  }, [reportError]);

  if (!draft) return <p>Yükleniyor…</p>;

  const set = (key) => (value) => setDraft({ ...draft, [key]: value });
  const dirty = password !== "" || JSON.stringify(draft) !== JSON.stringify(pick(saved));
  // Sunucu ya da kullanıcı değişirse kayıtlı şifre sunucuda silinir; yenisi istenir
  const identityChanged = draft.host.trim().toLowerCase() !== saved.host || draft.user.trim() !== saved.user;
  const passwordNeeded = draft.host.trim() !== "" && draft.user.trim() !== "" && password === "" && (identityChanged || !saved.hasPassword);

  const save = async () => {
    setBusy(true);
    setErrors([]);
    try {
      const body = { ...draft, host: draft.host.trim(), user: draft.user.trim(), from: draft.from.trim() };
      if (password) body.password = password;
      const result = await api.saveMailSettings(body, csrfToken);
      setSaved(result.settings);
      setDraft(pick(result.settings));
      setPassword("");
      if (result.passwordCleared) toast.warn("Sunucu ya da kullanıcı değiştiği için kayıtlı şifre silindi; şifreyi yeniden girin.");
      else toast.success("E-posta ayarları kaydedildi.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) setErrors(serverErrors(error.details));
      reportError(error, "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    try {
      await api.testMailSettings(testTo.trim(), csrfToken);
      toast.success(`Deneme e-postası gönderildi: ${testTo.trim()}. Gelen kutusunu (ve spam klasörünü) kontrol edin.`);
    } catch (error) {
      reportError(error, "E-posta gönderilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const source = saved.host
    ? `Panel ayarı kullanılıyor (${saved.host}).`
    : saved.configSmtp
      ? "Panelde ayar yok; sunucudaki config.php'deki SMTP ayarı kullanılıyor."
      : saved.phpMail
        ? "SMTP ayarı yok; sunucunun PHP mail() fonksiyonu kullanılıyor (genelde spam'e düşer)."
        : "SMTP ayarı yok ve sunucuda PHP mail() kapalı — e-posta gönderilemez. Aşağıdaki bilgileri girin.";

  return (
    <div className="space-y-6">
      <Panel
        title="E-posta gönderimi (SMTP)"
        description="Teklif bildirimleri (açıldı / kabul edildi) bu hesapla gönderilir. Bilgiler e-posta programınızın (Outlook vb.) giden sunucu ayarlarındakilerle aynıdır."
      >
        <p className="rounded-md bg-brand-paper px-3 py-2 text-sm dark:bg-brand-panel">{source}</p>
        <ErrorList errors={errors} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput
            label="Giden sunucu (SMTP)"
            value={draft.host}
            onChange={set("host")}
            placeholder="mail.kurumsaleposta.com"
            autoComplete="off"
            spellCheck={false}
            className="sm:col-span-2"
            hint="Boş bırakılırsa panel ayarı kullanılmaz."
          />
          <NumberInput label="Port" value={draft.port} onChange={(port) => set("port")(Math.round(port))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Güvenlik" value={draft.secure} onChange={set("secure")} options={SECURE_OPTIONS} />
          <TextInput label="Kullanıcı adı" value={draft.user} onChange={set("user")} placeholder="dev@gokhan.codes" autoComplete="off" />
          <TextInput
            label="Şifre"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder={saved.hasPassword && !identityChanged ? "•••••••• (kayıtlı — değiştirmek için yazın)" : ""}
            hint={
              saved.hasPassword && !identityChanged
                ? "Şifre kayıtlı ✓ Şifreli saklanır ve panelde hiçbir zaman gösterilmez."
                : "Şifreli saklanır ve panelde hiçbir zaman gösterilmez."
            }
          />
          <TextInput
            label="Gönderen adres"
            type="email"
            value={draft.from}
            onChange={set("from")}
            placeholder={draft.user || "dev@gokhan.codes"}
            hint="Boşsa kullanıcı adı kullanılır. Kullanıcı adından farklıysa sunucu reddedebilir."
          />
        </div>
        {passwordNeeded && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            {identityChanged && saved.hasPassword
              ? "Sunucu ya da kullanıcı değişti: güvenlik için şifreyi yeniden girin."
              : "Şifreyi girin."}
          </p>
        )}
        <div className="flex justify-end">
          <button type="button" className={primaryButton} onClick={save} disabled={busy || !dirty}>
            {busy ? "Kaydediliyor…" : dirty ? "Kaydet" : "Kaydedildi"}
          </button>
        </div>
      </Panel>

      <Panel title="Deneme e-postası" description="Kaydedilmiş ayarlarla bir deneme gönderir; hata olursa nedenini gösterir.">
        <div className="flex flex-wrap items-end gap-3">
          <TextInput label="Alıcı" type="email" value={testTo} onChange={setTestTo} className="min-w-64 flex-1" />
          <button type="button" className={secondaryButton} onClick={sendTest} disabled={busy || dirty || !testTo.trim()}>
            Deneme e-postası gönder
          </button>
        </div>
        {dirty && <p className="text-xs text-brand-charcoal dark:text-brand-slate">Denemeden önce kaydedin.</p>}
      </Panel>
    </div>
  );
}

export default function SettingsPage({ csrfToken, onUnauthorized }) {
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Ayarlar</h1>
        <p className="text-sm text-brand-charcoal dark:text-brand-slate">Site geneli ayarlar.</p>
      </div>
      <MailSettings csrfToken={csrfToken} reportError={reportError} />
    </div>
  );
}
