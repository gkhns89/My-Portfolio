// Yönetim paneli için PHP API istemcisi (public/api).
const BASE = "/api";

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Sunucu hatası (HTTP ${status})`);
    this.status = status;
    this.code = body?.error;
    this.details = body;
  }
}

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

async function request(path, { method = "GET", body, csrfToken, headers = {} } = {}) {
  const init = {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json", ...headers },
  };
  if (csrfToken) init.headers["X-CSRF-Token"] = csrfToken;
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const response = await fetch(BASE + path, init);
  const text = await response.text();
  const data = text ? parse(text) : null;
  if (!response.ok) throw new ApiError(response.status, data);
  return { data, etag: response.headers.get("ETag") };
}

export const api = {
  session: async () => (await request("/session")).data,
  login: async (password) => (await request("/login", { method: "POST", body: { password } })).data,
  logout: (csrfToken) => request("/logout", { method: "POST", body: {}, csrfToken }),

  // Sunucuda henüz yayınlanmış içerik yoksa { data: null } döner
  getContent: async () => {
    try {
      return await request("/content");
    } catch (error) {
      if (error.status === 404) return { data: null, etag: null };
      throw error;
    }
  },
  saveContent: (content, { csrfToken, etag }) =>
    request("/content", {
      method: "POST",
      body: content,
      csrfToken,
      headers: etag ? { "If-Match": etag } : {},
    }),
  history: async () => (await request("/content/history")).data.items,
  restore: (id, csrfToken) => request("/content/restore", { method: "POST", body: { id }, csrfToken }),

  uploadMedia: async (file, csrfToken) => {
    const form = new FormData();
    form.append("file", file);
    return (await request("/media", { method: "POST", body: form, csrfToken })).data;
  },

  // Teklifler (public/api/lib/quotes.php)
  quotes: async () => (await request("/quotes")).data.items,
  createQuote: async (csrfToken) => (await request("/quotes", { method: "POST", body: {}, csrfToken })).data,
  getQuote: async (id) => (await request(`/quotes/${id}`)).data.quote,
  saveQuote: async (id, data, csrfToken) =>
    (await request(`/quotes/${id}`, { method: "POST", body: data, csrfToken })).data.quote,
  newQuoteCode: async (id, csrfToken) =>
    (await request(`/quotes/${id}/code`, { method: "POST", body: {}, csrfToken })).data.code,
  // { to, code? | newCode? } → { quote, code } (code yalnız newCode ile döner)
  sendQuote: async (id, body, csrfToken) =>
    (await request(`/quotes/${id}/send`, { method: "POST", body, csrfToken })).data,
  deleteQuote: (id, csrfToken) => request(`/quotes/${id}/delete`, { method: "POST", body: {}, csrfToken }),
  quoteSettings: async () => (await request("/quotes/settings")).data.settings,
  saveQuoteSettings: async (settings, csrfToken) =>
    (await request("/quotes/settings", { method: "POST", body: settings, csrfToken })).data.settings,
  testQuoteMail: (csrfToken) => request("/quotes/test-mail", { method: "POST", body: {}, csrfToken }),

  // Blog yazıları (public/api/lib/blog.php)
  posts: async () => (await request("/posts")).data.items,
  // data verilirse (hazır taslak) o içerikle taslak oluşturur
  createPost: async (csrfToken, data) =>
    (await request("/posts", { method: "POST", body: data ? { data } : {}, csrfToken })).data.post,
  getPost: async (id) => (await request(`/posts/${id}`)).data.post,
  savePost: async (id, data, csrfToken) => (await request(`/posts/${id}`, { method: "POST", body: data, csrfToken })).data.post,
  deletePost: (id, csrfToken) => request(`/posts/${id}/delete`, { method: "POST", body: {}, csrfToken }),

  // Site ayarları > E-posta (public/api/lib/settings.php). Şifre hiçbir zaman geri dönmez.
  mailSettings: async () => (await request("/settings/mail")).data.settings,
  saveMailSettings: async (settings, csrfToken) =>
    (await request("/settings/mail", { method: "POST", body: settings, csrfToken })).data,
  testMailSettings: (to, csrfToken) => request("/settings/mail/test", { method: "POST", body: { to }, csrfToken }),
};
