// @vitest-environment node
//
// Bildirim e-postası: PHP API'nin SMTP istemcisi, Node'da çalışan küçük sahte bir SMTP sunucusuna karşı.
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { createClient, external, phpAvailable, startApi } from "./support/php-api.js";

const USER = "noreply@ornek.test";
const PASS = "dogru-smtp-sifresi";

/** AUTH LOGIN destekli, TLS'siz sahte SMTP sunucusu; gelen iletileri kaydeder. */
function startFakeSmtp() {
  const messages = [];
  const server = createServer((socket) => {
    let buffer = "";
    let state = "command";
    let authUser = "";
    let envelope = { from: "", to: [] };
    let data = "";
    const send = (line) => socket.write(`${line}\r\n`);
    socket.on("error", () => {}); // PHP bağlantıyı QUIT sonrası beklemeden kapatabilir
    send("220 sahte-smtp hazır");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("latin1");
      if (state === "data") {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end === -1) return;
        data = buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        messages.push({ ...envelope, data });
        state = "command";
        send("250 kuyruğa alındı");
      }
      let index;
      while (state !== "data" && (index = buffer.indexOf("\r\n")) !== -1) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (state === "user") {
          authUser = Buffer.from(line, "base64").toString();
          state = "pass";
          send("334 UGFzc3dvcmQ6");
        } else if (state === "pass") {
          const ok = authUser === USER && Buffer.from(line, "base64").toString() === PASS;
          state = "command";
          send(ok ? "235 kimlik doğrulandı" : "535 5.7.8 Authentication failed");
        } else if (/^EHLO /i.test(line)) {
          socket.write("250-sahte-smtp\r\n250 AUTH LOGIN\r\n");
        } else if (line === "AUTH LOGIN") {
          state = "user";
          send("334 VXNlcm5hbWU6");
        } else if (/^MAIL FROM:/i.test(line)) {
          envelope = { from: line.slice(10).replace(/[<>]/g, ""), to: [] };
          send("250 tamam");
        } else if (/^RCPT TO:/i.test(line)) {
          envelope.to.push(line.slice(8).replace(/[<>]/g, ""));
          send("250 tamam");
        } else if (line === "DATA") {
          state = "data";
          send("354 devam");
          socket.emit("data", Buffer.alloc(0)); // tamponda veri kaldıysa işle
        } else if (line === "QUIT") {
          send("221 güle güle");
          socket.end();
        } else {
          send("502 bilinmeyen komut");
        }
      }
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ port: server.address().port, messages, close: () => server.close() }))
  );
}

const decodeHeader = (value) => value.replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, b64) => Buffer.from(b64, "base64").toString());

// Dış (Docker) sunucu bu makinedeki sahte SMTP'ye 127.0.0.1 ile ulaşamaz
describe.skipIf(!phpAvailable || external)("Bildirim e-postası (config.php SMTP)", () => {
  let api;
  let smtp;
  let admin;

  const smtpConfig = ({ pass = PASS, port } = {}) =>
    `'smtp' => ['host' => '127.0.0.1', 'port' => ${port ?? smtp.port}, 'secure' => 'none', 'user' => '${USER}', 'pass' => '${pass}']`;
  const testMail = () => admin.request("/api/quotes/test-mail", { method: "POST", json: {}, withCsrf: true });

  beforeAll(async () => {
    smtp = await startFakeSmtp();
    api = await startApi();
    admin = createClient(api.base);
    await admin.login();
    const settings = (await admin.request("/api/quotes/settings")).body.settings;
    await admin.request("/api/quotes/settings", {
      method: "POST",
      json: { ...settings, notifyEmail: "bildirim@ornek.test", mailFrom: USER },
      withCsrf: true,
    });
  }, 15000);

  afterAll(() => {
    api?.stop();
    smtp?.close();
  });

  test("deneme e-postası SMTP ile kimlik doğrulayarak gönderilir; Türkçe konu ve gövde bozulmaz", async () => {
    api.writeConfig(smtpConfig());
    const result = await testMail();
    expect(result.status).toBe(200);

    const [message] = smtp.messages;
    expect(message.from).toBe(USER);
    expect(message.to).toEqual(["bildirim@ornek.test"]);
    const [headers, body] = message.data.split("\r\n\r\n");
    expect(decodeHeader(headers.match(/^Subject: (.+)$/m)[1])).toBe("G.Codes teklif bildirimi — deneme");
    const fromHeader = headers.match(/^From: (.+)$/m)[1];
    expect(decodeHeader(fromHeader)).toBe("G.Codes <noreply@ornek.test>");
    expect(Buffer.from(body.replace(/\s/g, ""), "base64").toString()).toContain("Bu bir deneme e-postasıdır.");
  });

  test("hatalı SMTP şifresinde neden yöneticiye gösterilir, şifre mesajda yer almaz", async () => {
    api.writeConfig(smtpConfig({ pass: "yanlis-sifre" }));
    const result = await testMail();
    expect(result.status).toBe(422); // 5xx değil: Cloudflare 502 gövdesini kendi sayfasıyla değiştiriyor
    expect(result.body.message).toContain("kimlik doğrulama");
    expect(result.body.message).toContain("535");
    expect(result.body.message).not.toContain("yanlis-sifre");
  });

  test("SMTP sunucusuna ulaşılamazsa anlaşılır hata döner", async () => {
    api.writeConfig(smtpConfig({ port: 1 }));
    const result = await testMail();
    expect(result.status).toBe(422); // 5xx değil: Cloudflare 502 gövdesini kendi sayfasıyla değiştiriyor
    expect(result.body.message).toContain("bağlanılamadı (127.0.0.1:1)");
  }, 20000);

  test("e-posta gönderilemese de müşteri teklifi açabilir", async () => {
    api.writeConfig(smtpConfig({ pass: "yanlis-sifre" }));
    const { quote, code } = (await admin.request("/api/quotes", { method: "POST", json: {}, withCsrf: true })).body;
    await admin.request(`/api/quotes/${quote.id}`, { method: "POST", json: { ...quote.data, status: "yayinda" }, withCsrf: true });
    const visitor = createClient(api.base);
    const unlocked = await visitor.request(`/api/q/${quote.token}/unlock`, { method: "POST", json: { code } });
    expect(unlocked.status).toBe(200);
  });
});

