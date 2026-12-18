import { describe, it, expect, vi } from 'vitest';
import {
  generateLearningLesson,
  learningLessonBody,
} from '../src/providers/openai-learning-lesson';
const wish = {
  id: 'wish',
  revision: 1,
  createdAt: '2026-10-13T00:00:00Z',
  originalText: 'AIでお店のホームページを作りたい',
  deviceType: 'PC' as const,
  toolDescription: 'AIチャット',
  experienceDescription: null,
  currentPosition: 'まだ作っていない',
};
const proposal = {
  status: 'READY',
  reason: '自分で作る練習',
  questions: [],
  outcome: '見出しを直せる',
  explanation: '希望を伝える',
  example: 'お店を紹介する',
  practice: ['本人がAIでたたき台を作り、見出しを修正する'],
  evidence: ['変更した見出し'],
  criteria: ['本人が変更理由を説明する'],
};
const body = () =>
  learningLessonBody(wish, 'gpt-5.6-terra', { maxRequestBytes: 16000, maxOutputTokens: 2000 });
const raw = (p: unknown = proposal) => ({
  status: 'completed',
  model: 'gpt-5.6-terra',
  usage: { input_tokens: 100, output_tokens: 50, input_tokens_details: { cached_tokens: 0 } },
  output: [{ content: [{ type: 'output_text', text: JSON.stringify(p) }] }],
});
describe('lesson Provider', () => {
  it.each(['openai', 'google'] as const)(
    'requests and validates interactive output through %s',
    async (provider) => {
      const model = provider === 'openai' ? 'gpt-5.6-terra' : 'gemini-3.1-flash-lite';
      const interactiveBody = learningLessonBody(
        wish,
        'gpt-5.6-terra',
        { maxRequestBytes: 16000, maxOutputTokens: 2000 },
        false,
        [],
        undefined,
        'AI_SKILL_V1',
        false,
        true,
        { previousOutcome: proposal.outcome },
      );
      const interaction = {
        version: 'LEARNING_INTERACTIVE_V1',
        format: 'EVIDENCE_COMPARE',
        difficulty: 'GUIDED',
        estimatedMinutes: 3,
        title: '案内文を比べる',
        objective: proposal.outcome,
        scenario: '架空の店のお知らせを確認する',
        sources: [{ label: '営業時間の原票', text: '午後5時に閉店する' }],
        question: '確定情報が書かれた見出しを選ぶ',
        options: [
          { id: 'original', label: '午後5時に閉店', feedback: '原票に一致する' },
          { id: 'guess', label: '午後7時まで営業', feedback: '延長の記録がない' },
        ],
        correctOptionId: 'original',
        criterion: '根拠にある時刻を採用する',
      };
      const fetcher = vi.fn<typeof fetch>().mockImplementation(() => {
        const response = {
          ...proposal,
          interaction: { ...interaction, hint: null, calculation: null },
        };
        return Promise.resolve(
          Response.json(
            provider === 'openai'
              ? raw(response)
              : {
                  modelVersion: model,
                  candidates: [{ content: { parts: [{ text: JSON.stringify(response) }] } }],
                  usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 },
                },
          ),
        );
      });
      const result = await generateLearningLesson({
        apiKey: 'synthetic',
        model,
        modelCapabilities: ['STRUCTURED_OUTPUT'],
        provider,
        body: interactiveBody,
        interactiveOutput: true,
        recovery: true,
        fetch: fetcher,
      });
      expect(result.value?.interaction).toEqual(interaction);
      expect(result.measurement).toMatchObject({ provider, success: true });
      const wireBody = fetcher.mock.calls[0]?.[1]?.body;
      if (typeof wireBody !== 'string') throw new Error('missing provider request body');
      const payload: unknown = JSON.parse(wireBody);
      const schema = {
        required: expect.arrayContaining(['interaction']),
        properties: {
          interaction: { anyOf: expect.any(Array) },
          questions: { maxItems: 4 },
          practice: { maxItems: 4 },
          evidence: { maxItems: 4 },
          criteria: { maxItems: 4 },
        },
      };
      if (provider === 'openai') {
        expect(payload).toMatchObject({ text: { format: { schema } } });
      } else {
        expect(payload).toMatchObject({ generationConfig: { responseJsonSchema: schema } });
      }
    },
  );

  it('allows a text choice for an initial lesson and rejects it on recovery', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(Response.json(raw({ ...proposal, interaction: null }))),
      );
    const options = {
      apiKey: 'synthetic',
      model: 'gpt-5.6-terra',
      modelCapabilities: ['STRUCTURED_OUTPUT'] as const,
      body: body(),
      interactiveOutput: true,
      fetch: fetcher,
    };
    expect((await generateLearningLesson(options)).value).toEqual(proposal);
    const result = await generateLearningLesson({ ...options, recovery: true });
    expect(result.value).toBeNull();
    expect(result.measurement).toMatchObject({
      success: false,
      errorCategory: 'INVALID_RESPONSE',
      validationResult: 'FAILED',
    });
  });

  it.each([false, true])('uses SIDE_HUSTLE_V1 prompt in extended scope=%s', (extendedScope) => {
    const value = JSON.parse(
      learningLessonBody(
        wish,
        'gpt-5.2',
        { maxRequestBytes: 16000, maxOutputTokens: 2000 },
        extendedScope,
        [],
        undefined,
        'SIDE_HUSTLE_V1',
      ),
    ) as { input: { role: string; content: string }[] };
    expect(value.input.find(({ role }) => role === 'system')?.content).toContain(
      '本人が選んだ副業',
    );
    expect(value.input.find(({ role }) => role === 'system')?.content).toContain(
      extendedScope ? 'スクリーンショットがある場合' : '本人が選んだ副業',
    );
  });
  it('keeps original wish, unknown experience and non-storage request', () => {
    const v = JSON.parse(body()) as {
      store: boolean;
      max_output_tokens: number;
      input: { content: string }[];
    };
    expect(v.store).toBe(false);
    expect(v.max_output_tokens).toBe(2000);
    expect(JSON.parse(v.input[1]!.content)).toMatchObject({
      originalText: wish.originalText,
      experienceDescription: null,
    });
  });
  it.each([
    [
      'AIで営業週報を作りたい',
      '報告の経験がない',
      '商談メモが1件ある',
      'チームを管理している',
      '5人の進捗表がある',
    ],
    [
      'メール返信を自動化したい',
      '初めて返信案を書く',
      '問い合わせの例がある',
      '定型返信を使っている',
      '例外対応を整理したい',
    ],
    [
      'Instagramの投稿画像を作りたい',
      '画像制作が初めて',
      '店の写真が1枚ある',
      '毎週投稿している',
      '訴求の異なる画像を比較したい',
    ],
    [
      'ホームページを作りたい',
      '制作経験がない',
      '店舗写真がある',
      'AIで試作した',
      'スマホで崩れる箇所がある',
    ],
  ])(
    'passes different task context with the same wish %s',
    (originalText, firstExperience, firstPosition, secondExperience, secondPosition) => {
      for (const [experienceDescription, currentPosition] of [
        [firstExperience, firstPosition],
        [secondExperience, secondPosition],
      ] as const) {
        const payload = JSON.parse(
          learningLessonBody(
            { ...wish, originalText, experienceDescription, currentPosition },
            'gpt-5.6-terra',
            { maxRequestBytes: 16000, maxOutputTokens: 2000 },
          ),
        ) as { input: { content: string }[] };
        expect(payload.input[0]?.content).toContain('今回の作業を選んだ理由');
        expect(payload.input[0]?.content).toContain('条件を一つ変えて手がかりを減らす');
        expect(JSON.parse(payload.input[1]!.content)).toMatchObject({
          originalText,
          experienceDescription,
          currentPosition,
        });
      }
    },
  );
  it('passes only bounded caller-selected persona context and preserves its confidence label', () => {
    const v = JSON.parse(
      learningLessonBody(
        wish,
        'gpt-5.2-2025-12-11',
        { maxRequestBytes: 16000, maxOutputTokens: 2000 },
        false,
        [
          {
            attributeKey: 'explanation_style',
            value: '短い例を先に見る',
            epistemicStatus: 'LEARNER_CONFIRMED',
            evidenceType: 'LEARNING_REQUEST',
            evidenceCreatedAt: '2026-10-16T00:00:00.000Z',
          },
        ],
      ),
    ) as { input: { role: string; content: string }[] };
    const learnerData = JSON.parse(v.input.find((item) => item.role === 'user')!.content);
    expect(learnerData.personaContext).toEqual([
      {
        attributeKey: 'explanation_style',
        value: '短い例を先に見る',
        epistemicStatus: 'LEARNER_CONFIRMED',
        evidenceType: 'LEARNING_REQUEST',
        evidenceCreatedAt: '2026-10-16T00:00:00.000Z',
      },
    ]);
    expect(v.input.find((item) => item.role === 'system')?.content).toContain('UNCONFIRMED_GUESS');
  });
  it('passes only the bounded approved tool updates with the selected topic and source attribution', () => {
    const v = JSON.parse(
      learningLessonBody(
        wish,
        'gpt-5.2-2025-12-11',
        { maxRequestBytes: 16000, maxOutputTokens: 2000 },
        false,
        [],
        {
          topicTitle: '案内文を読みやすくする',
          topicGoal: '{"goal":"短く伝える"}',
          sources: [
            {
              title: 'ChatGPTの新機能',
              summary: '文章の推敲を補助する更新です。',
              sourceTitle: 'OpenAI公式',
              sourceUrl: 'https://openai.com/index/example',
            },
          ],
        },
      ),
    ) as { input: { role: string; content: string }[] };
    const learnerData = JSON.parse(v.input.find((item) => item.role === 'user')!.content);
    expect(learnerData.currentTopic).toEqual({
      title: '案内文を読みやすくする',
      goal: '{"goal":"短く伝える"}',
    });
    expect(learnerData.toolFeatureUpdates).toEqual([
      {
        title: 'ChatGPTの新機能',
        summary: '文章の推敲を補助する更新です。',
        sourceTitle: 'OpenAI公式',
        sourceUrl: 'https://openai.com/index/example',
      },
    ]);
    expect(v.input.find((item) => item.role === 'system')?.content).toContain(
      '関係が明確でない場合は無視',
    );
  });
  it('drops lowest-priority persona entries before exceeding the request-byte limit', () => {
    const context = [
      {
        attributeKey: 'confirmed_priority',
        value: 'confirmed fact',
        epistemicStatus: 'LEARNER_CONFIRMED' as const,
        evidenceType: 'LEARNING_REQUEST' as const,
        evidenceCreatedAt: '2026-10-17T00:00:00.000Z',
      },
      ...Array.from({ length: 20 }, (_, index) => ({
        attributeKey: `guess_${index}`,
        value: 'x'.repeat(900),
        epistemicStatus: 'UNCONFIRMED_GUESS' as const,
        evidenceType: 'LEARNING_REQUEST' as const,
        evidenceCreatedAt: '2026-10-17T00:00:00.000Z',
      })),
    ];
    const encoded = learningLessonBody(
      wish,
      'gpt-5.2-2025-12-11',
      { maxRequestBytes: 10_000, maxOutputTokens: 2000 },
      false,
      context,
    );
    expect(Buffer.byteLength(encoded, 'utf8')).toBeLessThanOrEqual(10_000);
    const parsed = JSON.parse(encoded) as { input: { role: string; content: string }[] };
    const data = JSON.parse(parsed.input.find((item) => item.role === 'user')!.content);
    expect(data.personaContext[0].attributeKey).toBe('confirmed_priority');
    expect(data.personaContext.length).toBeLessThan(context.length);
  });
  it('rejects byte overflow and accepts a syntactically valid new model id', () => {
    expect(() =>
      learningLessonBody(wish, 'gpt-5.2', { maxRequestBytes: 1, maxOutputTokens: 2000 }),
    ).toThrow();
    expect(() =>
      learningLessonBody(wish, 'new-model-id', { maxRequestBytes: 16000, maxOutputTokens: 2000 }),
    ).not.toThrow();
  });
  it('records successful structured generation usage', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(raw()));
    const r = await generateLearningLesson({
      apiKey: 'synthetic',
      model: 'gpt-5.2-2025-12-11',
      modelCapabilities: ['STRUCTURED_OUTPUT'],
      body: body(),
      fetch: fetcher,
    });
    expect(r.value).toEqual(proposal);
    expect(r.measurement).toMatchObject({
      inputTokens: 100,
      outputTokens: 50,
      cachedInputTokens: 0,
      success: true,
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('keeps cost measurements when proposal is invalid', async () => {
    const r = await generateLearningLesson({
      apiKey: 'synthetic',
      model: 'gpt-5.2-2025-12-11',
      modelCapabilities: ['STRUCTURED_OUTPUT'],
      body: body(),
      fetch: vi.fn().mockResolvedValue(Response.json(raw({ ...proposal, skills: {} }))),
    });
    expect(r.value).toBeNull();
    expect(r.measurement).toMatchObject({
      success: false,
      inputTokens: 100,
      validationResult: 'FAILED',
    });
  });
  it('does not turn missing usage into zero', async () => {
    const r = await generateLearningLesson({
      apiKey: 'synthetic',
      model: 'gpt-5.2-2025-12-11',
      modelCapabilities: ['STRUCTURED_OUTPUT'],
      body: body(),
      fetch: vi.fn().mockResolvedValue(Response.json({ ...raw(), usage: null })),
    });
    expect(r.measurement.inputTokens).toBeNull();
  });
  it('does not accept incomplete output as completed teaching', async () => {
    const r = await generateLearningLesson({
      apiKey: 'synthetic',
      model: 'gpt-5.2-2025-12-11',
      modelCapabilities: ['STRUCTURED_OUTPUT'],
      body: body(),
      fetch: vi.fn().mockResolvedValue(Response.json({ ...raw(), status: 'incomplete' })),
    });
    expect(r.value).toBeNull();
  });
  it('retains reservations for a nonterminal response', async () => {
    const r = await generateLearningLesson({
      apiKey: 'synthetic',
      model: 'gpt-5.2-2025-12-11',
      modelCapabilities: ['STRUCTURED_OUTPUT'],
      body: body(),
      fetch: vi.fn().mockResolvedValue(Response.json({ ...raw(), status: 'in_progress' })),
    });
    expect(r.value).toBeNull();
    expect(r.requestFinished).toBe(false);
  });
});
