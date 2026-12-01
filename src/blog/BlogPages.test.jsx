import { render, screen, within } from "@testing-library/react";
import App from "../App";
import LanguagePreferenceProvider from "../Contexts/LnContext";
import { ContentProvider } from "../content/ContentContext";

vi.mock("lottie-react", () => ({ default: () => <div data-testid="lottie" /> }));

const listItem = {
  slug: "gumruk-io-mimarisi",
  date: "2026-11-20",
  title: { tr: "Gümrük.io'yu nasıl kurduk?" },
  summary: { tr: "Çok firmalı bir SaaS'ın mimarisi." },
  cover: "/images/projects/gumruk-io.webp",
  coverAlt: { tr: "Panel ekranı" },
  tags: ["SaaS"],
  languages: ["tr"],
  readingMinutes: 4,
};

const fullPost = {
  ...listItem,
  updatedAt: "2026-11-20T10:00:00+00:00",
  body: {
    tr: "# Giriş\n\nMetin **kalın**.\n\n<img src=x onerror=alert(1)>\n\n[zararlı](javascript:alert(1)) ve [dış bağlantı](https://example.com)",
  },
};

const serve = (routes) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      const [status, body] = routes[url] ?? [404, { error: "not_found" }];
      return { ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } };
    })
  );

const renderAt = (path, language = "tr") => {
  localStorage.setItem("language", JSON.stringify(language));
  sessionStorage.setItem("welcomeToastShown", "true");
  window.history.pushState({}, "", path);
  return render(
    <LanguagePreferenceProvider>
      <ContentProvider>
        <App />
      </ContentProvider>
    </LanguagePreferenceProvider>
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

test("blog listesi yayındaki yazıları kart olarak gösterir; menüde Blog etkin", async () => {
  serve({ "/api/blog": [200, { items: [listItem] }] });
  renderAt("/blog");

  expect(await screen.findByRole("heading", { level: 1, name: "Blog" })).toBeInTheDocument();
  const card = (await screen.findByRole("heading", { level: 2, name: "Gümrük.io'yu nasıl kurduk?" })).closest("article");
  expect(within(card).getByRole("link", { name: "Gümrük.io'yu nasıl kurduk?" })).toHaveAttribute("href", "/blog/gumruk-io-mimarisi");
  expect(within(card).getByText("4 dk okuma")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Blog", current: "page" })).toBeInTheDocument();
  expect(document.title).toBe("Blog | G.Codes");
});

test("yazı sayfası Markdown'ı güvenli gösterir: ham HTML ve javascript: bağlantısı çalışmaz", async () => {
  serve({ "/api/blog/gumruk-io-mimarisi": [200, { post: fullPost }] });
  const { container } = renderAt("/blog/gumruk-io-mimarisi");

  expect(await screen.findByRole("heading", { level: 1, name: "Gümrük.io'yu nasıl kurduk?" })).toBeInTheDocument();
  // Metindeki "# Giriş" sayfanın h1'i ile yarışmasın diye h2 olur
  expect(screen.getByRole("heading", { level: 2, name: "Giriş" })).toBeInTheDocument();
  expect(screen.getByText("kalın").tagName).toBe("STRONG");
  expect(container.querySelector('img[src="x"]')).toBeNull();
  expect(screen.getByText("zararlı").closest("a")?.getAttribute("href") ?? "").not.toMatch(/^javascript:/i);
  const external = screen.getByRole("link", { name: "dış bağlantı" });
  expect(external).toHaveAttribute("target", "_blank");
  expect(external).toHaveAttribute("rel", "noopener noreferrer");
  expect(document.title).toBe("Gümrük.io'yu nasıl kurduk? | G.Codes Blog");
});

test("İngilizce seçiliyken çevirisi olmayan yazı Türkçe ve notla gösterilir", async () => {
  serve({ "/api/blog/gumruk-io-mimarisi": [200, { post: fullPost }] });
  renderAt("/blog/gumruk-io-mimarisi", "en");
  expect(await screen.findByText("This post is currently available in Turkish only.")).toBeInTheDocument();
  expect(screen.getByRole("article")).toHaveAttribute("lang", "tr");
});

test("bulunmayan yazı", async () => {
  serve({});
  renderAt("/blog/yok");
  expect(await screen.findByRole("heading", { level: 1, name: "Yazı bulunamadı" })).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: /Tüm yazılar/ })[0]).toHaveAttribute("href", "/blog");
});
