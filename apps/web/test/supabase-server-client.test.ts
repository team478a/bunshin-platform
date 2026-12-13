import { NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type NextCookieOptions = Extract<
  Parameters<NextResponse['cookies']['set']>,
  [string, string, ...unknown[]]
>[2];

const state = vi.hoisted(() => ({
  set: vi.fn(),
  adapter: null as null | {
    getAll: () => unknown[];
    setAll: (values: Array<{ name: string; value: string; options?: object }>) => void;
  },
}));

vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ getAll: () => [], set: state.set }),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn((_url, _key, options) => {
    state.adapter = options.cookies;
    return { auth: {} };
  }),
}));

import { createSupabaseServerClient, createSupabaseAttemptClient } from '../src/auth/supabase';

describe('Supabase server cookie adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.set.mockReset();
    state.adapter = null;
    vi.stubEnv('APP_ENV', 'production');
    vi.stubEnv('APP_URL', 'https://bunshin.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable-key-with-safe-length');
  });

  it('expires every native PKCE slot after ten minutes and protects session cookies', async () => {
    await createSupabaseServerClient();
    state.adapter?.setAll([
      {
        name: 'sb-project-auth-token-flow-12345678-code-verifier',
        value: 'proof',
        options: { maxAge: 86400 },
      },
      {
        name: 'sb-project-auth-token-flows-code-verifier.0',
        value: '',
        options: { maxAge: 86400 },
      },
      { name: 'session', value: 'new', options: { maxAge: 86400 } },
    ]);
    expect(state.set).toHaveBeenCalledWith(
      'sb-project-auth-token-flow-12345678-code-verifier',
      'proof',
      expect.objectContaining({ maxAge: 600, httpOnly: true, sameSite: 'lax', secure: true }),
    );
    expect(state.set).toHaveBeenCalledWith(
      'sb-project-auth-token-flows-code-verifier.0',
      '',
      expect.objectContaining({ maxAge: 0 }),
    );
    expect(state.set).toHaveBeenCalledWith('session', 'new', {
      maxAge: 86400,
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });
  });

  it('does not persist an unverified session until an explicit commit', async () => {
    const buffered = await createSupabaseAttemptClient();
    state.adapter?.setAll([{ name: 'session', value: 'candidate' }]);
    expect(state.set).not.toHaveBeenCalled();
    await buffered.commitCookies();
    expect(state.set).toHaveBeenCalledTimes(1);
    await buffered.commitCookies();
    expect(state.set).toHaveBeenCalledTimes(1);
  });

  it('keeps development HTTP PKCE cookies usable without weakening HTTPS cookies', async () => {
    vi.stubEnv('APP_ENV', 'development');
    vi.stubEnv('APP_URL', 'http://localhost:3000');
    await createSupabaseServerClient();
    state.adapter?.setAll([
      { name: 'sb-project-auth-token-flow-12345678-code-verifier', value: 'proof' },
      { name: 'sb-project-auth-token.0', value: 'session' },
    ]);
    expect(state.set).toHaveBeenCalledWith(
      'sb-project-auth-token.0',
      'session',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', secure: false }),
    );
    expect(state.set).toHaveBeenCalledWith(
      'sb-project-auth-token-flow-12345678-code-verifier',
      'proof',
      expect.objectContaining({ maxAge: 600, httpOnly: true, secure: false }),
    );
  });

  it.each(['メール', 'LINE'])('%sログインの検証後に分割セッションを保護する', async () => {
    const response = new NextResponse();
    state.set.mockImplementation((name: string, value: string, options?: NextCookieOptions) => {
      response.cookies.set({ ...options, name, value });
    });
    const buffered = await createSupabaseAttemptClient();
    state.adapter?.setAll([
      { name: 'sb-project-auth-token.0', value: 'first', options: { path: '/' } },
      { name: 'sb-project-auth-token.1', value: 'second', options: { path: '/' } },
    ]);
    expect(response.headers.getSetCookie()).toEqual([]);
    await buffered.commitCookies();
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    for (const cookie of cookies) {
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain('SameSite=lax');
      expect(cookie).toContain('Path=/');
    }
  });

  it('既存セッションの更新とログアウト時の分割Cookie削除で同じ属性を適用する', async () => {
    const response = new NextResponse();
    state.set.mockImplementation((name: string, value: string, options?: NextCookieOptions) => {
      response.cookies.set({ ...options, name, value });
    });
    await createSupabaseServerClient();
    state.adapter?.setAll([
      { name: 'sb-project-auth-token', value: 'refreshed', options: { maxAge: 3600 } },
    ]);
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringMatching(/sb-project-auth-token=refreshed;.*Max-Age=3600/u),
    ]);
    state.adapter?.setAll(
      ['', '.0', '.1'].map((suffix) => ({
        name: `sb-project-auth-token${suffix}`,
        value: '',
        options: { maxAge: 0, path: '/' },
      })),
    );
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(3);
    for (const cookie of cookies) {
      expect(cookie).toContain('Max-Age=0');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain('SameSite=lax');
    }
  });

  it('does not hide commit failures in route handlers', async () => {
    const buffered = await createSupabaseAttemptClient();
    state.adapter?.setAll([{ name: 'session', value: 'candidate' }]);
    state.set.mockImplementation(() => {
      throw new Error('write unavailable');
    });
    await expect(buffered.commitCookies()).rejects.toThrow('write unavailable');
  });

  it('Route Handlerでは更新された認証Cookieを保存する', async () => {
    await createSupabaseServerClient();
    state.adapter?.setAll([{ name: 'session', value: 'updated', options: { httpOnly: true } }]);
    expect(state.set).toHaveBeenCalledWith('session', 'updated', {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });
  });

  it('Server Componentの読み取り中はCookie書込制限で画面を500にしない', async () => {
    state.set.mockImplementation(() => {
      throw new Error('Cookies can only be modified in a Server Action or Route Handler');
    });
    await createSupabaseServerClient();
    expect(() => state.adapter?.setAll([{ name: 'session', value: 'updated' }])).not.toThrow();
  });
});
