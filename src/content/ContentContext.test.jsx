import { act, render, screen } from "@testing-library/react";
import LanguagePreferenceProvider from "../Contexts/LnContext";
import { ContentProvider, REMOTE_WAIT_MS, useContent } from "./ContentContext";
import site from "./site.json";

const HeroTitle = () => {
  const { content, t } = useContent();
  return <h1>{t(content.hero.title)}</h1>;
};

const renderTitle = () =>
  render(
    <LanguagePreferenceProvider>
      <ContentProvider>
        <HeroTitle />
      </ContentProvider>
    </LanguagePreferenceProvider>
  );

const withTitle = (title, patch = {}) => {
  const copy = structuredClone(site);
  copy.hero.title.tr = title;
  return { ...copy, ...patch };
};

const respond = (status, body) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const mockFetch = (impl) => vi.stubGlobal("fetch", vi.fn(impl));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("language", JSON.stringify("tr"));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("VITE_CONTENT_URL yoksa gömülü içerik hemen kullanılır ve istek atılmaz", () => {
  vi.stubEnv("VITE_CONTENT_URL", "");
  mockFetch(() => Promise.reject(new Error("çağrılmamalı")));
  renderTitle();
  expect(screen.getByRole("heading")).toHaveTextContent(site.hero.title.tr);
  expect(fetch).not.toHaveBeenCalled();
});

test("uzak içerik gelince uygulanır ve önbelleğe yazılır", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(respond(200, withTitle("Uzaktan gelen başlık")));
  renderTitle();
  expect(await screen.findByText("Uzaktan gelen başlık")).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith("/api/content", expect.anything());
  expect(JSON.parse(localStorage.getItem("site-content-cache")).hero.title.tr).toBe("Uzaktan gelen başlık");
});

test("önbellekteki içerik beklemeden gösterilir, sonra sunucudakiyle güncellenir", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  localStorage.setItem("site-content-cache", JSON.stringify(withTitle("Önbellekteki başlık")));
  let resolve;
  mockFetch(() => new Promise((r) => (resolve = r)));
  renderTitle();
  expect(screen.getByRole("heading")).toHaveTextContent("Önbellekteki başlık");
  await act(async () => resolve(await respond(200, withTitle("Yeni başlık"))()));
  expect(screen.getByRole("heading")).toHaveTextContent("Yeni başlık");
});

test("sunucuda henüz içerik yoksa (404) uyarı vermeden gömülü içerik kullanılır", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(respond(404, { error: "not_found" }));
  renderTitle();
  expect(await screen.findByRole("heading")).toHaveTextContent(site.hero.title.tr);
  expect(console.warn).not.toHaveBeenCalled();
});

test("ağ hatasında gömülü içerik kullanılır", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(() => Promise.reject(new Error("ağ yok")));
  renderTitle();
  expect(await screen.findByRole("heading")).toHaveTextContent(site.hero.title.tr);
  expect(console.warn).toHaveBeenCalled();
});

test("desteklenmeyen sürüm reddedilir", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(respond(200, withTitle("Yanlış sürüm", { version: 2 })));
  renderTitle();
  expect(await screen.findByRole("heading")).toHaveTextContent(site.hero.title.tr);
  expect(console.warn).toHaveBeenCalled();
});

test("sunucu yavaşsa bekleme süresi sonunda gömülü içerikle açılır", async () => {
  vi.useFakeTimers();
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(() => new Promise(() => {})); // hiç cevap gelmiyor
  renderTitle();
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  await act(async () => vi.advanceTimersByTime(REMOTE_WAIT_MS));
  expect(screen.getByRole("heading")).toHaveTextContent(site.hero.title.tr);
});
