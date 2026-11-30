import { render, screen } from "@testing-library/react";
import LanguagePreferenceProvider from "../Contexts/LnContext";
import { ContentProvider, useContent } from "./ContentContext";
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

const remoteContent = (patch) => {
  const copy = structuredClone(site);
  copy.hero.title.tr = "Uzaktan gelen başlık";
  return { ...copy, ...patch };
};

const mockFetch = (impl) => vi.stubGlobal("fetch", vi.fn(impl));

beforeEach(() => {
  localStorage.setItem("language", JSON.stringify("tr"));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("VITE_CONTENT_URL yoksa gömülü içerik kullanılır ve istek atılmaz", () => {
  vi.stubEnv("VITE_CONTENT_URL", "");
  mockFetch(() => Promise.reject(new Error("çağrılmamalı")));
  renderTitle();
  expect(screen.getByRole("heading")).toHaveTextContent(site.hero.title.tr);
  expect(fetch).not.toHaveBeenCalled();
});

test("uzak içerik gelince sayfaya uygulanır", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(async () => ({ ok: true, json: async () => remoteContent() }));
  renderTitle();
  expect(await screen.findByText("Uzaktan gelen başlık")).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith("/api/content", expect.anything());
});

test("ağ hatasında gömülü içerik kalır", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(() => Promise.reject(new Error("ağ yok")));
  renderTitle();
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
  expect(screen.getByRole("heading")).toHaveTextContent(site.hero.title.tr);
});

test("desteklenmeyen sürüm reddedilir", async () => {
  vi.stubEnv("VITE_CONTENT_URL", "/api/content");
  mockFetch(async () => ({ ok: true, json: async () => remoteContent({ version: 2 }) }));
  renderTitle();
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
  expect(screen.getByRole("heading")).toHaveTextContent(site.hero.title.tr);
});
