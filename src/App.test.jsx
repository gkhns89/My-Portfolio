import { fireEvent, render, screen } from "@testing-library/react";
import { within } from "@testing-library/react";
import App from "./App";
import site from "./content/site.json";
import LanguagePreferenceProvider from "./Contexts/LnContext";
import { ContentProvider } from "./content/ContentContext";

const renderApp = () =>
  render(
    <LanguagePreferenceProvider>
      <ContentProvider>
        <App />
      </ContentProvider>
    </LanguagePreferenceProvider>
  );

// lottie-web jsdom'da canvas/SVG ölçümü yapamadığı için animasyonu taklit et
vi.mock("lottie-react", () => ({ default: () => <div data-testid="lottie" /> }));

beforeEach(() => {
  localStorage.setItem("language", JSON.stringify("tr"));
});

test("ana sayfa tüm bölümleriyle render edilir", async () => {
  renderApp();
  expect(screen.getByRole("heading", { level: 1, name: /Yaratıcı Düşünce/ })).toBeInTheDocument();
  expect(await screen.findByTestId("lottie")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Yetenekler" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Projeler" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "G.Codes" })).toBeInTheDocument();
  expect(screen.queryByText(/Teklif/)).not.toBeInTheDocument();
  // Profil satırları içerikten üretilir
  expect(screen.getByText("Çalışma alanları")).toBeInTheDocument();
  expect(screen.getByText("Full-Stack · SaaS · Entegrasyon")).toBeInTheDocument();
  expect(screen.queryByText(/Doğum Tarihi/)).not.toBeInTheDocument();
  // Linkler ve görseller içerikteki ayarlardan gelir
  expect(screen.getByRole("link", { name: site.site.email })).toHaveAttribute(
    "href",
    `mailto:${site.site.email}`
  );
  expect(screen.getByRole("img", { name: "Cozido Burger" })).toHaveAttribute(
    "src",
    "/images/projects/cozido-burger.webp"
  );
});

test("dil düğmesi İngilizceye geçirir", async () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  expect(await screen.findByRole("heading", { name: "Skills" })).toBeInTheDocument();
});

test("tema düğmesi koyu/açık modu değiştirir", () => {
  localStorage.setItem("theme", JSON.stringify("light"));
  renderApp();
  expect(document.documentElement).not.toHaveClass("dark");
  // Eski kaydırmalı düğme; etiket (ekran okuyucu) yapılacak işi söyler
  fireEvent.click(screen.getByRole("button", { name: site.ui.tr.theme.switchToDark }));
  expect(document.documentElement).toHaveClass("dark");
  expect(localStorage.getItem("theme")).toBe(JSON.stringify("dark"));
});

test("proje kartlarında yalnızca tanımlı linkler gösterilir", () => {
  renderApp();
  const card = (title) => within(screen.getByRole("heading", { level: 3, name: title }).closest("article"));

  // GitHub'ı private, sitesi olan proje
  const gumruk = card("Gümrük.io");
  expect(gumruk.queryByRole("link", { name: "GitHub" })).not.toBeInTheDocument();
  expect(gumruk.getByRole("link", { name: site.ui.tr.projectLinks.site })).toHaveAttribute("href", "https://gumruk.io");

  // Hiç linki olmayan proje
  const erp = card("Perakende ERP Entegrasyonları");
  expect(erp.queryAllByRole("link")).toHaveLength(0);

  // İki linki de olan proje, yeni sekmede güvenli açılır
  const rotator = card("Video Rotator for Instagram");
  for (const link of rotator.getAllByRole("link")) {
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  expect(rotator.getAllByRole("link")).toHaveLength(2);
});

test("kayıtlı dil tercihi sayfa diline (html lang) yansır", () => {
  document.documentElement.lang = "tr";
  localStorage.setItem("language", JSON.stringify("en"));
  renderApp();
  expect(document.documentElement.lang).toBe("en");
});
