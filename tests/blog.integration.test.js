// @vitest-environment node
//
// Blog: panel (yönetici) + herkese açık okuma + paylaşım önizlemeli sayfa + site haritası, gerçek PHP sunucusunda.
import { createClient, phpAvailable, startApi } from "./support/php-api.js";

describe.skipIf(!phpAvailable)("Blog API'si", () => {
  let api;
  let admin;
  let visitor;

  const save = (id, data) => admin.request(`/api/posts/${id}`, { method: "POST", json: data, withCsrf: true });
  const create = async (json = {}) => (await admin.request("/api/posts", { method: "POST", json, withCsrf: true })).body.post;
  const page = async (path) => {
    const response = await fetch(api.base + path);
    return { status: response.status, html: await response.text(), headers: response.headers };
  };

  const article = (patch = {}) => ({
    status: "yayinda",
    slug: "gumruk-io-mimarisi",
    date: "2026-11-20",
    title: { tr: "Gümrük.io'yu nasıl kurduk?", en: "" },
    summary: { tr: "Çok firmalı bir SaaS'ın mimarisi.", en: "" },
    body: { tr: "## Giriş\n\nMetin **kalın**.", en: "" },
    cover: "/api/media/20261120-abc.webp",
    coverAlt: { tr: "Panel ekranı" },
    tags: ["SaaS", "Spring Boot"],
    ...patch,
  });

  beforeAll(async () => {
    api = await startApi();
    admin = createClient(api.base);
    visitor = createClient(api.base);
    await admin.login();
  }, 15000);

  afterAll(() => api?.stop());

  test("yönetici olmadan yazı uç noktaları kapalı", async () => {
    expect((await visitor.request("/api/posts")).status).toBe(401);
    expect((await visitor.request("/api/posts", { method: "POST", json: {} })).status).toBe(401);
  });

  let post;
  test("yeni yazı boş taslak olarak benzersiz adresle oluşur ve dışarıda görünmez", async () => {
    post = await create();
    expect(post.id).toMatch(/^p_[a-f0-9]{12}$/);
    expect(post.data).toMatchObject({ status: "taslak", slug: "yeni-yazi" });
    expect((await create()).data.slug).toBe("yeni-yazi-2");
    expect((await visitor.request("/api/blog")).body.items).toEqual([]);
  });

  test("yayınlamak için TR başlık, özet ve metin gerekir; EN ya hep ya hiç", async () => {
    const empty = await save(post.id, article({ title: { tr: "" } }));
    expect(empty.status).toBe(422);
    expect(empty.body.errors).toContainEqual(expect.objectContaining({ path: "/title/tr" }));

    const halfEn = await save(post.id, article({ title: { tr: "Başlık", en: "Title" } }));
    expect(halfEn.body.errors).toContainEqual(expect.objectContaining({ path: "/body/en" }));

    const badSlug = await save(post.id, article({ slug: "Büyük Harf" }));
    expect(badSlug.body.errors).toContainEqual(expect.objectContaining({ path: "/slug" }));

    const ok = await save(post.id, article());
    expect(ok.status).toBe(200);
    expect(ok.body.post.publishedAt).toBeTruthy();
  });

  test("aynı adres iki yazıda kullanılamaz", async () => {
    const other = await create();
    const clash = await save(other.id, article({ status: "taslak" }));
    expect(clash.body.errors).toContainEqual(expect.objectContaining({ path: "/slug", keyword: "unique" }));
  });

  test("herkese açık liste ve yazı: yalnız yayındakiler, okuma süresi ve diller", async () => {
    const list = await visitor.request("/api/blog");
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ slug: "gumruk-io-mimarisi", languages: ["tr"], readingMinutes: 1 });
    expect(list.body.items[0]).not.toHaveProperty("body");
    expect(list.headers.get("etag")).toBeTruthy();
    expect(list.headers.get("x-robots-tag")).toContain("noindex"); // JSON dizine girmez; sayfalar (/blog) girer

    const one = await visitor.request("/api/blog/gumruk-io-mimarisi");
    expect(one.body.post.body.tr).toContain("## Giriş");
    expect((await visitor.request("/api/blog/yeni-yazi-2")).status).toBe(404); // taslak
    expect((await visitor.request("/api/blog/yok")).status).toBe(404);
  });

  test("hazır taslak verisiyle oluşturma: her zaman taslak, adres çakışırsa numaralanır", async () => {
    const imported = await create({ data: article() });
    expect(imported.data.status).toBe("taslak");
    expect(imported.data.slug).toBe("gumruk-io-mimarisi-2");
  });

  test("/blog/<adres> sayfası yazının başlığı, özeti ve kapağıyla gelir; HTML kaçırılır", async () => {
    await save(post.id, article({ title: { tr: 'Kod <script>alert(1)</script> & "tırnak"' } }));
    const { status, html, headers } = await page("/blog/gumruk-io-mimarisi");
    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("text/html");
    expect(headers.get("x-robots-tag")).toBeNull(); // dizine alınabilir
    expect(html).toContain("<title>Kod &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;tırnak&quot; | G.Codes Blog</title>");
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toMatch(/<meta property="og:type" content="article" \/>/);
    expect(html).toMatch(/<meta property="og:image" content="https:\/\/[^"]+\/api\/media\/20261120-abc\.webp" \/>/);
    expect(html).not.toContain('og:image:width');
    expect(html).toMatch(/<link rel="canonical" href="https:\/\/[^"]+\/blog\/gumruk-io-mimarisi" \/>/);
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).toContain('id="root"'); // sayfayı React çizer
  });

  test("/blog liste sayfası ve bulunmayan yazı", async () => {
    const list = await page("/blog");
    expect(list.status).toBe(200);
    expect(list.html).toContain("<title>Blog | G.Codes</title>");

    const missing = await page("/blog/yeni-yazi-2"); // taslak
    expect(missing.status).toBe(404);
    expect(missing.html).toContain('<meta name="robots" content="noindex" />');
    expect(missing.html).not.toContain("Gümrük.io'yu");
  });

  test("site haritası yayındaki yazıları içerir", async () => {
    const { status, html, headers } = await page("/sitemap.xml");
    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("application/xml");
    expect(html).toContain("/blog/gumruk-io-mimarisi</loc><lastmod>");
    expect(html).not.toContain("yeni-yazi");
  });

  test("yazı silinir", async () => {
    expect((await admin.request(`/api/posts/${post.id}/delete`, { method: "POST", json: {}, withCsrf: true })).status).toBe(200);
    expect((await visitor.request("/api/blog/gumruk-io-mimarisi")).status).toBe(404);
    expect((await admin.request(`/api/posts/${post.id}`)).status).toBe(404);
  });
});
