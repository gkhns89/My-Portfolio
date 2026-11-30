// Müşteri tarafı teklif istemcisi (/teklif/:token). Panel kodunu (ajv vb.) içe aktarmaz.
const accessKey = (token) => `quote-access:${token}`;

export const storedAccess = (token) => {
  try {
    return sessionStorage.getItem(accessKey(token));
  } catch {
    return null;
  }
};

export const storeAccess = (token, access) => {
  try {
    if (access) sessionStorage.setItem(accessKey(token), access);
    else sessionStorage.removeItem(accessKey(token));
  } catch {
    // Gizli sekme vb.: yenileyince kod tekrar sorulur
  }
};

export class QuoteError extends Error {
  constructor(status, body) {
    super(body?.message || "Bağlantı hatası. Lütfen tekrar deneyin.");
    this.status = status;
    this.code = body?.error;
  }
}

async function call(path, { method = "GET", body, access } = {}) {
  const headers = { Accept: "application/json" };
  if (access) headers["X-Quote-Access"] = access;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`/api/q/${path}`, {
      method,
      headers,
      cache: "no-store",
      credentials: "omit",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new QuoteError(0, null);
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) throw new QuoteError(response.status, data);
  return data;
}

export const quoteApi = {
  unlock: (token, code) => call(`${token}/unlock`, { method: "POST", body: { code } }),
  view: (token, access) => call(token, { access }),
  accept: (token, access, body) => call(`${token}/accept`, { method: "POST", body, access }),
};
