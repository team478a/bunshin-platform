import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

type RequestBody = {
  expectedRevision: number;
  idempotencyKey: string;
  content: {
    originalText: string;
    deviceType: 'SMARTPHONE' | 'PC' | 'BOTH' | null;
    toolDescription: string | null;
    experienceDescription: string | null;
    currentPosition: string | null;
  };
};
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('request object required');
  return value as Record<string, unknown>;
}
function nullableText(value: unknown, max: number): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new Error('invalid context text');
  return value;
}
function parseRequest(body: string | null | undefined): RequestBody {
  const row = object(JSON.parse(body ?? '{}') as unknown);
  const c = object(row.content);
  if (
    Object.keys(row).sort().join(',') !== 'content,expectedRevision,idempotencyKey' ||
    Object.keys(c).sort().join(',') !==
      'currentPosition,deviceType,experienceDescription,originalText,toolDescription' ||
    typeof row.expectedRevision !== 'number' ||
    !Number.isSafeInteger(row.expectedRevision) ||
    row.expectedRevision < 0 ||
    typeof row.idempotencyKey !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(row.idempotencyKey) ||
    typeof c.originalText !== 'string' ||
    !c.originalText.trim() ||
    c.originalText.length > 2000 ||
    (c.deviceType !== null &&
      c.deviceType !== 'SMARTPHONE' &&
      c.deviceType !== 'PC' &&
      c.deviceType !== 'BOTH')
  )
    throw new Error('invalid or extra request fields');
  return {
    expectedRevision: row.expectedRevision,
    idempotencyKey: row.idempotencyKey,
    content: {
      originalText: c.originalText,
      deviceType: c.deviceType,
      toolDescription: nullableText(c.toolDescription, 240),
      experienceDescription: nullableText(c.experienceDescription, 300),
      currentPosition: nullableText(c.currentPosition, 500),
    },
  };
}

test('a saved PC wish about freezing the first row shows both screenshots', async ({
  app,
  screen,
  browser,
}) => {
  const requests: string[] = [];
  await browser.route('**/api/services/**', async (route) => {
    requests.push(route.request.url);
    const payload = parseRequest(route.request.postData);
    await route.fulfill({
      json: { data: { ...payload.content, id: 'sheet-practice', revision: 1 } },
    });
  });
  await app.open('/?learning-request&illustrated-reference');
  const wish = screen.getByLabel('実現したいこと');
  await wish.fill('Googleスプレッドシートで先頭行を固定したい');
  await screen.getByText('くわしく伝える（任意）', { exact: true }).tap();
  await screen.getByLabel('使う端末（任意）').selectOption({ value: 'PC' });
  const title = screen.getByRole('heading', 'Google スプレッドシートで先頭行を固定する');
  await expect(title).toBeHidden();
  await screen.getByRole('button', 'この内容で始める').tap();
  await expect(title).toBeVisible();
  await expect(screen.getByText(/実際の画面で操作を確認しました/)).toBeVisible();
  await expect(screen.getByRole('link', 'Google公式の操作手順')).toBeVisible();
  await expect
    .poll(() =>
      browser.evaluate(
        () =>
          [...document.images].filter(
            (img) =>
              img.src.includes('/learning-materials/sheets-freeze-first-row/') &&
              img.src.endsWith('.jpg') &&
              img.complete &&
              img.naturalWidth > 0,
          ).length,
      ),
    )
    .toBe(2);
  expect(
    await browser.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  expect(requests).toHaveLength(1);
  await browser.evaluate(() => {
    document.getElementById('sheets-freeze-title')?.scrollIntoView();
    return null;
  });
  await app.screenshot('sheets-freeze-first-row');
  await wish.fill('Googleスプレッドシートでフィルタを使いたい');
  await expect(title).toBeHidden();
});

test('free wish on smartphone: no inferred environment, preserve wish, save result', async ({
  app,
  screen,
  browser,
}) => {
  let captured: RequestBody | null = null;
  await browser.route('**/api/services/**', async (route) => {
    const payload = parseRequest(route.request.postData);
    captured = payload;
    await route.fulfill({
      json: {
        data: {
          ...payload.content,
          id: 'synthetic',
          revision: 1,
          createdAt: '2026-10-12T00:00:00Z',
        },
      },
    });
  });
  await app.open('/?learning-request');
  await expect(screen.getByRole('button', '希望を保存')).toBeDisabled();
  await expect(screen.getByLabel('使う端末（任意）')).toHaveValue('');
  await screen.getByLabel('実現したいこと').fill('AIでホームページを作りたい');
  await screen.getByRole('button', '希望を保存').tap();
  await expect(screen.getByRole('status')).toContainText('希望を保存しました');
  expect(captured).toMatchObject({
    expectedRevision: 0,
    content: {
      originalText: 'AIでホームページを作りたい',
      deviceType: null,
      experienceDescription: null,
    },
  });
});
test('resume saved free wish: environment and position restored, no generation on revisit', async ({
  app,
  screen,
  browser,
}) => {
  let writes = 0;
  let captured: { content: Record<string, unknown>; expectedRevision: number } = {
    content: {},
    expectedRevision: -1,
  };
  await browser.route('**/api/services/**', async (route) => {
    writes++;
    captured = parseRequest(route.request.postData);
    await route.fulfill({
      status: 409,
      json: { error: { message: '保存内容が更新されています。再読込してから確認してください。' } },
    });
  });
  await app.open('/?learning-request&resume');
  await expect(screen.getByLabel('実現したいこと')).toHaveValue('AIで発表の練習をしたい');
  await expect(screen.getByLabel('使う端末（任意）')).toHaveValue('PC');
  await expect(screen.getByLabel('今どこまでできていますか（任意）')).toHaveValue(
    '発表の資料を作った',
  );
  expect(writes).toBe(0);
  await screen.getByLabel('実現したいこと').fill('AIで発表の質疑応答を練習したい');
  await screen.getByRole('button', '希望を保存').tap();
  await expect(screen.getByRole('status')).toContainText('再読込');
  await expect(screen.getByLabel('実現したいこと')).toHaveValue('AIで発表の質疑応答を練習したい');
  expect(captured).toMatchObject({ expectedRevision: 1 });
  expect(Object.keys(captured.content).sort()).toEqual([
    'currentPosition',
    'deviceType',
    'experienceDescription',
    'originalText',
    'toolDescription',
  ]);
});

test('network failure keeps input and reuses the same operation key', async ({
  app,
  screen,
  browser,
}) => {
  const keys: string[] = [];
  await browser.route('**/api/services/**', async (route) => {
    const payload = parseRequest(route.request.postData);
    keys.push(payload.idempotencyKey);
    if (keys.length === 1) await route.abort();
    else
      await route.fulfill({
        json: {
          data: {
            ...payload.content,
            id: 'synthetic',
            revision: 1,
            createdAt: '2026-10-12T00:00:00Z',
          },
        },
      });
  });
  await app.open('/?learning-request');
  await screen.getByLabel('実現したいこと').fill('AIで写真の整理を学びたい');
  await screen.getByRole('button', '希望を保存').tap();
  await expect(screen.getByRole('status')).toContainText(/fetch|保存|ネットワーク/i);
  await expect(screen.getByLabel('実現したいこと')).toHaveValue('AIで写真の整理を学びたい');
  await screen.getByRole('button', '希望を保存').tap();
  await expect(screen.getByRole('status')).toContainText('希望を保存しました');
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});
