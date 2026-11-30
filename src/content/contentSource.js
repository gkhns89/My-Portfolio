// İçerik kaynağı.
// Bugün içerik site.json olarak pakete gömülü. Yönetim paneli backend'i hazır olunca
// .env'de VITE_CONTENT_URL tanımlanır ve içerik oradan çekilir; uzak kaynak hata
// verirse ya da beklenmeyen bir sürüm dönerse gömülü içerik kullanılmaya devam eder.
const SUPPORTED_VERSION = 1;

export async function loadRemoteContent() {
  const url = import.meta.env.VITE_CONTENT_URL;
  if (!url) return null;
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data?.version !== SUPPORTED_VERSION) {
      throw new Error(`Desteklenmeyen içerik sürümü: ${data?.version}`);
    }
    return data;
  } catch (error) {
    console.warn("Uzak içerik yüklenemedi, gömülü içerik kullanılıyor:", error);
    return null;
  }
}
