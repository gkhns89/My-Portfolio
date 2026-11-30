import "@testing-library/jest-dom/vitest";

// jsdom'da olmayan tarayıcı API'leri
window.matchMedia ??= (query) => ({
  matches: false,
  media: query,
  addEventListener: () => {},
  removeEventListener: () => {},
});
