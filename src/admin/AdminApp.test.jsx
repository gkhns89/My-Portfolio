import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminApp from "./AdminApp";
import site from "../content/site.json";

// Basit sahte API: yolları ve yöntemleri sırayla eşleştirir, gönderilen istekleri kaydeder
const createServer = (handlers) => {
  const calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init = {}) => {
      const method = init.method ?? "GET";
      calls.push({ url, method, headers: init.headers ?? {}, body: init.body });
      const handler = handlers[`${method} ${url}`];
      const [status, body, headers = {}] = handler ? handler(init) : [404, { error: "not_found" }];
      return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: (name) => headers[name] ?? null },
        text: async () => (body === undefined ? "" : JSON.stringify(body)),
      };
    })
  );
  return calls;
};

// App.jsx'teki gibi /admin/* altında
const renderAdmin = (path = "/admin") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
      </Routes>
    </MemoryRouter>
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const login = async () => {
  fireEvent.change(await screen.findByLabelText("Şifre"), { target: { value: "dogru-sifre" } });
  fireEvent.click(screen.getByRole("button", { name: "Giriş yap" }));
};

test("oturum yoksa giriş formu gösterilir ve hatalı şifre mesajı görünür", async () => {
  createServer({
    "GET /api/session": () => [200, { authenticated: false }],
    "POST /api/login": () => [401, { error: "invalid_credentials", message: "Şifre hatalı." }],
  });
  renderAdmin();
  await login();
  expect(await screen.findByRole("alert")).toHaveTextContent("Şifre hatalı.");
});

test("giriş sonrası içerik düzenlenip CSRF anahtarıyla yayınlanır", async () => {
  const calls = createServer({
    "GET /api/session": () => [200, { authenticated: false }],
    "POST /api/login": () => [200, { authenticated: true, csrfToken: "csrf-123" }],
    "GET /api/content": () => [404, { error: "not_found" }],
    "POST /api/content": () => [200, { saved: true, etag: '"yeni"' }],
  });
  renderAdmin();
  await login();

  // Sunucuda içerik yokken sitedeki gömülü içerikle başlar
  expect(await screen.findByText(/henüz yayınlanmış içerik yok/)).toBeInTheDocument();

  const title = within(screen.getByRole("group", { name: "Başlık" }));
  fireEvent.change(title.getByLabelText("Türkçe"), { target: { value: "Yeni başlık" } });
  expect(screen.getByRole("status")).toHaveTextContent("Yayınlanmamış değişiklikler var.");

  fireEvent.click(screen.getByRole("button", { name: "Yayınla" }));
  expect(await screen.findByText("Tüm değişiklikler yayında.")).toBeInTheDocument();

  const save = calls.find((call) => call.method === "POST" && call.url === "/api/content");
  expect(save.headers["X-CSRF-Token"]).toBe("csrf-123");
  expect(JSON.parse(save.body).hero.title).toEqual({ ...site.hero.title, tr: "Yeni başlık" });
});

test("zorunlu alan boşaltılınca hata gösterilir ve yayınlama kapanır", async () => {
  createServer({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-123" }],
    "GET /api/content": () => [200, site, { ETag: '"v1"' }],
  });
  renderAdmin();

  const title = within(await screen.findByRole("group", { name: "Başlık" }));
  fireEvent.change(title.getByLabelText("English"), { target: { value: "" } });

  expect(title.getByText("Boş bırakılamaz.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Yayınla" })).toBeDisabled();
  expect(screen.getByRole("tab", { name: /Giriş/ })).toHaveTextContent("1");
});

test("listeye yeni proje eklenir ve sekme hatası gösterir", async () => {
  createServer({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-123" }],
    "GET /api/content": () => [200, site, { ETag: '"v1"' }],
  });
  renderAdmin();

  fireEvent.click(await screen.findByRole("tab", { name: "Projeler" }));
  fireEvent.click(screen.getByRole("button", { name: "+ Yeni ekle" }));

  expect(screen.getByRole("heading", { level: 3, name: /Proje listesi/ })).toHaveTextContent(
    `(${site.projects.items.length + 1})`
  );
  // Yeni projenin başlık ve adresleri boş → sekmede hata sayısı görünür, yayınlama kapalı
  expect(screen.getByRole("tab", { name: /Projeler/ }).textContent).toMatch(/^Projeler\d+$/);
  expect(screen.getByRole("button", { name: "Yayınla" })).toBeDisabled();
});

test("API'ye ulaşılamazsa açıklayıcı mesaj gösterilir", async () => {
  createServer({
    "GET /api/session": () => [500, { error: "php_version", message: "API PHP 8.0 veya üstü gerektirir" }],
  });
  renderAdmin();
  expect(await screen.findByRole("alert")).toHaveTextContent("API PHP 8.0 veya üstü gerektirir");
});

test("proje kartı link yazıları nereye gittiklerini açıkça söyler", async () => {
  createServer({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-123" }],
    "GET /api/content": () => [200, site, { ETag: '"v1"' }],
  });
  renderAdmin();

  fireEvent.click(await screen.findByRole("tab", { name: "Arayüz metinleri" }));
  expect(screen.getAllByLabelText("Site linkinin yazısı (projenin site adresine gider)")).toHaveLength(2);
  expect(screen.getAllByLabelText("GitHub linkinin yazısı (projenin GitHub adresine gider)")).toHaveLength(2);
});

test("repodaki içerik yayındakinden farklıysa taslağa alınabilir", async () => {
  const older = structuredClone(site);
  older.projects.items = older.projects.items.slice(0, 2);
  createServer({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-123" }],
    "GET /api/content": () => [200, older, { ETag: '"v1"' }],
  });
  renderAdmin();

  fireEvent.click(await screen.findByRole("button", { name: "Repodaki sürümü taslağa al" }));
  // Tarayıcı kutusu değil, panelin onay penceresi
  const dialog = await screen.findByRole("alertdialog", { name: "Repodaki sürüm taslağa alınsın mı?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Taslağa al" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Yayınlanmamış değişiklikler var.");
  fireEvent.click(screen.getByRole("tab", { name: "Projeler" }));
  expect(screen.getByRole("heading", { level: 3, name: /Proje listesi/ })).toHaveTextContent(
    `(${site.projects.items.length})`
  );
});

test("yayındaki içerik repodakiyle aynıysa taslağa alma bölümü görünmez", async () => {
  createServer({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-123" }],
    "GET /api/content": () => [200, site, { ETag: '"v1"' }],
  });
  renderAdmin();
  await screen.findByRole("tab", { name: "Giriş" });
  expect(screen.queryByRole("button", { name: "Repodaki sürümü taslağa al" })).not.toBeInTheDocument();
});
