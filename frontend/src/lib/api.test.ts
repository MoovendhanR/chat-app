import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, errorMessage, extractFieldErrors, request, toApiError } from './api';

const jsonResponse = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

afterEach(() => vi.unstubAllGlobals());

describe('toApiError', () => {
  it('reads code, message and details from the contract error shape', () => {
    const err = toApiError(409, { error: { code: 'USERNAME_TAKEN', message: 'Username is taken', details: { username: 'taken' } } });
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(409);
    expect(err.code).toBe('USERNAME_TAKEN');
    expect(err.message).toBe('Username is taken');
    expect(err.fieldErrors).toEqual({ username: 'taken' });
  });

  it('falls back to a friendly message for malformed bodies', () => {
    const err = toApiError(503, '<html>Bad gateway</html>');
    expect(err.code).toBe('HTTP_503');
    expect(err.message).toMatch(/unavailable/i);
  });

  it('marks network failures with status 0', () => {
    const err = toApiError(0, undefined);
    expect(err.status).toBe(0);
    expect(err.code).toBe('NETWORK_ERROR');
  });
});

describe('extractFieldErrors', () => {
  it('supports zod flatten() output', () => {
    expect(extractFieldErrors({ fieldErrors: { password: ['Too short', 'Weak'] }, formErrors: [] })).toEqual({
      password: 'Too short',
    });
  });

  it('supports zod issue arrays', () => {
    expect(
      extractFieldErrors([
        { path: ['username'], message: 'Invalid' },
        { path: ['username'], message: 'Second' },
        { path: ['a', 'b'], message: 'Nested' },
      ]),
    ).toEqual({ username: 'Invalid', 'a.b': 'Nested' });
  });

  it('ignores unknown shapes', () => {
    expect(extractFieldErrors(undefined)).toEqual({});
    expect(extractFieldErrors('oops')).toEqual({});
  });
});

describe('request', () => {
  it('sends JSON with credentials and returns the parsed body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { _id: '1' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.login({ username: 'ana', password: 'secret123' })).resolves.toEqual({ _id: '1' });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/auth/login');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(init.body).toBe(JSON.stringify({ username: 'ana', password: 'secret123' }));
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('returns undefined for 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(request('/conversations/c1/read', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('throws a typed ApiError for error responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(403, { error: { code: 'FORBIDDEN', message: 'Not a member' } })),
    );
    const err = await request('/conversations/x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(403);
    expect(errorMessage(err)).toBe('Not a member');
  });

  it('turns fetch rejections into network ApiErrors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = (await request('/auth/me').catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/network/i);
  });

  it('builds the messages cursor query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { messages: [], nextCursor: null }));
    vi.stubGlobal('fetch', fetchMock);
    await api.messages('c1', '2024-05-01T10:00:00.000Z', 30);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/conversations/c1/messages?limit=30&before=2024-05-01T10%3A00%3A00.000Z');
  });
});
