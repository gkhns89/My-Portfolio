// PHP API'yi testlerde ayağa kaldıran yardımcı (php -S + geçici veri klasörü).
// API_TEST_URL / API_TEST_DATA_DIR verilirse dışarıda çalışan bir sunucu kullanılır (ör. Docker'da başka PHP sürümü).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const TEST_PASSWORD = "test-password-123";
// password_hash("test-password-123", PASSWORD_DEFAULT)
const PASSWORD_HASH = "$2y$10$bnKMap.zfPSAu25dfUNgSeI45qFUZ19Syl2.NElfZe37X3HXII3CO";

export const external = Boolean(process.env.API_TEST_URL);
export const phpAvailable = external || spawnSync("php", ["-v"]).status === 0;

export async function startApi() {
  let base;
  let dataDir;
  let server;
  if (external) {
    base = process.env.API_TEST_URL;
    dataDir = process.env.API_TEST_DATA_DIR;
    for (const entry of readdirSync(dataDir)) rmSync(join(dataDir, entry), { recursive: true, force: true });
  } else {
    dataDir = mkdtempSync(join(tmpdir(), "portfolio-api-"));
    const port = 19000 + Math.floor(Math.random() * 1000);
    base = `http://127.0.0.1:${port}`;
    server = spawn("php", ["-S", `127.0.0.1:${port}`, "public/api/index.php"], {
      env: { ...process.env, PORTFOLIO_DATA_DIR: dataDir },
      stdio: "ignore",
    });
  }
  mkdirSync(dataDir, { recursive: true });
  // extra: config.php dizisine eklenecek PHP (ör. "'smtp' => [...]"); verilmezse e-postalar mail.log'a yazılır
  const writeConfig = (extra = "'mail_transport' => 'log'") =>
    writeFileSync(join(dataDir, "config.php"), `<?php return ['admin_password_hash' => '${PASSWORD_HASH}', ${extra}];`);
  writeConfig();
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/api`)).ok) break;
    } catch {
      // henüz hazır değil
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  return {
    base,
    dataDir,
    writeConfig,
    mailLog: () => {
      const file = join(dataDir, "mail.log");
      return existsSync(file)
        ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
        : [];
    },
    stop: () => {
      server?.kill();
      if (!external) rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/** Çerez ve CSRF anahtarını hatırlayan küçük istemci. */
export function createClient(base) {
  let cookie = "";
  let csrf = "";
  const request = async (path, { method = "GET", json, headers = {}, withCsrf = false } = {}) => {
    const init = { method, headers: { ...headers }, redirect: "manual" };
    if (cookie) init.headers.Cookie = cookie;
    if (withCsrf) init.headers["X-CSRF-Token"] = csrf;
    if (json !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(json);
    }
    const response = await fetch(base + path, init);
    for (const line of response.headers.getSetCookie?.() ?? []) {
      const pair = line.split(";")[0];
      cookie = pair.endsWith("=") ? "" : pair;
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
  return {
    request,
    login: async (password = TEST_PASSWORD) => {
      const result = await request("/api/login", { method: "POST", json: { password } });
      if (result.status === 200) csrf = result.body.csrfToken;
      return result;
    },
  };
}
