const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
const localFrontend = typeof window !== 'undefined'
  && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const configuredHost = configuredUrl ? (() => {
  try { return new URL(configuredUrl).hostname.toLowerCase(); }
  catch { return ''; }
})() : '';
const configuredIsLocal = ['localhost', '127.0.0.1', '[::1]'].includes(configuredHost);
const productionUrl = configuredUrl && configuredHost && !configuredIsLocal
  ? configuredUrl
  : 'https://content-calendar-backend.vercel.app';

function apiBase(url: string) {
  const base = url.replace(/\/+$/, '');
  return base.endsWith('/api') ? base : base + '/api';
}

export const PRODUCTION_API_BASE = apiBase(productionUrl);
export const API_BASE = localFrontend
  ? apiBase(configuredUrl && configuredHost ? configuredUrl : 'http://localhost:4000')
  : PRODUCTION_API_BASE;

export function token() {
  if (typeof window === 'undefined') return '';
  return sessionStorage.getItem('cf_access') || '';
}

function clearSession() {
  invalidateReadSnapshots();
  sessionStorage.removeItem('cf_access');
  sessionStorage.removeItem('cf_refresh');
  sessionStorage.removeItem('cf_user');
}

type ApiError = Error & { status?: number };
let refreshing: Promise<boolean> | null = null;
const readSnapshots = new Map<string, unknown>();
const MAX_READ_SNAPSHOTS = 24;
let snapshotVersion = 0;

function invalidateReadSnapshots() {
  readSnapshots.clear();
  snapshotVersion++;
}

export function readSnapshot<T>(path: string): T | undefined {
  const access = token();
  return access ? readSnapshots.get(access + ':' + path) as T | undefined : undefined;
}

export async function refreshSnapshot<T>(path: string, signal?: AbortSignal): Promise<T> {
  const access = token();
  const version = snapshotVersion;
  const data = await api<T>(path, { signal });
  if (access && access === token() && version === snapshotVersion && !signal?.aborted) {
    const key = access + ':' + path;
    readSnapshots.delete(key);
    readSnapshots.set(key, data);
    const oldest = readSnapshots.keys().next().value;
    if (readSnapshots.size > MAX_READ_SNAPSHOTS && oldest !== undefined) readSnapshots.delete(oldest);
  }
  return data;
}

async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = sessionStorage.getItem('cf_refresh');
      if (!refreshToken) return false;
      try {
        const response = await fetch(API_BASE + '/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
          cache: 'no-store',
        });
        if (!response.ok) return false;
        const data = await response.json();
        sessionStorage.setItem('cf_access', data.accessToken);
        sessionStorage.setItem('cf_refresh', data.refreshToken);
        if (data.user) sessionStorage.setItem('cf_user', JSON.stringify(data.user));
        return true;
      } catch {
        return false;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

async function apiResponse(path: string, options: RequestInit): Promise<Response> {
  const apiPath = path.startsWith('/') ? path : '/' + path;
  const pathname = apiPath.split('?')[0];
  const useReadRewrite = typeof window !== 'undefined'
    && process.env.NEXT_PUBLIC_API_READ_REWRITES === '1'
    && (options.method ?? 'GET').toUpperCase() === 'GET'
    && ['/dashboard/stats', '/marketing-performance', '/marketing-performance/summary'].includes(pathname);
  const useBotIdRewrite = typeof window !== 'undefined'
    && process.env.NEXT_PUBLIC_BOTID_ENABLED === '1'
    && options.method?.toUpperCase() === 'POST'
    && ['/auth/login', '/auth/register'].includes(pathname);
  const endpoint = (useBotIdRewrite ? '/api' : useReadRewrite ? '/backend-read' : API_BASE) + apiPath;
  const send = () => {
    const headers = new Headers(options.headers);
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (options.body && !isFormData && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const access = token();
    if (access) headers.set('Authorization', 'Bearer ' + access);
    return fetch(endpoint, { ...options, headers, cache: 'no-store' });
  };

  let response: Response;
  try {
    response = await send();
  } catch {
    throw new Error('Could not reach the API. Check the backend URL, deployment status, and CORS settings.');
  }

  if (response.status === 401 && typeof window !== 'undefined' && await refreshSession()) {
    try {
      response = await send();
    } catch {
      throw new Error('Could not reach the API after refreshing the session. Check the backend URL and CORS settings.');
    }
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = new Error(
      Array.isArray(payload.message) ? payload.message.join(', ') : payload.message || 'Request failed (' + response.status + ')',
    ) as ApiError;
    error.status = response.status;
    if (response.status === 401 && typeof window !== 'undefined') {
      clearSession();
      if (!location.pathname.startsWith('/login') && !location.pathname.startsWith('/register') && !location.pathname.startsWith('/share/')) {
        location.assign('/login');
      }
    }
    throw error;
  }

  return response;
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await apiResponse(path, options);
  const method = (options.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') invalidateReadSnapshots();
  return response.status === 204 ? null as T : response.json();
}

export async function apiBlob(path: string): Promise<Blob> {
  const response = await apiResponse(path, {});
  return response.blob();
}

export const fmtDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
