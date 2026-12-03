const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
let token = sessionStorage.getItem('accessToken') || '';
export const setAccessToken = value => { token = value || ''; if (token) sessionStorage.setItem('accessToken', token); else sessionStorage.removeItem('accessToken'); };
const endpoints = (() => { try { return JSON.parse(import.meta.env.VITE_API_ENDPOINTS || '{}'); } catch { return {}; } })();
export const hasEndpoint = key => Boolean(base && endpoints[key]);

export async function api(key, { method = 'GET', body, params } = {}) {
  if (!base || !endpoints[key]) throw new Error(`Backend contract is not configured for “${key}”. Set VITE_API_URL and VITE_API_ENDPOINTS after the team confirms the route.`);
  const pathParams = new Set();
  const endpoint = endpoints[key].replace(/\{(\w+)\}/g, (_, name) => { pathParams.add(name); if (params?.[name] == null) throw new Error(`Missing “${name}” for the configured ${key} route.`); return encodeURIComponent(params[name]); });
  const url = new URL(`${base}/${endpoint.replace(/^\//, '')}`, window.location.origin);
  Object.entries(params || {}).forEach(([k, v]) => { if (v != null && !pathParams.has(k)) url.searchParams.set(k, v); });
  const response = await fetch(url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined, credentials: 'include' });
  if (response.status === 401) { setAccessToken(''); window.dispatchEvent(new CustomEvent('session:expired')); throw new Error('Your session expired. Sign in again to continue.'); }
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || payload?.error || `Request failed (${response.status}).`);
  return payload?.data ?? payload;
}
