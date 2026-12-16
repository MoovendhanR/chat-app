import type {
  ApiErrorBody,
  Attachment,
  CallHistoryPage,
  Conversation,
  LoginBody,
  Message,
  MessagesPage,
  PublicUser,
  SendMessageBody,
  SignupBody,
  UpdateMeBody,
} from '@/types';

export const API_BASE = '/api';

/** Error thrown for any non-2xx response (or network failure, status 0). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field-level messages extracted from `details`, when the server provides them. */
  get fieldErrors(): Record<string, string> {
    return extractFieldErrors(this.details);
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

const FALLBACK_MESSAGES: Record<number, string> = {
  0: 'Network error — check your connection.',
  400: 'The request was invalid.',
  401: 'Please sign in to continue.',
  403: "You don't have access to that.",
  404: 'Not found.',
  409: 'That conflicts with existing data.',
  413: 'That file is too large (max 10 MB).',
  429: 'Too many requests — please slow down.',
  503: 'This feature is currently unavailable.',
};

function isApiErrorBody(v: unknown): v is ApiErrorBody {
  if (typeof v !== 'object' || v === null || !('error' in v)) return false;
  const err = (v as { error: unknown }).error;
  return typeof err === 'object' && err !== null && typeof (err as { message?: unknown }).message === 'string';
}

/** Build an ApiError from an HTTP status and a (possibly malformed) parsed body. */
export function toApiError(status: number, body: unknown): ApiError {
  if (isApiErrorBody(body)) {
    const { code, message, details } = body.error;
    return new ApiError(status, typeof code === 'string' ? code : `HTTP_${status}`, message, details);
  }
  const message = FALLBACK_MESSAGES[status] ?? `Request failed (${status}).`;
  return new ApiError(status, status === 0 ? 'NETWORK_ERROR' : `HTTP_${status}`, message);
}

/**
 * Normalises common validation-detail formats into `{ field: message }`:
 * zod `flatten()` (`{ fieldErrors: { a: ['msg'] } }`), zod issues (`[{ path: ['a'], message }]`)
 * and plain `{ a: 'msg' }` maps.
 */
export function extractFieldErrors(details: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!details || typeof details !== 'object') return out;

  if (Array.isArray(details)) {
    for (const issue of details) {
      if (issue && typeof issue === 'object') {
        const { path, message } = issue as { path?: unknown; message?: unknown };
        const key = Array.isArray(path) ? path.join('.') : typeof path === 'string' ? path : '';
        if (key && typeof message === 'string' && !out[key]) out[key] = message;
      }
    }
    return out;
  }

  const source =
    'fieldErrors' in details && typeof (details as { fieldErrors: unknown }).fieldErrors === 'object'
      ? ((details as { fieldErrors: Record<string, unknown> }).fieldErrors ?? {})
      : (details as Record<string, unknown>);

  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'string') out[key] = value;
    else if (Array.isArray(value) && typeof value[0] === 'string') out[key] = value[0];
  }
  return out;
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined;
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown };

/** Typed fetch wrapper: JSON in/out, cookie credentials, throws ApiError on failure. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const init: RequestInit = { credentials: 'include', ...rest, headers: { Accept: 'application/json', ...headers } };
  if (body !== undefined) {
    if (body instanceof FormData) {
      init.body = body;
    } else {
      init.body = JSON.stringify(body);
      (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw toApiError(0, undefined);
  }

  const parsed = await parseBody(res);
  if (!res.ok) throw toApiError(res.status, parsed);
  return parsed as T;
}

/** Upload a file with progress reporting (fetch has no upload progress, so XHR is used). */
export function uploadFile(
  file: File,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/uploads`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      let parsed: unknown;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        parsed = undefined;
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(parsed as Attachment);
      else reject(toApiError(xhr.status, parsed));
    };
    xhr.onerror = () => reject(toApiError(0, undefined));
    xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

// ---- Endpoints ----
export const api = {
  me: () => request<PublicUser>('/auth/me'),
  login: (body: LoginBody) => request<PublicUser>('/auth/login', { method: 'POST', body }),
  signup: (body: SignupBody) => request<PublicUser>('/auth/signup', { method: 'POST', body }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),

  updateMe: (body: UpdateMeBody) => request<PublicUser>('/users/me', { method: 'PATCH', body }),
  searchUsers: (search: string, signal?: AbortSignal) =>
    request<PublicUser[]>(`/users?search=${encodeURIComponent(search)}`, { signal }),

  conversations: () => request<Conversation[]>('/conversations'),
  callHistory: (search: string, before?: string | null, limit = 30) => {
    const qs = new URLSearchParams({ search, limit: String(limit) });
    if (before) qs.set('before', before);
    return request<CallHistoryPage>(`/conversations/calls?${qs.toString()}`);
  },
  openDirect: (userId: string) => request<Conversation>('/conversations/direct', { method: 'POST', body: { userId } }),
  createGroup: (name: string, memberIds: string[]) =>
    request<Conversation>('/conversations/group', { method: 'POST', body: { name, memberIds } }),
  renameGroup: (id: string, name: string) => request<Conversation>(`/conversations/${id}`, { method: 'PATCH', body: { name } }),
  addMembers: (id: string, userIds: string[]) =>
    request<Conversation>(`/conversations/${id}/members`, { method: 'POST', body: { userIds } }),
  removeMember: (id: string, userId: string) =>
    request<Conversation | undefined>(`/conversations/${id}/members/${userId}`, { method: 'DELETE' }),

  messages: (id: string, before?: string | null, limit = 30) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (before) qs.set('before', before);
    return request<MessagesPage>(`/conversations/${id}/messages?${qs.toString()}`);
  },
  sendMessage: (id: string, body: SendMessageBody) =>
    request<Message>(`/conversations/${id}/messages`, { method: 'POST', body }),
  markRead: (id: string) => request<void>(`/conversations/${id}/read`, { method: 'POST' }),

  aiStatus: () => request<{ enabled: boolean }>('/ai/status'),
  smartReplies: (conversationId: string) =>
    request<{ suggestions: string[] }>('/ai/smart-replies', { method: 'POST', body: { conversationId } }),
  summary: (conversationId: string) =>
    request<{ summary: string }>('/ai/summary', { method: 'POST', body: { conversationId } }),
};

/** Human-readable message for any thrown value. */
export function errorMessage(e: unknown, fallback = 'Something went wrong.'): string {
  if (isApiError(e)) return e.message;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}
