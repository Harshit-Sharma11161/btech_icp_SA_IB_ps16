
const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

let token = sessionStorage.getItem('accessToken') || '';

export const setAccessToken = (value) => {
  token = value || '';

  if (token) {
    sessionStorage.setItem('accessToken', token);
  } else {
    sessionStorage.removeItem('accessToken');
  }
};

const endpoints = (() => {
  try {
    return JSON.parse(import.meta.env.VITE_API_ENDPOINTS || '{}');
  } catch {
    return {};
  }
})();

export const hasEndpoint = (key) => Boolean(base && endpoints[key]);

export async function api(
  key,
  { method = 'GET', body, params, timeoutMs = 15000 } = {}
) {
  if (!base || !endpoints[key]) {
    throw new Error(
      `Backend contract is not configured for "${key}". Set VITE_API_URL and VITE_API_ENDPOINTS.`
    );
  }

  const pathParams = new Set();

  const endpoint = endpoints[key].replace(/\{(\w+)\}/g, (_, name) => {
    pathParams.add(name);

    if (params?.[name] == null) {
      throw new Error(`Missing "${name}" for the configured ${key} route.`);
    }

    return encodeURIComponent(params[name]);
  });

  const url = new URL(
    `${base}/${endpoint.replace(/^\//, '')}`,
    window.location.origin
  );

  Object.entries(params || {}).forEach(([paramKey, value]) => {
    if (value != null && !pathParams.has(paramKey)) {
      url.searchParams.set(paramKey, value);
    }
  });

  const controller = new AbortController();

  const safeTimeout =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? timeoutMs
      : 15000;

  const timeoutId = setTimeout(
    () => controller.abort(),
    safeTimeout
  );

  try {
    const response = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal: controller.signal,
    });

    if (response.status === 401) {
      setAccessToken('');
      window.dispatchEvent(new CustomEvent('session:expired'));
      throw new Error('Your session expired. Sign in again to continue.');
    }

    const payload =
      response.status === 204
        ? null
        : await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        payload?.message ||
        payload?.error ||
        `Request failed (${response.status}).`
      );
    }

    return payload?.data ?? payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(`Request timed out after ${safeTimeout}ms.`);
    }

    if (error instanceof TypeError) {
      throw new Error(
        'Unable to connect to the server. Check your internet connection or backend URL.'
      );
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

