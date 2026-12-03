const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export function getStoredToken() {
  return localStorage.getItem('ps_token') || '';
}

export async function apiFetch(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (options.raw) {
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    return res;
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const errMsg = json?.error?.message || `Request failed (${res.status})`;
    const err = new Error(errMsg);
    err.code = json?.error?.code || 'REQUEST_ERROR';
    err.details = json?.error?.details;
    err.status = res.status;
    throw err;
  }

  return json.data;
}
