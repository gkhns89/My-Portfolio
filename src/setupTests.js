import "@testing-library/jest-dom/vitest";

// jsdom'da olmayan tarayıcı API'leri (node ortamındaki testlerde window yok)
if (typeof window !== "undefined") {
  window.matchMedia ??= (query) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
}