describe.skipIf(!phpAvailable || external)("Panelden e-posta ayarları (Ayarlar > E-posta)", () => {
  let api;
  let smtp;
  let admin;

  const save = (json) => admin.request("/api/settings/mail", { method: "POST", json, withCsrf: true });
  const sendTest = (to = "alici@ornek.test") =>
    admin.request("/api/settings/mail/test", { method: "POST", json: { to }, withCsrf: true });
  const panel = (extra = {}) => ({ host: "127.0.0.1", port: smtp.port, secure: "none", user: USER, from: "", ...extra });

  beforeAll(async () => {
    smtp = await startFakeSmtp();
    api = await startApi();
    api.writeConfig("'mail_testing' => true");
    admin = createClient(api.base);
    await admin.login();
  }, 15000);

  afterAll(() => {
    api?.stop();
    smtp?.close();
  });

  test("yalnız yönetici okuyup yazabilir", async () => {
    const visitor = createClient(api.base);
    expect((await visitor.request("/api/settings/mail")).status).toBe(401);
    expect((await visitor.request("/api/settings/mail", { method: "POST", json: panel({ password: PASS }) })).status).toBe(401);
    const initial = (await admin.request("/api/settings/mail")).body.settings;
    expect(initial).toMatchObject({ host: "", hasPassword: false, configSmtp: false });
  });

  test("şifre şifrelenerek saklanır, hiçbir yanıtta dönmez; deneme e-postası panel ayarıyla gider", async () => {
    const saved = await save(panel({ password: PASS }));
    expect(saved.status).toBe(200);
    expect(saved.body.settings).toMatchObject({ host: "127.0.0.1", user: USER, hasPassword: true });
    expect(JSON.stringify(saved.body)).not.toContain(PASS);
    expect(JSON.stringify((await admin.request("/api/settings/mail")).body)).not.toContain(PASS);
    const file = readFileSync(join(api.dataDir, "mail-settings.json"), "utf8");
    expect(file).not.toContain(PASS);
    expect(JSON.parse(file).password).toMatch(/^v1:/);

    const before = smtp.messages.length;
    expect((await sendTest()).status).toBe(200);
    const message = smtp.messages[before];
    expect(message.from).toBe(USER); // gönderen adres boşsa SMTP kullanıcısı
    expect(message.to).toEqual(["alici@ornek.test"]);
  });

  test("şifre yazılmadan kaydedilince kayıtlı şifre korunur; panel ayarı config.php'den önce gelir", async () => {
    api.writeConfig(`'mail_testing' => true, 'smtp' => ['host' => '127.0.0.1', 'port' => 1, 'secure' => 'none', 'user' => 'x', 'pass' => 'y']`);
    const saved = await save(panel({ from: USER }));
    expect(saved.body.settings).toMatchObject({ hasPassword: true, configSmtp: true });
    expect((await sendTest()).status).toBe(200);
    api.writeConfig("'mail_testing' => true");
  });

  test("sunucu adı ya da kullanıcı değişirse kayıtlı şifre silinir (başka sunucuya gönderilmez)", async () => {
    const changed = await save(panel({ host: "localhost" }));
    expect(changed.body).toMatchObject({ passwordCleared: true, settings: { hasPassword: false } });
    const result = await sendTest();
    expect(result.status).toBe(422);
    expect(result.body.message).toContain("şifresi kayıtlı değil");
    expect((await save(panel({ password: PASS }))).body.settings.hasPassword).toBe(true);
  });

  test("teklif bildirimleri de panel ayarıyla gider", async () => {
    const settings = (await admin.request("/api/quotes/settings")).body.settings;
    await admin.request("/api/quotes/settings", { method: "POST", json: { ...settings, notifyEmail: "bildirim@ornek.test" }, withCsrf: true });
    const before = smtp.messages.length;
    expect((await admin.request("/api/quotes/test-mail", { method: "POST", json: {}, withCsrf: true })).status).toBe(200);
    expect(smtp.messages[before].to).toEqual(["bildirim@ornek.test"]);
  });

  test("geçersiz değerler reddedilir; test modu dışında yalnız e-posta portları ve SSL/STARTTLS", async () => {
    const bad = await save(panel({ host: "kötü host", from: "adres-degil", password: "a\nb" }));
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e) => e.path).sort()).toEqual(["/from", "/host", "/password"]);
    expect((await sendTest("gecersiz")).status).toBe(422);

    api.writeConfig("'mail_transport' => 'smtp'");
    const strict = await save(panel({ port: 6379, secure: "none" }));
    expect(strict.body.errors.map((e) => e.path).sort()).toEqual(["/port", "/secure"]);
    expect((await save({ host: "mail.kurumsaleposta.com", port: 465, secure: "ssl", user: USER, from: USER })).status).toBe(200);
  });
});
