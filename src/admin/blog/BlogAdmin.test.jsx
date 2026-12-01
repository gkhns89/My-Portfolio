import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminApp from "../AdminApp";
import starter from "../../blog/starter-posts.json";

const emptyPost = {
  id: "p_0123456789ab",
  createdAt: "2026-12-01T10:00:00+00:00",
  updatedAt: "2026-12-01T10:00:00+00:00",
  publishedAt: null,
  data: {
    status: "taslak",
    slug: "yeni-yazi",
    date: "2026-12-01",
    title: { tr: "" },
    summary: { tr: "" },
    body: { tr: "" },
    cover: "",
    coverAlt: { tr: "" },
    tags: [],
  },
};

const server = (handlers) => {
  const calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init = {}) => {
      const method = init.method ?? "GET";
      const body = init.body && typeof init.body === "string" ? JSON.parse(init.body) : init.body;
      calls.push({ url, method, headers: init.headers ?? {}, body });
      const handler = handlers[`${method} ${url}`];
      const [status, response] = handler ? handler(body) : [404, { error: "not_found" }];
      return { ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(response) };
    })
  );
  return calls;
};

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
      </Routes>
    </MemoryRouter>
  );

afterEach(() => vi.unstubAllGlobals());

test("hazır taslaklar listelenir ve taslak olarak eklenir; eklenenler tekrar önerilmez", async () => {
  let items = [];
  const calls = server({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-1" }],
    "GET /api/posts": () => [200, { items }],
    "POST /api/posts": (body) => {
      items = [...items, { id: `p_00000000000${items.length}`, slug: body.data.slug, status: "taslak", title: body.data.title.tr, date: body.data.date, languages: ["tr"] }];
      return [201, { post: { ...emptyPost, data: body.data } }];
    },
  });
  renderAt("/admin/blog");

  const section = await screen.findByRole("region", { name: "Hazır taslaklar" });
  expect(within(section).getAllByRole("button", { name: "Taslak olarak ekle" })).toHaveLength(starter.posts.length);
  fireEvent.click(within(section).getByRole("button", { name: "Hepsini taslak olarak ekle" }));

  expect(await screen.findByRole("link", { name: starter.posts[0].title.tr })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Hazır taslaklar" })).not.toBeInTheDocument();
  const created = calls.filter((c) => c.method === "POST" && c.url === "/api/posts");
  expect(created).toHaveLength(starter.posts.length);
  expect(created.every((c) => c.body.data.status === "taslak" && c.headers["X-CSRF-Token"] === "csrf-1")).toBe(true);
});

test("adres Türkçe başlıktan oluşur; yayınlamak için özet ve metin gerekir; Markdown önizlenir", async () => {
  const calls = server({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-1" }],
    [`GET /api/posts/${emptyPost.id}`]: () => [200, { post: emptyPost }],
    [`POST /api/posts/${emptyPost.id}`]: (body) => [200, { post: { ...emptyPost, publishedAt: "2026-12-01T11:00:00+00:00", data: body } }],
  });
  renderAt(`/admin/blog/${emptyPost.id}`);

  fireEvent.change(await screen.findByLabelText("Başlık"), { target: { value: "Gümrük.io'yu Nasıl Kurduk?" } });
  expect(screen.getByLabelText("Adres")).toHaveValue("gumruk-io-yu-nasil-kurduk");

  fireEvent.change(screen.getByLabelText("Durum"), { target: { value: "yayinda" } });
  fireEvent.click(screen.getAllByRole("button", { name: "Kaydet" })[0]);
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Özet › Türkçe: yayınlamak için gerekli");
  expect(alert).toHaveTextContent("Metin › Türkçe: yayınlamak için gerekli");
  expect(calls.some((c) => c.method === "POST")).toBe(false);

  fireEvent.change(screen.getByLabelText("Özet"), { target: { value: "Kısa özet" } });
  fireEvent.change(screen.getByLabelText("Metin"), { target: { value: "## Bölüm\n\n**önemli**" } });
  // Canlı önizleme sitedeki gösterimle aynı
  const preview = screen.getByLabelText("Metin önizleme");
  expect(within(preview).getByRole("heading", { level: 2, name: "Bölüm" })).toBeInTheDocument();

  fireEvent.click(screen.getAllByRole("button", { name: "Kaydet" })[0]);
  expect(await screen.findAllByRole("button", { name: "Kaydedildi" })).not.toHaveLength(0);
  const saved = calls.find((c) => c.method === "POST" && c.url === `/api/posts/${emptyPost.id}`).body;
  expect(saved).toMatchObject({ status: "yayinda", slug: "gumruk-io-yu-nasil-kurduk", summary: { tr: "Kısa özet" } });
  expect(screen.getByRole("link", { name: "Sitede gör" })).toHaveAttribute("href", "/blog/gumruk-io-yu-nasil-kurduk");
});
