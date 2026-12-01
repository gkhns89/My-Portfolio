import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import QuotePage from "./QuotePage";
import defaults from "./quote-defaults.json";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";

const quote = (overrides = {}) => ({
  number: "GC-2026-001",
  expired: false,
  acceptance: null,
  data: {
    status: "yayinda",
    title: "Web Sitesi Teklifi",
    client: { name: "Örnek Firma A.Ş." },
    date: "2026-12-01",
    validUntil: "2026-12-16",
    currency: "TRY",
    vatNote: defaults.vatNote,
    intro: "Merhaba, **önemli** <img src=x onerror=alert(1)>",
    packagesAreAlternatives: true,
    packages: [
      { id: "premium", name: "Premium", kind: "tek-seferlik", price: 45000, sections: [{ title: "Kapsam", items: ["Tasarım"] }] },
      { id: "bakim", name: "Bakım", kind: "aylik", price: 2500 },
    ],
    payment: defaults.payment,
    whyUs: defaults.whyUs,
    provider: defaults.provider,
  },
  ...overrides,
});

const server = (handlers) => {
  const calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init = {}) => {
      const method = init.method ?? "GET";
      calls.push({ url, method, headers: init.headers ?? {}, body: init.body && JSON.parse(init.body) });
      const handler = handlers[`${method} ${url}`];
      const [status, body] = handler ? handler(init) : [404, { error: "not_found", message: "Teklif bulunamadı." }];
      return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
    })
  );
  return calls;
};

const renderPage = (token = TOKEN) =>
  render(
    <MemoryRouter initialEntries={[`/teklif/${token}`]}>
      <Routes>
        <Route path="/teklif/:token" element={<QuotePage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  document.head.querySelectorAll('meta[name="robots"], meta[name="referrer"]').forEach((meta) => meta.remove());
});

test("kod girilince teklif açılır; metin HTML olarak yorumlanmaz, kalın işareti çalışır", async () => {
  const calls = server({
    [`POST /api/q/${TOKEN}/unlock`]: () => [200, { access: "erisim-1", quote: quote() }],
  });
  const { container } = renderPage();
  expect(document.head.querySelector('meta[name="robots"]').content).toContain("noindex");
  expect(document.head.querySelector('meta[name="referrer"]').content).toBe("no-referrer");

  fireEvent.change(screen.getByLabelText("Erişim kodu"), { target: { value: "abcd-efgh-jkmn" } });
  fireEvent.click(screen.getByRole("button", { name: "Teklifi aç" }));

  expect(await screen.findByRole("heading", { name: "Web Sitesi Teklifi" })).toBeInTheDocument();
  expect(calls[0].body).toEqual({ code: "abcd-efgh-jkmn" });
  expect(container.querySelector('img[src="x"]')).toBeNull(); // enjekte edilen <img> render edilmez (logo hariç)
  expect(screen.getByText(/<img src=x onerror/)).toBeInTheDocument();
  expect(screen.getByText("önemli").tagName).toBe("STRONG");
  expect(screen.getByText(/45\.000/)).toBeInTheDocument();
  expect(sessionStorage.getItem(`quote-access:${TOKEN}`)).toBe("erisim-1");
});

test("hatalı kodda mesaj gösterilir", async () => {
  server({ [`POST /api/q/${TOKEN}/unlock`]: () => [401, { error: "invalid_code", message: "Erişim kodu hatalı." }] });
  renderPage();
  fireEvent.change(screen.getByLabelText("Erişim kodu"), { target: { value: "YANLIS-KOD" } });
  fireEvent.click(screen.getByRole("button", { name: "Teklifi aç" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Erişim kodu hatalı.");
});

test("aynı sekmede kayıtlı erişimle doğrudan açılır, alternatif paket seçilerek kabul edilir", async () => {
  sessionStorage.setItem(`quote-access:${TOKEN}`, "erisim-1");
  const accepted = quote({ acceptance: { acceptedAt: "2026-12-02T10:00:00+03:00", name: "Ayşe Yılmaz", packageId: "premium" } });
  const calls = server({
    [`GET /api/q/${TOKEN}`]: () => [200, { quote: quote() }],
    [`POST /api/q/${TOKEN}/accept`]: () => [200, { quote: accepted }],
  });
  renderPage();

  const form = (await screen.findByRole("heading", { name: "Teklifi onayla" })).closest("section");
  const submit = within(form).getByRole("button", { name: "Teklifi kabul ediyorum" });
  fireEvent.change(within(form).getByLabelText("Ad soyad"), { target: { value: "Ayşe Yılmaz" } });
  fireEvent.click(within(form).getByRole("checkbox"));
  expect(submit).toBeDisabled(); // paket seçilmedi
  fireEvent.click(within(form).getByRole("radio", { name: "Premium" }));
  fireEvent.click(submit);

  expect(await screen.findByRole("status")).toHaveTextContent("kabulünüz kaydedildi");
  expect(calls.at(-1).headers["X-Quote-Access"]).toBe("erisim-1");
  expect(calls.at(-1).body).toEqual({ name: "Ayşe Yılmaz", packageId: "premium", confirm: true });
  expect(screen.queryByRole("heading", { name: "Teklifi onayla" })).not.toBeInTheDocument();
  expect(screen.getByText("✓ Kabul edilen paket")).toBeInTheDocument();
});

test("süresi dolmuş, bulunamayan ve geçersiz linkler", async () => {
  sessionStorage.setItem(`quote-access:${TOKEN}`, "erisim-1");
  server({ [`GET /api/q/${TOKEN}`]: () => [410, { error: "expired", message: "Bu teklifin geçerlilik süresi doldu." }] });
  const { unmount } = renderPage();
  expect(await screen.findByRole("heading", { name: "Teklifin süresi doldu" })).toBeInTheDocument();
  unmount();

  renderPage("kisa");
  expect(screen.getByRole("heading", { name: "Teklif bulunamadı" })).toBeInTheDocument();
});

test("erişim anahtarının süresi geçtiyse kod tekrar sorulur", async () => {
  sessionStorage.setItem(`quote-access:${TOKEN}`, "eski");
  server({ [`GET /api/q/${TOKEN}`]: () => [401, { error: "code_required" }] });
  renderPage();
  expect(await screen.findByLabelText("Erişim kodu")).toBeInTheDocument();
  expect(sessionStorage.getItem(`quote-access:${TOKEN}`)).toBeNull();
});
