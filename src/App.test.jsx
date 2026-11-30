import { fireEvent, render, screen } from "@testing-library/react";
import App from "./App";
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
  expect(screen.getByRole("button", { name: "G.codes" })).toBeInTheDocument();
  expect(screen.queryByText(/Teklif/)).not.toBeInTheDocument();
  // Profil satırları içerikten üretilir
  expect(screen.getByText("Doğum Tarihi")).toBeInTheDocument();
  expect(screen.getByText("")).toBeInTheDocument();
  // Linkler ve görseller içerikteki ayarlardan gelir
  expect(screen.getByRole("link", { name: "gokhansisman@outlook.com" })).toHaveAttribute(
    "href",
    "mailto:gokhansisman@outlook.com"
  );
  expect(screen.getByRole("img", { name: "Cozido Burger" })).toHaveAttribute(
    "src",
    "/images/projects/cozido-burger.webp"
  );
});

test("dil düğmesi İngilizceye geçirir", async () => {
  renderApp();
  fireEvent.click(screen.getByRole("button", { name: "ENGLISH" }));
  expect(await screen.findByRole("heading", { name: "Skills" })).toBeInTheDocument();
});

test("tema düğmesi koyu/açık modu değiştirir", () => {
  localStorage.setItem("theme", JSON.stringify("light"));
  const { container } = renderApp();
  expect(document.documentElement).not.toHaveClass("dark");
  fireEvent.click(container.querySelector(".radio-btn"));
  expect(document.documentElement).toHaveClass("dark");
  expect(localStorage.getItem("theme")).toBe(JSON.stringify("dark"));
});
