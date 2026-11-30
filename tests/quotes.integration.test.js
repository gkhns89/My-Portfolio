// @vitest-environment node
//
// Teklif sistemi uçtan uca: panel (yönetici) + müşteri erişimi (gizli link + kod), gerçek PHP sunucusunda.
import { createClient, phpAvailable, startApi } from "./support/php-api.js";

const istanbulDate = (offsetDays = 0) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(d); // YYYY-MM-DD
};

describe.skipIf(!phpAvailable)("Teklif API'si", () => {
  let api;
  let admin; // giriş yapmış yönetici
  let visitor; // müşteri (çerezsiz)
  let quote;
  let code;

  const publish = (data, patch = {}) => ({ ...data, status: "yayinda", ...patch });
  const save = (id, data) => admin.request(`/api/quotes/${id}`, { method: "POST", json: data, withCsrf: true });

  beforeAll(async () => {
    api = await startApi();
    admin = createClient(api.base);
    visitor = createClient(api.base);
    await admin.login();
  }, 15000);

  afterAll(() => api?.stop());

  test("yönetici olmadan teklif uç noktaları kapalı", async () => {
    expect((await visitor.request("/api/quotes")).status).toBe(401);
    expect((await visitor.request("/api/quotes", { method: "POST", json: {} })).status).toBe(401);
    expect((await visitor.request("/api/quotes/settings")).status).toBe(401);
  });

  test("yeni teklif varsayılanlarla oluşur, kod yalnız bir kez döner", async () => {
    const created = await admin.request("/api/quotes", { method: "POST", json: {}, withCsrf: true });
    expect(created.status).toBe(201);
    code = created.body.code;
    quote = created.body.quote;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(quote.token).toMatch(/^[A-Za-z0-9]{22}$/);
    expect(quote.number).toMatch(new RegExp(`^GC-${istanbulDate().slice(0, 4)}-001$`));
    expect(quote.data.status).toBe("taslak");
    expect(quote.data.whyUs.length).toBeGreaterThan(0);
    expect(quote).not.toHaveProperty("codeHash");
    expect((await admin.request(`/api/quotes/${quote.id}`)).body.quote).not.toHaveProperty("codeHash");
  });

  test("taslak teklif dışarıya bulunamadı görünür", async () => {
    expect((await visitor.request(`/api/q/${quote.token}/unlock`, { method: "POST", json: { code } })).status).toBe(404);
  });

  test("şemaya uymayan teklif reddedilir, geçerlisi yayınlanır", async () => {
    const empty = await save(quote.id, { ...quote.data, title: "" });
    expect(empty.status).toBe(422);
    expect(empty.body.errors).toContainEqual(expect.objectContaining({ path: "/title" }));

    const negative = { ...quote.data, packages: [{ ...quote.data.packages[0], price: -5 }] };
    expect((await save(quote.id, negative)).body.errors).toContainEqual(
      expect.objectContaining({ path: "/packages/0/price", keyword: "minimum" })
    );

    const data = publish(quote.data, {
      title: "Web Sitesi Kurulum Teklifi",
      client: { name: "Örnek Firma A.Ş.", email: "info@ornek.test" },
      packagesAreAlternatives: true,
      packages: [
        { id: "premium", name: "Premium", kind: "tek-seferlik", price: 45000, sections: [{ title: "Kapsam", items: ["Tasarım", "Kurulum"] }] },
        { id: "ekonomik", name: "Ekonomik", kind: "tek-seferlik", price: 25000, sections: [] },
      ],
      internalNote: "Müşteriye görünmemeli",
    });
    const saved = await save(quote.id, data);
    expect(saved.status).toBe(200);
    quote = saved.body.quote;
  });

  let access;
  test("hatalı kod 401, doğru kod (küçük harf, tiresiz) erişim verir ve görüntülenme sayılır", async () => {
    const wrong = await visitor.request(`/api/q/${quote.token}/unlock`, { method: "POST", json: { code: "AAAA-AAAA-AAAA" } });
    expect(wrong.status).toBe(401);

    const unlocked = await visitor.request(`/api/q/${quote.token}/unlock`, {
      method: "POST",
      json: { code: code.replaceAll("-", "").toLowerCase() },
    });
    expect(unlocked.status).toBe(200);
    access = unlocked.body.access;
    expect(unlocked.body.quote.data.title).toBe("Web Sitesi Kurulum Teklifi");
    expect(unlocked.body.quote.data).not.toHaveProperty("internalNote");
    expect(unlocked.body.quote.acceptance).toBeNull();

    const mails = api.mailLog();
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toContain("Teklif açıldı");
  });

  test("erişim anahtarı olmadan içerik gelmez; anahtarla gelir, bildirim tekrar gitmez", async () => {
    expect((await visitor.request(`/api/q/${quote.token}`)).status).toBe(401);
    expect((await visitor.request(`/api/q/${quote.token}`, { headers: { "X-Quote-Access": "sahte.anahtar" } })).status).toBe(401);
    const viewed = await visitor.request(`/api/q/${quote.token}`, { headers: { "X-Quote-Access": access } });
    expect(viewed.status).toBe(200);

    const summary = (await admin.request("/api/quotes")).body.items.find((item) => item.id === quote.id);
    expect(summary.tracking.views).toBe(2);
    expect(summary.tracking.firstViewAt).toBeTruthy();
    expect(api.mailLog()).toHaveLength(1);
  });

  test("kabul: ad, onay ve alternatif paket seçimi zorunlu; kabul sonrası teklif kilitlenir", async () => {
    const accept = (json) =>
      visitor.request(`/api/q/${quote.token}/accept`, { method: "POST", json, headers: { "X-Quote-Access": access } });

    expect((await accept({ name: "Ayşe Yılmaz", confirm: true })).body.error).toBe("package_required");
    expect((await accept({ name: "A", packageId: "premium", confirm: true })).body.error).toBe("invalid_name");
    expect((await accept({ name: "Ayşe Yılmaz", packageId: "premium" })).body.error).toBe("not_confirmed");
    expect((await accept({ name: "Ayşe Yılmaz", packageId: "yok", confirm: true })).body.error).toBe("package_required");

    const ok = await accept({ name: "Ayşe Yılmaz", packageId: "premium", confirm: true });
    expect(ok.status).toBe(200);
    expect(ok.body.quote.acceptance).toMatchObject({ name: "Ayşe Yılmaz", packageId: "premium" });
    expect((await accept({ name: "Ayşe Yılmaz", packageId: "ekonomik", confirm: true })).status).toBe(409);
    expect(api.mailLog().at(-1).subject).toContain("kabul edildi");

    const locked = await save(quote.id, { ...quote.data, title: "Değişti" });
    expect(locked.status).toBe(409);
    const full = (await admin.request(`/api/quotes/${quote.id}`)).body.quote;
    expect(full.acceptance.snapshot.title).toBe("Web Sitesi Kurulum Teklifi");
    expect(full.acceptance.snapshot).not.toHaveProperty("internalNote");
  });

  test("kod yenilenince eski erişim anahtarı geçersiz olur", async () => {
    const renewed = await admin.request(`/api/quotes/${quote.id}/code`, { method: "POST", json: {}, withCsrf: true });
    expect(renewed.body.code).not.toBe(code);
    expect((await visitor.request(`/api/q/${quote.token}`, { headers: { "X-Quote-Access": access } })).status).toBe(401);
    const again = await visitor.request(`/api/q/${quote.token}/unlock`, { method: "POST", json: { code: renewed.body.code } });
    expect(again.status).toBe(200);
  });

  test("süresi dolan (kabul edilmemiş) teklifin içeriği gösterilmez", async () => {
    const created = (await admin.request("/api/quotes", { method: "POST", json: {}, withCsrf: true })).body;
    expect(created.quote.number).toMatch(/-002$/);
    await save(created.quote.id, publish(created.quote.data, { validUntil: istanbulDate(-1) }));
    const result = await visitor.request(`/api/q/${created.quote.token}/unlock`, { method: "POST", json: { code: created.code } });
    expect(result.status).toBe(410);
    expect(JSON.stringify(result.body)).not.toContain("Müşteri adı");
  });

  test("5 hatalı koddan sonra doğru kod da geçici olarak engellenir", async () => {
    const created = (await admin.request("/api/quotes", { method: "POST", json: {}, withCsrf: true })).body;
    await save(created.quote.id, publish(created.quote.data));
    const unlock = (c) => visitor.request(`/api/q/${created.quote.token}/unlock`, { method: "POST", json: { code: c } });
    for (let i = 0; i < 5; i++) expect((await unlock("BBBB-BBBB-BBBB")).status).toBe(401);
    const blocked = await unlock(created.code);
    expect(blocked.status).toBe(429);
  }, 20000);

  test("varsayılanlar okunur, doğrulanır ve kaydedilir; deneme e-postası günlüğe düşer", async () => {
    const settings = (await admin.request("/api/quotes/settings")).body.settings;
    expect(settings.validityDays).toBe(15);
    const bad = await admin.request("/api/quotes/settings", { method: "POST", json: { ...settings, notifyEmail: "geçersiz" }, withCsrf: true });
    expect(bad.status).toBe(422);
    const ok = await admin.request("/api/quotes/settings", { method: "POST", json: { ...settings, validityDays: 30 }, withCsrf: true });
    expect(ok.body.settings.validityDays).toBe(30);

    const mail = await admin.request("/api/quotes/test-mail", { method: "POST", json: {}, withCsrf: true });
    expect(mail.status).toBe(200);
    expect(api.mailLog().at(-1).subject).toContain("deneme");
  });

  test("teklif silinir ve link artık çalışmaz", async () => {
    const created = (await admin.request("/api/quotes", { method: "POST", json: {}, withCsrf: true })).body;
    await save(created.quote.id, publish(created.quote.data));
    expect((await admin.request(`/api/quotes/${created.quote.id}/delete`, { method: "POST", json: {}, withCsrf: true })).status).toBe(200);
    expect((await admin.request(`/api/quotes/${created.quote.id}`)).status).toBe(404);
    expect((await visitor.request(`/api/q/${created.quote.token}/unlock`, { method: "POST", json: { code: created.code } })).status).toBe(404);
  });

  test("geçersiz kimlik ve yanlış yöntem", async () => {
    expect((await admin.request("/api/quotes/q_123")).status).toBe(404);
    expect((await admin.request("/api/quotes/../config")).status).toBe(404);
    expect((await visitor.request(`/api/q/${quote.token}/unlock`)).status).toBe(405);
  });
});
