// İçerik kaynağı.
// İçerik site.json olarak pakete gömülüdür. VITE_CONTENT_URL tanımlıysa (üretimde
// /api/content — Natro'daki PHP API) yayınlanmış içerik oradan çekilir; sunucuda henüz
// içerik yoksa (404), istek hata verirse ya da beklenmeyen bir sürüm dönerse gömülü
// içerik kullanılmaya devam eder.
export const SUPPORTED_VERSION = 1;

export const remoteContentUrl = () => import.meta.env.VITE_CONTENT_URL || "";

export async function loadRemoteContent() {
  const url = remoteContentUrl();
  if (!url) return null;
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-cache",
    });
    if (response.status === 404) return null; // henüz yayınlanmamış: normal durum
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
