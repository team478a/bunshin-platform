import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { EventEmitter } from 'node:events';
import { get, type RequestOptions } from 'node:https';
import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenAiGroupKnowledgeExtractor } from '../src/providers/openai-group-knowledge-extractor';

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }));
vi.mock('node:https', () => ({ get: vi.fn() }));

const lookupAll = vi.mocked(
  lookup as (hostname: string, options: { all: true }) => Promise<LookupAddress[]>,
);

function mockPage(body: string | Uint8Array, headers: Record<string, string>, statusCode = 200) {
  const response = Object.assign(Readable.from([Buffer.from(body)], { objectMode: false }), {
    headers,
    statusCode,
  });
  vi.mocked(get).mockImplementationOnce(((
    _options: RequestOptions,
    cb: (message: typeof response) => void,
  ) => {
    cb(response);
    return new EventEmitter();
  }) as typeof get);
}

beforeEach(() => {
  vi.resetAllMocks();
});

const responsePayload = {
  output: [
    {
      content: [
        {
          type: 'output_text',
          text: JSON.stringify({
            chunks: [
              {
                type: 'FACT',
                content: '返品は7日以内です。',
                sourceLabel: 'FAQ 1ページ',
                pageNumber: 1,
                confidence: 1,
              },
            ],
          }),
        },
      ],
    },
  ],
};

describe('OpenAiGroupKnowledgeExtractor', () => {
  it('PDFをstoreせず構造化して読み取る', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responsePayload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const result = await new OpenAiGroupKnowledgeExtractor({
      apiKey: 'secret',
      model: 'gpt-test',
      fetch: fetcher,
    }).extractPdf({ fileUrl: 'https://signed.example/file.pdf', title: '商品FAQ' });
    expect(result[0]).toMatchObject({ type: 'FACT', pageNumber: 1 });
    const request = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)) as {
      store: boolean;
      input: Array<{ content: Array<{ type: string; file_url?: string }> }>;
    };
    expect(request.store).toBe(false);
    expect(request.input[0]?.content[1]).toMatchObject({
      type: 'input_file',
      file_url: 'https://signed.example/file.pdf',
    });
  });

  it('25MBを超える動画は外部送信前に拒否する', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(new Uint8Array(25_000_001), { status: 200 }));
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractVideo({
        fileUrl: 'https://signed.example/video.mp4',
        title: '研修動画.mp4',
        mimeType: 'video/mp4',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('Content-Lengthで25MB超と分かる動画は本文を読まずに拒否する', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1]), {
        status: 200,
        headers: { 'content-length': '25000001' },
      }),
    );
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractVideo({
        fileUrl: 'https://signed.example/large.mp4',
        title: '大きな動画.mp4',
        mimeType: 'video/mp4',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    '10.1.2.3',
    '100.64.1.1',
    '198.18.1.1',
    '224.1.2.3',
    '::1',
    'fc00::1',
    'fe90::1',
    '2001:db8::1',
    '64:ff9b::a00:1',
    '::ffff:10.1.2.3',
    '0:0:0:0:0:ffff:a01:203',
  ])('拒否対象のDNS応答 %s ではHTTPSにもAIにも接続しない', async (address) => {
    lookupAll.mockResolvedValueOnce([{ address, family: address.includes(':') ? 6 : 4 }]);
    const fetcher = vi.fn();
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractUrl({ url: 'https://docs.example/guide', title: '資料' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(get).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('公開・非公開IPの混在はHTTPSにもAIにも接続しない', async () => {
    lookupAll.mockResolvedValueOnce([
      { address: '1.1.1.1', family: 4 },
      { address: 'fc00::1', family: 6 },
    ]);
    const fetcher = vi.fn();
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractUrl({ url: 'https://docs.example/guide', title: '資料' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(get).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('リダイレクトを追跡せずAIにも送信しない', async () => {
    mockPage('', { location: 'https://other.example/' }, 302);
    const fetcher = vi.fn();
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractUrl({ url: 'https://1.1.1.1/redirect', title: '資料' }),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_UNAVAILABLE' });
    expect(get).toHaveBeenCalledTimes(1);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('2MBを超えるWebページはAIへ送信しない', async () => {
    mockPage('本文', { 'content-type': 'text/html', 'content-length': '2000001' });
    const fetcher = vi.fn();
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractUrl({ url: 'https://1.1.1.1/large', title: '大きな資料' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('実際の受信量が2MBを超えた場合も途中で停止する', async () => {
    mockPage(new Uint8Array(2_000_001), { 'content-type': 'text/plain' });
    const fetcher = vi.fn();
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractUrl({ url: 'https://1.1.1.1/stream', title: '大きな資料' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ['1.1.1.1', '1.1.1.1'],
    ['::ffff:1.1.1.1', '1.1.1.1'],
    ['2606:4700::1111', '2606:4700::1111'],
  ])('検証済みの %s に固定し、元のホスト名をTLSで検証する', async (address, pinned) => {
    lookupAll.mockResolvedValueOnce([{ address, family: address.includes(':') ? 6 : 4 }]);
    mockPage(`<script>${'x'.repeat(600_000)}</script><main>大切な説明です。</main>`, {
      'content-type': 'text/html',
    });
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(responsePayload)));
    const result = await new OpenAiGroupKnowledgeExtractor({
      apiKey: 'secret',
      model: 'gpt-test',
      fetch: fetcher,
    }).extractUrl({ url: 'https://docs.example:8443/guide?view=1', title: '説明資料' });
    expect(lookup).toHaveBeenCalledExactlyOnceWith('docs.example', { all: true });
    expect(get).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        hostname: pinned,
        port: '8443',
        path: '/guide?view=1',
        servername: 'docs.example',
        rejectUnauthorized: true,
        agent: false,
        headers: expect.objectContaining({ host: 'docs.example:8443' }),
      }),
      expect.any(Function),
    );
    const options = vi.mocked(get).mock.calls[0]?.[0] as RequestOptions;
    const certificate = {
      subjectaltname: 'DNS:docs.example',
    } as Parameters<NonNullable<RequestOptions['checkServerIdentity']>>[1];
    expect(options.checkServerIdentity?.(pinned, certificate)).toBeUndefined();
    expect(
      options.checkServerIdentity?.(pinned, {
        ...certificate,
        subjectaltname: 'DNS:other.example',
      }),
    ).toBeInstanceOf(Error);
    expect(result[0]).toMatchObject({ type: 'FACT' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const request = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)) as {
      input: Array<{ content: Array<{ text?: string }> }>;
    };
    expect(request.input[0]?.content.map((item) => item.text).join('\n')).toContain(
      '大切な説明です。',
    );
  });

  it('不要部分を除いた本文が500KBを超える場合は登録を止める', async () => {
    mockPage(`<main>${'あ'.repeat(170_000)}</main>`, { 'content-type': 'text/html' });
    const fetcher = vi.fn();
    await expect(
      new OpenAiGroupKnowledgeExtractor({
        apiKey: 'secret',
        model: 'gpt-test',
        fetch: fetcher,
      }).extractUrl({ url: 'https://1.1.1.1/long', title: '長い資料' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
