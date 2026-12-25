export interface SessionUserCompat {
  uid: string;
  username: string;
  email: string | null;
  isAdmin: boolean;
  emailVerified: boolean;
  createdAt: string;
  session: {
    rememberMe: boolean;
    expiresAt: string;
  };
  getIdToken: () => Promise<string>;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// Keep session token strictly in JS/React memory (never persisted in localStorage/sessionStorage)
let currentToken: string | null = null;
let currentUser: SessionUserCompat | null = null;
let lastDatabaseConfigured: boolean | null = null;

type SessionListener = (user: SessionUserCompat | null) => void;
const sessionListeners = new Set<SessionListener>();

type ChannelName = 'wallet' | 'announcements' | 'admin';
const channelListeners = new Map<ChannelName, Set<() => void>>();

export function getSessionToken(): string | null {
  return currentToken;
}

export function getCurrentSessionUser(): SessionUserCompat | null {
  return currentUser;
}

export function isDatabaseKnownUnconfigured(): boolean {
  return lastDatabaseConfigured === false;
}

export function setAuthSession(
  token: string | null,
  rawUser: {
    id: string;
    username: string;
    email: string | null;
    isAdmin?: boolean;
    createdAt: string;
    session?: { rememberMe: boolean; expiresAt: string };
  } | null
): SessionUserCompat | null {
  currentToken = token;
  if (token && rawUser) {
    currentUser = {
      uid: rawUser.id,
      username: rawUser.username,
      email: rawUser.email,
      isAdmin: Boolean(rawUser.isAdmin),
      emailVerified: true,
      createdAt: rawUser.createdAt,
      session: rawUser.session ?? { rememberMe: false, expiresAt: '' },
      getIdToken: async () => currentToken ?? '',
    };
  } else {
    currentUser = null;
  }
  for (const listener of sessionListeners) {
    listener(currentUser);
  }
  return currentUser;
}

export function subscribeToSession(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  listener(currentUser);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function notifyChannel(channel: ChannelName): void {
  const listeners = channelListeners.get(channel);
  if (!listeners) return;
  for (const fn of listeners) {
    fn();
  }
}

export function subscribeChannel(channel: ChannelName, fn: () => void): () => void {
  let set = channelListeners.get(channel);
  if (!set) {
    set = new Set();
    channelListeners.set(channel, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

export async function checkBackendHealth(): Promise<{
  ok: boolean;
  databaseConfigured: boolean;
}> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) {
      return { ok: false, databaseConfigured: true };
    }
    const data = (await res.json()) as { ok?: boolean; databaseConfigured?: boolean };
    if (typeof data.databaseConfigured === 'boolean') {
      lastDatabaseConfigured = data.databaseConfigured;
    }
    return {
      ok: Boolean(data.ok),
      databaseConfigured: data.databaseConfigured !== false,
    };
  } catch {
    return { ok: false, databaseConfigured: true };
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (currentToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${currentToken}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Network error. Please check your connection and try again.', 0);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
    const code = typeof obj.code === 'string' ? obj.code : undefined;
    if (code === 'DB_NOT_CONFIGURED') {
      lastDatabaseConfigured = false;
    }
    const message =
      typeof obj.error === 'string' && obj.error.trim()
        ? obj.error
        : `Request failed (${res.status}).`;
    throw new ApiError(message, res.status, code);
  }

  lastDatabaseConfigured = true;
  return data as T;
}
