// @vitest-environment node
//
// PHP içerik API'sinin uçtan uca testi (public/api).
// Varsayılan: yerel `php` ile geçici bir veri klasöründe `php -S` başlatır; php yoksa atlanır.
// Başka bir PHP sürümüne karşı (ör. Docker) çalıştırmak için sunucuyu kendiniz başlatıp:
//   API_TEST_URL=http://127.0.0.1:8081 API_TEST_DATA_DIR=<sunucunun PORTFOLIO_DATA_DIR'i> npx vitest run tests/api.integration.test.js
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import site from "../src/content/site.json";

const PASSWORD = "test-password-123";
// password_hash("test-password-123", PASSWORD_DEFAULT) — sabit; PHP çalıştırmadan config yazılabilsin
const PASSWORD_HASH = "$2y$10$bnKMap.zfPSAu25dfUNgSeI45qFUZ19Syl2.NElfZe37X3HXII3CO";
// 1x1 PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const external = Boolean(process.env.API_TEST_URL);
const phpAvailable = external || spawnSync("php", ["-v"]).status === 0;

describe.skipIf(!phpAvailable)("PHP içerik API'si", () => {
  let base;
  let dataDir;
  let server;
  let cookie = "";
  let csrf = "";

  const api = async (path, { method = "GET", json, form, headers = {}, withCsrf = false } = {}) => {
    const init = { method, headers: { ...headers }, redirect: "manual" };
    if (cookie) init.headers.Cookie = cookie;
    if (withCsrf) init.headers["X-CSRF-Token"] = csrf;
    if (json !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(json);
    }
    if (form) init.body = form;
    const response = await fetch(base + path, init);
    const setCookie = response.headers.getSetCookie?.() ?? [];
    for (const line of setCookie) {
      const pair = line.split(";")[0];
      cookie = pair.endsWith("=") || /expires=Thu, 01 Jan 1970|Max-Age=0/i.test(line) ? "" : pair;
    }
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { status: response.status, body, headers: response.headers };
  };

  const login = async (password = PASSWORD) => {
    const result = await api("/api/login", { method: "POST", json: { password } });
    if (result.status === 200) csrf = result.body.csrfToken;
    return result;
  };

  const contentWithTitle = (title) => {
    const copy = structuredClone(site);
    copy.hero.title.tr = title;
    return copy;
  };

  beforeAll(async () => {
    if (external) {
      base = process.env.API_TEST_URL;
      dataDir = process.env.API_TEST_DATA_DIR;
      for (const entry of readdirSync(dataDir)) rmSync(join(dataDir, entry), { recursive: true, force: true });
    } else {
      dataDir = mkdtempSync(join(tmpdir(), "portfolio-api-"));
      const port = 18000 + Math.floor(Math.random() * 1000);
      base = `http://127.0.0.1:${port}`;
      server = spawn("php", ["-S", `127.0.0.1:${port}`, "public/api/index.php"], {
        env: { ...process.env, PORTFOLIO_DATA_DIR: dataDir },
        stdio: "ignore",
      });
    }
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(dataDir, "config.php"), `<?php return ['admin_password_hash' => '${PASSWORD_HASH}'];`);

    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(`${base}/api`)).ok) return;
      } catch {
        // sunucu henüz hazır değil
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error("PHP sunucusu başlamadı");
  }, 15000);

  afterAll(() => {
    server?.kill();
    if (!external) rmSync(dataDir, { recursive: true, force: true });
  });

  test("bilgi uç noktası ve henüz yayınlanmamış içerik", async () => {
    expect((await api("/api")).body).toMatchObject({ contentVersion: 1 });
    expect((await api("/api/content")).status).toBe(404);
    expect((await api("/api/session")).body).toEqual({ authenticated: false });
    expect((await api("/api/nope")).status).toBe(404);
    expect((await api("/api/content", { method: "DELETE" })).status).toBe(405);
  });

  test("oturumsuz yazma reddedilir, hatalı şifre 401 döner", async () => {
    expect((await api("/api/content", { method: "POST", json: site })).status).toBe(401);
    expect((await login("yanlis")).status).toBe(401);
  });

  test("giriş yapılınca HttpOnly oturum çerezi ve CSRF anahtarı gelir", async () => {
    const result = await login();
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ authenticated: true, csrfToken: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(cookie).toMatch(/^gc_admin=/);
    expect((await api("/api/session")).body.authenticated).toBe(true);
  });

  test("CSRF anahtarı olmadan ya da JSON olmayan gövdeyle yazma reddedilir", async () => {
    expect((await api("/api/content", { method: "POST", json: site })).status).toBe(403);
    const notJson = await api("/api/content", {
      method: "POST",
      withCsrf: true,
      headers: { "Content-Type": "text/plain" },
    });
    expect(notJson.status).toBe(415);
  });

  test("şemaya uymayan içerik ayrıntılı hatayla reddedilir", async () => {
    const empty = contentWithTitle("");
    const result = await api("/api/content", { method: "POST", json: empty, withCsrf: true });
    expect(result.status).toBe(422);
    expect(result.body.errors).toContainEqual(expect.objectContaining({ path: "/hero/title/tr", keyword: "minLength" }));

    const extra = { ...site, hacked: true };
    const extraResult = await api("/api/content", { method: "POST", json: extra, withCsrf: true });
    expect(extraResult.body.errors).toContainEqual(expect.objectContaining({ path: "/hacked", keyword: "additionalProperties" }));

    const badUrl = structuredClone(site);
    badUrl.projects.items[0].siteUrl = "javascript:alert(1)";
    const badUrlResult = await api("/api/content", { method: "POST", json: badUrl, withCsrf: true });
    expect(badUrlResult.body.errors).toContainEqual(expect.objectContaining({ path: "/projects/items/0/siteUrl", keyword: "pattern" }));
  });

  let firstEtag;
  test("geçerli içerik yayınlanır, ETag ile önbelleklenebilir", async () => {
    const saved = await api("/api/content", { method: "POST", json: contentWithTitle("Birinci"), withCsrf: true });
    expect(saved.status).toBe(200);
    firstEtag = saved.body.etag;

    const read = await api("/api/content");
    expect(read.status).toBe(200);
    expect(read.body.hero.title.tr).toBe("Birinci");
    expect(read.headers.get("etag")).toBe(firstEtag);
    expect((await api("/api/content", { headers: { "If-None-Match": firstEtag } })).status).toBe(304);
  });

  test("eski ETag ile kaydetmek çakışma (409) verir; geçmiş ve geri yükleme çalışır", async () => {
    const second = await api("/api/content", {
      method: "POST",
      json: contentWithTitle("İkinci"),
      withCsrf: true,
      headers: { "If-Match": firstEtag },
    });
    expect(second.status).toBe(200);

    const stale = await api("/api/content", {
      method: "POST",
      json: contentWithTitle("Üçüncü"),
      withCsrf: true,
      headers: { "If-Match": firstEtag },
    });
    expect(stale.status).toBe(409);

    // Cloudflare sıkıştırırken etiketi zayıflatır (W/"…"), sunucu -gzip ekleyebilir: yine de aynı sürüm sayılmalı
    const current = (await api("/api/content")).headers.get("etag");
    const weak = await api("/api/content", {
      method: "POST",
      json: contentWithTitle("İkinci"),
      withCsrf: true,
      headers: { "If-Match": `W/${current.replace(/"$/, '-gzip"')}` },
    });
    expect(weak.status).toBe(200);
    const staleWeak = await api("/api/content", {
      method: "POST",
      json: contentWithTitle("Üçüncü"),
      withCsrf: true,
      headers: { "If-Match": `W/${firstEtag}` },
    });
    expect(staleWeak.status).toBe(409);
    expect((await api("/api/content", { headers: { "If-None-Match": `W/${weak.body.etag}` } })).status).toBe(304);

    const history = await api("/api/content/history");
    expect(history.body.items).toHaveLength(2);
    // En yeni önce: [İkinci'nin yedeği, Birinci'nin yedeği]
    expect(history.body.items[0].id > history.body.items[1].id).toBe(true);
    const restored = await api("/api/content/restore", { method: "POST", json: { id: history.body.items[1].id }, withCsrf: true });
    expect(restored.status).toBe(200);
    expect((await api("/api/content")).body.hero.title.tr).toBe("Birinci");

    const missing = await api("/api/content/restore", { method: "POST", json: { id: "../config" }, withCsrf: true });
    expect(missing.status).toBe(404);
  });

  test("görsel yüklenir ve sunulur; görsel olmayan dosya reddedilir", async () => {
    const form = new FormData();
    form.append("file", new Blob([PNG], { type: "image/png" }), "pixel.png");
    const uploaded = await api("/api/media", { method: "POST", form, withCsrf: true });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.url).toMatch(/^\/api\/media\/\d{8}-[a-f0-9]{16}\.png$/);

    const response = await fetch(base + uploaded.body.url);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await response.arrayBuffer()).equals(PNG)).toBe(true);

    // Uzantısı ve bildirilen türü görsel olan sahte dosya
    const fake = new FormData();
    fake.append("file", new Blob(["<?php echo 'x';"], { type: "image/png" }), "evil.png");
    expect((await api("/api/media", { method: "POST", form: fake, withCsrf: true })).status).toBe(415);

    // CSRF'siz yükleme
    const noCsrf = new FormData();
    noCsrf.append("file", new Blob([PNG], { type: "image/png" }), "pixel.png");
    expect((await api("/api/media", { method: "POST", form: noCsrf })).status).toBe(403);
  });

  test("veri klasörü dışına çıkılamaz", async () => {
    expect((await api("/api/media/..%2fconfig.php")).status).toBe(404);
    expect((await api("/api/media/config.php")).status).toBe(404);
  });

  test("çıkış yapılınca oturum kapanır", async () => {
    expect((await api("/api/logout", { method: "POST", json: {}, withCsrf: true })).status).toBe(200);
    cookie = "";
    expect((await api("/api/session")).body).toEqual({ authenticated: false });
  });

  test("5 hatalı denemeden sonra doğru şifre de geçici olarak engellenir", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await login("yanlis")).status).toBe(401);
    }
    const blocked = await login();
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("900");
  }, 20000);
});
