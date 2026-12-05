import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({
  env: vi.fn(),
  catalog: vi.fn(),
  sdk: vi.fn(),
  identity: vi.fn(),
  details: vi.fn(),
  approve: vi.fn(),
  deny: vi.fn(),
  warn: vi.fn(),
}));
vi.mock('@bunshin/config', () => ({ getServerEnvironment: m.env }));
vi.mock('@bunshin/observability', () => ({ createLogger: () => ({ warn: m.warn }) }));
vi.mock('../src/services/external-read-client-catalog', () => ({
  externalReadClientCatalog: m.catalog,
}));
vi.mock('../src/auth/supabase', () => ({ createSupabaseServerClient: m.sdk }));
vi.mock('../src/auth/current-user', () => ({ verifiedFirstPartyIdentity: m.identity }));
import { loadOAuthConsent, decideOAuthConsent } from '../src/services/oauth-consent';
const id = 'synthetic-authorization';
function details() {
  return {
    authorization_id: id,
    redirect_uri: 'https://client.example.invalid/callback',
    client: { id: 'synthetic-client', name: 'Untrusted display name' },
    user: { id: 'provider-user' },
    scope: 'openid email profile',
  };
}
beforeEach(() => {
  vi.resetAllMocks();
  m.env.mockReturnValue({ APP_ENV: 'development' });
  m.catalog.mockReturnValue([
    {
      id: 'synthetic-client',
      name: '確認済みアプリ',
      oauthRedirectUris: ['https://client.example.invalid/callback'],
    },
  ]);
  m.sdk.mockResolvedValue({
    auth: {
      oauth: {
        getAuthorizationDetails: m.details,
        approveAuthorization: m.approve,
        denyAuthorization: m.deny,
      },
    },
  });
  m.identity.mockResolvedValue({
    providerUserId: 'provider-user',
    email: 'synthetic@example.invalid',
  });
  m.details.mockResolvedValue({ data: details(), error: null });
  m.approve.mockResolvedValue({
    data: {
      redirect_url: 'https://client.example.invalid/callback?code=synthetic&state=preserved',
    },
    error: null,
  });
  m.deny.mockResolvedValue({
    data: {
      redirect_url: 'https://client.example.invalid/callback?error=access_denied&state=preserved',
    },
    error: null,
  });
});
describe('official OAuth consent service', () => {
  it('preserves encoded OAuth code/state while returning a typed HTTP callback', async () => {
    const url = 'https://client.example.invalid/callback?code=a%2Fb&state=a%2Bb%3Dc';
    m.approve.mockResolvedValue({ data: { redirect_url: url }, error: null });
    expect(await decideOAuthConsent(id, 'approve')).toEqual({ kind: 'redirect', url });
  });
  it.each(['empty', 'callback-missing'])('does not load SDK/auth when %s', async (condition) => {
    if (condition === 'empty') m.catalog.mockReturnValue([]);
    if (condition === 'callback-missing')
      m.catalog.mockReturnValue([{ id: 'synthetic-client', name: 'Synthetic' }]);
    expect(await loadOAuthConsent(id)).toEqual({ kind: 'unavailable' });
    expect(m.sdk).not.toHaveBeenCalled();
  });
  it('allows a reviewed OAuth client in an isolated staging environment', async () => {
    m.env.mockReturnValue({ APP_ENV: 'staging' });
    await expect(loadOAuthConsent(id)).resolves.toMatchObject({
      kind: 'consent',
      view: { clientName: '確認済みアプリ' },
    });
    expect(m.sdk).toHaveBeenCalledTimes(1);
  });
  it('keeps the request through login and never loads details before identity verification', async () => {
    m.identity.mockResolvedValue(null);
    expect(await loadOAuthConsent(id)).toEqual({
      kind: 'login',
      returnTo: `/oauth/consent?authorization_id=${id}`,
    });
    expect(m.details).not.toHaveBeenCalled();
    expect(m.approve).not.toHaveBeenCalled();
  });
  it('projects only reviewed client name, verified account and requested scopes', async () => {
    const result = await loadOAuthConsent(id);
    expect(result).toEqual({
      kind: 'consent',
      view: {
        authorizationId: id,
        clientName: '確認済みアプリ',
        account: 'synthetic@example.invalid',
        scopes: ['openid', 'email', 'profile'],
        callbackOrigin: 'https://client.example.invalid',
      },
    });
    expect(JSON.stringify(result)).not.toContain('provider-user');
    expect(m.approve).not.toHaveBeenCalled();
  });
  it.each(['approve', 'deny'] as const)(
    'rechecks current details and applies the explicit %s',
    async (decision) => {
      await loadOAuthConsent(id);
      await decideOAuthConsent(id, decision);
      expect(m.details).toHaveBeenCalledTimes(2);
      expect(decision === 'approve' ? m.approve : m.deny).toHaveBeenCalledWith(id, {
        skipBrowserRedirect: true,
      });
      expect(decision === 'approve' ? m.deny : m.approve).not.toHaveBeenCalled();
    },
  );
  it.each(['request', 'user', 'client', 'scope', 'callback', 'insecure', 'provider-error'])(
    'rejects changed/unavailable %s before any decision',
    async (change) => {
      const data = details();
      if (change === 'request') data.authorization_id = 'other';
      if (change === 'user') data.user.id = 'other';
      if (change === 'client') data.client.id = 'other';
      if (change === 'scope') data.scope = 'posts:write';
      if (change === 'callback') data.redirect_uri = 'https://evil.example.invalid/callback';
      if (change === 'insecure') {
        data.redirect_uri = 'http://client.example.invalid/callback';
        m.catalog.mockReturnValue([
          { id: data.client.id, name: 'Synthetic', oauthRedirectUris: [data.redirect_uri] },
        ]);
      }
      m.details.mockResolvedValue({
        data,
        error: change === 'provider-error' ? { message: 'private secret' } : null,
      });
      await expect(decideOAuthConsent(id, 'approve')).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'OAuth consent unavailable',
      });
      expect(m.approve).not.toHaveBeenCalled();
      if (change === 'provider-error')
        expect(m.warn).toHaveBeenCalledWith('External OAuth authorization rejected', {
          route: '/oauth/consent',
          errorCode: 'EXTERNAL_OAUTH_AUTHORIZATION_DETAILS_UNAVAILABLE',
        });
    },
  );
  it('resumes a previously approved request when the server supplies matching details', async () => {
    const url = 'https://client.example.invalid/callback?code=synthetic&state=preserved';
    m.details.mockResolvedValue({ data: { ...details(), redirect_url: url }, error: null });
    expect(await loadOAuthConsent(id)).toEqual({ kind: 'redirect', url });
    expect(m.approve).not.toHaveBeenCalled();
  });

  it('requires reconnection when the previous approval provides only a callback', async () => {
    const url = 'https://client.example.invalid/callback?code=synthetic&state=preserved';
    m.details.mockResolvedValue({ data: { redirect_url: url }, error: null });
    expect(await loadOAuthConsent(id)).toEqual({ kind: 'reconnect' });
    expect(m.approve).not.toHaveBeenCalled();
  });

  it.each(['client', 'scope', 'user', 'authorization'])(
    'rejects previous approval with mismatched %s even for the same callback',
    async (change) => {
      const data = details();
      if (change === 'client') data.client.id = 'outside-catalog';
      if (change === 'scope') data.scope = 'openid posts:write';
      if (change === 'user') data.user.id = 'other-user';
      if (change === 'authorization') data.authorization_id = 'other-authorization';
      m.details.mockResolvedValue({
        data: { ...data, redirect_url: `${data.redirect_uri}?code=synthetic` },
        error: null,
      });
      await expect(loadOAuthConsent(id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(m.approve).not.toHaveBeenCalled();
    },
  );

  it.each([
    'https://evil.example.invalid/callback?code=synthetic',
    'https://client.example.invalid/other?code=synthetic',
    'javascript:alert(1)',
    'https://client.example.invalid/callback?returnTo=https://evil.example.invalid',
    'https://name:secret@client.example.invalid/callback?code=synthetic',
  ])('refuses unreviewed redirects: %s', async (url) => {
    m.approve.mockResolvedValue({ data: { redirect_url: url }, error: null });
    await expect(decideOAuthConsent(id, 'approve')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('preserves registered query parameters and rejects substitution', async () => {
    const data = details();
    data.redirect_uri += '?tenant=synthetic';
    m.catalog.mockReturnValue([
      { id: data.client.id, name: 'Synthetic', oauthRedirectUris: [data.redirect_uri] },
    ]);
    m.details.mockResolvedValue({ data, error: null });
    m.approve.mockResolvedValue({
      data: { redirect_url: `${data.redirect_uri}&code=synthetic&state=preserved` },
      error: null,
    });
    expect((await decideOAuthConsent(id, 'approve')).kind).toBe('redirect');
    m.approve.mockResolvedValue({
      data: { redirect_url: 'https://client.example.invalid/callback?tenant=other&code=synthetic' },
      error: null,
    });
    await expect(decideOAuthConsent(id, 'approve')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
