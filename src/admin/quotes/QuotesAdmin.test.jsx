import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminApp from "../AdminApp";
import defaults from "../../quotes/quote-defaults.json";

const created = {
  id: "q_0123456789ab",
  token: "AbCdEfGhIjKlMnOpQrStUv",
  number: "GC-2026-001",
  createdAt: "2026-12-01T10:00:00+03:00",
  updatedAt: "2026-12-01T10:00:00+03:00",
  expired: false,
  tracking: { views: 0, firstViewAt: null, lastViewAt: null },
  acceptance: null,
  data: {
    status: "taslak",
    title: "Yeni teklif",
    client: { name: "Müşteri adı" },
    date: "2026-12-01",
    validUntil: "2026-12-16",
    currency: "TRY",
    vatNote: defaults.vatNote,
    intro: "",
    packagesAreAlternatives: false,
    packages: [{ id: "paket-1", name: "Paket", kind: "tek-seferlik", price: 0, description: "", sections: [] }],
    extras: [],
    timeline: { intro: "", steps: [], total: "" },
    payment: defaults.payment,
    warranty: defaults.warranty,
    warrantyNote: defaults.warrantyNote,
    terms: defaults.terms,
    whyUs: defaults.whyUs,
    provider: defaults.provider,
    internalNote: "",
  },
};

const server = (handlers) => {
  const calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init = {}) => {
      const method = init.method ?? "GET";
      calls.push({ url, method, headers: init.headers ?? {}, body: init.body && JSON.parse(init.body) });
      const handler = handlers[`${method} ${url}`];
      const [status, body] = handler ? handler(init) : [404, { error: "not_found" }];
      return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => null },
        text: async () => JSON.stringify(body),
      };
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

test("yeni teklif oluşturulur, erişim kodu bir kez gösterilir; hatalı alanlar kaydedilmeden listelenir", async () => {
  const calls = server({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-1" }],
    "GET /api/quotes": () => [200, { items: [] }],
    "POST /api/quotes": () => [201, { quote: created, code: "ABCD-EFGH-JKMN" }],
    [`GET /api/quotes/${created.id}`]: () => [200, { quote: created }],
    [`POST /api/quotes/${created.id}`]: (init) => [200, { quote: { ...created, data: JSON.parse(init.body) } }],
  });
  renderAt("/admin/teklifler");

  expect(await screen.findByText(/Henüz teklif yok/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "+ Yeni teklif" }));

  expect(await screen.findByText("ABCD-EFGH-JKMN")).toBeInTheDocument();
  expect(calls.find((c) => c.method === "POST" && c.url === "/api/quotes").headers["X-CSRF-Token"]).toBe("csrf-1");
  expect(screen.getByText(/teklif\/AbCdEfGhIjKlMnOpQrStUv/)).toBeInTheDocument();

  // Başlığı silip kaydetmeyi dene → istemci tarafı doğrulama
  fireEvent.change(screen.getByLabelText("Teklif başlığı"), { target: { value: "" } });
  fireEvent.click(screen.getAllByRole("button", { name: "Kaydet" })[0]);
  expect(await screen.findByText(/Başlık: boş bırakılamaz/)).toBeInTheDocument();
  expect(calls.some((c) => c.method === "POST" && c.url === `/api/quotes/${created.id}`)).toBe(false);

  // Düzeltip yayınla; satır listesi (her satır bir madde) diziye çevrilir
  fireEvent.change(screen.getByLabelText("Teklif başlığı"), { target: { value: "Kurumsal Site" } });
  fireEvent.change(screen.getByLabelText("Durum"), { target: { value: "yayinda" } });
  fireEvent.change(screen.getByLabelText("Ödeme koşulları"), { target: { value: "Peşin\n\n  Havale  \n" } });
  fireEvent.click(screen.getAllByRole("button", { name: "Kaydet" })[0]);

  expect(await screen.findAllByRole("button", { name: "Kaydedildi" })).not.toHaveLength(0);
  const saved = calls.find((c) => c.method === "POST" && c.url === `/api/quotes/${created.id}`).body;
  expect(saved).toMatchObject({ title: "Kurumsal Site", status: "yayinda", payment: ["Peşin", "Havale"] });
});

test("kabul edilmiş teklif kilitlidir: form yerine kabul edilen hali gösterilir", async () => {
  const accepted = {
    ...created,
    data: { ...created.data, status: "yayinda", title: "Güncel başlık" },
    acceptance: {
      acceptedAt: "2026-12-02T10:00:00+03:00",
      name: "Ayşe Yılmaz",
      packageId: null,
      ipHash: "x",
      snapshot: { ...created.data, status: "yayinda", title: "Kabul edilen başlık" },
    },
  };
  server({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-1" }],
    [`GET /api/quotes/${created.id}`]: () => [200, { quote: accepted }],
  });
  renderAt(`/admin/teklifler/${created.id}`);

  expect(await screen.findByText(/kabul edildiği için kilitli/)).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1, name: "Kabul edilen başlık" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Teklif başlığı")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Kaydet/ })).not.toBeInTheDocument();
});

test("yayındaki teklif kaydedilince müşteriye e-postayla gönderme sorulur; yeni kodla gönderilir", async () => {
  const published = {
    ...created,
    data: { ...created.data, status: "yayinda", title: "Kurumsal Site", client: { name: "Örnek Firma", email: "musteri@ornek.test" } },
  };
  const calls = server({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-1" }],
    [`GET /api/quotes/${created.id}`]: () => [200, { quote: published }],
    [`POST /api/quotes/${created.id}`]: (init) => [200, { quote: { ...published, data: JSON.parse(init.body) } }],
    [`POST /api/quotes/${created.id}/send`]: () => [
      200,
      { quote: { ...published, sent: [{ at: "2026-12-01T10:00:00+03:00", to: "musteri@ornek.test", withCode: true }] }, code: "WXYZ-2345-6789" },
    ],
  });
  renderAt(`/admin/teklifler/${created.id}`);

  fireEvent.change(await screen.findByLabelText("Teklif başlığı"), { target: { value: "Kurumsal Site v2" } });
  fireEvent.click(screen.getAllByRole("button", { name: "Kaydet" })[0]);

  const panel = await screen.findByRole("region", { name: "E-postayla gönder" });
  expect(panel).toHaveTextContent("Teklif müşteriye e-postayla gönderilsin mi?");
  expect(screen.getByLabelText("Alıcı")).toHaveValue("musteri@ornek.test");
  // Kod ekranda değil → varsayılan "yalnız link"; mevcut kod seçeneği yok
  expect(screen.getByRole("radio", { name: /Yalnız link/ })).toBeChecked();
  expect(screen.queryByRole("radio", { name: /Ekranda görünen kodu/ })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("radio", { name: /Yeni kod oluştur/ }));
  fireEvent.click(screen.getByRole("button", { name: "Gönder" }));

  expect(await screen.findByText("WXYZ-2345-6789")).toBeInTheDocument(); // yeni kod bir kez gösterilir
  const sent = calls.find((c) => c.url === `/api/quotes/${created.id}/send`);
  expect(sent.body).toEqual({ to: "musteri@ornek.test", newCode: true });
  expect(sent.headers["X-CSRF-Token"]).toBe("csrf-1");
  expect(screen.queryByRole("region", { name: "E-postayla gönder" })).not.toBeInTheDocument();
  expect(screen.getByText(/musteri@ornek\.test \(kodlu\)/)).toBeInTheDocument();
});
