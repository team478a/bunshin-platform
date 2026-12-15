import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const f = vi.hoisted(() => ({
  actor: vi.fn(),
  service: vi.fn(),
  target: vi.fn(),
  isolated: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  redirect: () => {
    throw new Error('REDIRECT');
  },
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));
vi.mock('../src/auth/current-user', () => ({
  currentUserProvider: () => ({ getCurrentUser: f.actor }),
}));
vi.mock('../src/services/public-service', () => ({ resolveManagedServiceContext: f.service }));
vi.mock('../src/services/personal-learning-program-preparation', () => ({
  programPreparationTarget: f.target,
  pilotPreparationWritesAllowed: () => true,
  isolatedPilotPreparationAllowed: f.isolated,
}));
vi.mock('../app/ui/public-shell', () => ({
  PublicShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
import Page from '../app/s/[serviceSlug]/manage/programs/personal-learning-preparation/page';
const props = { params: Promise.resolve({ serviceSlug: 'test' }) };
describe('Program preparation server page', () => {
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.resetAllMocks();
    f.actor.mockResolvedValue({ userId: 'actor' });
    f.service.mockResolvedValue({ workspaceId: 'workspace', serviceId: 'service' });
    f.target.mockReturnValue(null);
  });
  it('redirects unauthenticated access before resolving Service', async () => {
    f.actor.mockResolvedValue(null);
    await expect(Page(props)).rejects.toThrow('REDIRECT');
    expect(f.service).not.toHaveBeenCalled();
  });
  it('rejects unauthorized/foreign Service before reading preparation authority', async () => {
    f.service.mockRejectedValue(new Error('denied'));
    await expect(Page(props)).rejects.toThrow('NOT_FOUND');
    expect(f.target).not.toHaveBeenCalled();
  });
  it('renders read-only guidance when configuration is missing', async () => {
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain('作成操作は利用できません');
    expect(html).not.toContain('<button');
    expect(f.service).toHaveBeenCalledWith('test', 'actor');
  });
  it('renders only the server-bound target, without automatically reading or creating Program', async () => {
    f.target.mockReturnValue('33333333-3333-4333-8333-333333333333');
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain('33333333-3333-4333-8333-333333333333');
    expect(html).toContain('現在の状態を確認');
    expect(html).not.toContain('停止状態で作成</button>');
  });
  it('shows owner self-preparation and manager seat grants only with its preparation flag', async () => {
    f.target.mockReturnValue('33333333-3333-4333-8333-333333333333');
    vi.stubEnv('PERSONAL_LEARNING_PARTICIPANT_PREPARATION', 'true');
    f.service.mockResolvedValue({
      workspaceId: 'workspace',
      serviceId: 'service',
      serviceRole: 'SERVICE_OWNER',
    });
    const ownerHtml = renderToStaticMarkup(await Page(props));
    expect(ownerHtml).toContain('内部テスターとして本人を準備');
    expect(ownerHtml).toContain('招待参加者へ内部研修枠を付与');
    f.service.mockResolvedValue({
      workspaceId: 'workspace',
      serviceId: 'service',
      serviceRole: 'SERVICE_ADMIN',
    });
    expect(renderToStaticMarkup(await Page(props))).not.toContain('内部テスターとして本人を準備');
    expect(renderToStaticMarkup(await Page(props))).toContain('招待参加者へ内部研修枠を付与');
    for (const serviceRole of ['CONTENT_EDITOR', 'PARTICIPANT']) {
      f.service.mockResolvedValue({ workspaceId: 'workspace', serviceId: 'service', serviceRole });
      const html = renderToStaticMarkup(await Page(props));
      expect(html).not.toContain('内部テスターとして本人を準備');
      expect(html).not.toContain('招待参加者へ内部研修枠を付与');
    }
    f.service.mockResolvedValue({
      workspaceId: 'workspace',
      serviceId: 'service',
      serviceRole: 'SERVICE_OWNER',
    });
    vi.stubEnv('PERSONAL_LEARNING_PARTICIPANT_PREPARATION', 'false');
    const disabledHtml = renderToStaticMarkup(await Page(props));
    expect(disabledHtml).not.toContain('内部テスターとして本人を準備');
    expect(disabledHtml).not.toContain('招待参加者へ内部研修枠を付与');
  });
  it('shows participant selection to the isolated project owner', async () => {
    f.target.mockReturnValue('33333333-3333-4333-8333-333333333333');
    f.isolated.mockReturnValue(true);
    vi.stubEnv('PERSONAL_LEARNING_PARTICIPANT_PREPARATION', 'true');
    f.service.mockResolvedValue({
      workspaceId: 'workspace',
      serviceId: 'service',
      serviceRole: 'SERVICE_OWNER',
    });
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain('内部テスターの研修枠を準備');
    expect(html).toContain('参加者の準備状態を確認');
    expect(f.isolated).toHaveBeenCalledWith('33333333-3333-4333-8333-333333333333');
  });
});
