import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { toast } from "react-toastify";
import AdminApp from "../AdminApp";

const stored = {
  host: "mail.kurumsaleposta.com",
  port: 465,
  secure: "ssl",
  user: "dev@ornek.test",
  from: "",
  hasPassword: true,
  configSmtp: false,
  phpMail: false,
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
      return { ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) };
    })
  );
  return calls;
};

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={["/admin/ayarlar"]}>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
      </Routes>
    </MemoryRouter>
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("kayıtlı şifre gösterilmez; şifre yalnız yazılınca gönderilir; sunucu değişince yeniden istenir", async () => {
  const calls = server({
    "GET /api/session": () => [200, { authenticated: true, csrfToken: "csrf-1" }],
    "GET /api/settings/mail": () => [200, { settings: stored }],
    "POST /api/settings/mail": (init) => {
      const body = JSON.parse(init.body);
      return [200, { settings: { ...stored, ...body, password: undefined, hasPassword: true }, passwordCleared: false }];
    },
    "POST /api/settings/mail/test": () => [422, { error: "mail_failed", message: "E-posta gönderilemedi: SMTP kimlik doğrulama başarısız: 535" }],
  });
  renderSettings();

  const password = await screen.findByLabelText("Şifre");
  expect(password).toHaveValue("");
  expect(screen.getByText(/Şifre kayıtlı ✓/)).toBeInTheDocument();
  expect(screen.getByText(/Panel ayarı kullanılıyor/)).toBeInTheDocument();

  // Yalnız gönderen adresi değiştir → şifre gönderilmez
  fireEvent.change(screen.getByLabelText("Gönderen adres"), { target: { value: "dev@ornek.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
  await screen.findByRole("button", { name: "Kaydedildi" });
  const first = calls.find((c) => c.method === "POST" && c.url === "/api/settings/mail");
  expect(first.headers["X-CSRF-Token"]).toBe("csrf-1");
  expect(first.body).not.toHaveProperty("password");
  expect(first.body).toMatchObject({ host: "mail.kurumsaleposta.com", port: 465, from: "dev@ornek.test" });

  // Sunucu değişince uyarı; şifre yazılınca gönderilir
  fireEvent.change(screen.getByLabelText("Giden sunucu (SMTP)"), { target: { value: "smtp.baska.test" } });
  expect(screen.getByText(/şifreyi yeniden girin/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: "yeni-sifre" } });
  fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
  await screen.findByRole("button", { name: "Kaydedildi" });
  expect(calls.filter((c) => c.url === "/api/settings/mail" && c.method === "POST").at(-1).body.password).toBe("yeni-sifre");
  expect(screen.getByLabelText("Şifre")).toHaveValue("");

  // Deneme e-postası hatasının nedeni gösterilir
  const toastError = vi.spyOn(toast, "error");
  fireEvent.click(screen.getByRole("button", { name: "Deneme e-postası gönder" }));
  await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.stringContaining("535")));
});
