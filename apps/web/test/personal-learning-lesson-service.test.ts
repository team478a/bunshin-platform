import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateLearningLessonProposal } from '@bunshin/application';
const f = vi.hoisted(() => ({
  request: vi.fn(),
  prior: vi.fn(),
  save: vi.fn(),
  admit: vi.fn(),
  record: vi.fn(),
  cost: vi.fn(),
  resolve: vi.fn(),
  reserve: vi.fn(),
  settle: vi.fn(),
  generate: vi.fn(),
  prices: vi.fn(),
  extendedScope: vi.fn(),
  browserMaterials: vi.fn(),
  persona: vi.fn(),
}));
vi.mock('@bunshin/database', () => ({
  prisma: { personalLearningCallAdmission: { findUnique: f.cost } },
  PrismaLearningCandidateRepository: class {
    readCandidate = f.prior;
    readLessonRequest = f.request;
    save = f.save;
  },
  PrismaPersonalLearningRequestRepository: class {
    readRequest = f.request;
  },
  PrismaPersonalLearningPersonaRepository: class {
    listForAi = f.persona;
  },
  PrismaPersonalLearningTextOperationRepository: class {
    admit = f.admit;
    record = f.record;
  },
}));
vi.mock('../src/ai/learning-provider-runtime', () => ({
  resolveLearningProviderRuntimeConfiguration: f.resolve,
  reserveLearningProviderRuntimeConfiguration: f.reserve,
}));
vi.mock('../src/ai/runtime-provider-configuration', () => ({
  settleProviderRuntimeAdmission: f.settle,
}));
vi.mock('../src/observability/personal-learning-ai-call', () => ({
  personalLearningPricingRegistry: f.prices,
}));
vi.mock('../src/providers/openai-learning-lesson', async () => {
  const actual = await vi.importActual<object>('../src/providers/openai-learning-lesson');
  return { ...actual, generateLearningLesson: f.generate };
});
vi.mock('../src/services/personal-learning-extended-scope', () => ({
  resolvePersonalLearningExtendedScope: f.extendedScope,
  resolvePersonalLearningOfferContext: async (...args: unknown[]) => ({
    offerPolicy: 'AI_SKILL_V1',
    serviceProgramId: id,
    browserMaterials: f.browserMaterials(),
    extendedScope: await f.extendedScope(...args),
  }),
}));
import { prepareLearningLesson } from '../src/services/personal-learning-lesson-candidate';
const id = '11111111-1111-4111-8111-111111111111';
const actor = {
  actorUserId: id,
  scope: {
    workspaceId: id,
    groupId: id,
    programEnrollmentId: id,
    groupMembershipId: id,
    userId: id,
  },
};
const model = 'gpt-5.2-2025-12-11';
const proposal = {
  status: 'READY',
  reason: '本人による実践',
  questions: [],
  outcome: '見出しを直す',
  explanation: 'AIへ希望を伝える',
  example: 'お店を紹介する',
  practice: ['本人が直す'],
  evidence: ['見出し'],
  criteria: ['希望に合う'],
};
const measurement = {
  provider: 'openai',
  model,
  inputTokens: 100,
  outputTokens: 50,
  cachedInputTokens: 0,
  latencyMs: 10,
  success: true,
  errorCategory: null,
  validationResult: 'PASSED',
  fallbackUsed: false,
  occurredAt: new Date().toISOString(),
} as const;
describe('lesson generation composition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv(
      'PERSONAL_LEARNING_LESSON_ADMISSION',
      JSON.stringify({
        workspaceId: id,
        groupId: id,
        serviceProgramId: id,
        dailyAttemptLimit: 5,
        maxConcurrent: 1,
        model,
        maxRequestBytes: 16000,
        maxOutputTokens: 2000,
        dailyCostLimitUsdMicros: 100000,
      }),
    );
    f.request.mockResolvedValue({
      id,
      revision: 1,
      originalText: 'AIでホームページを作りたい',
      deviceType: 'PC',
      toolDescription: 'AIチャット',
      experienceDescription: null,
      currentPosition: null,
      createdAt: '2026-10-13T00:00:00Z',
    });
    f.prior.mockResolvedValue(null);
    f.persona.mockResolvedValue([]);
    f.extendedScope.mockResolvedValue(false);
    f.browserMaterials.mockReturnValue(false);
    f.resolve.mockResolvedValue({
      provider: 'openai',
      model,
      modelCapabilities: ['STRUCTURED_OUTPUT', 'IMAGE_INPUT'],
      apiKey: 'synthetic',
      requestCostUsdMicros: 250,
      source: 'ADMIN_CONFIGURATION',
      admission: null,
    });
    f.reserve.mockResolvedValue({
      provider: 'openai',
      model,
      modelCapabilities: ['STRUCTURED_OUTPUT', 'IMAGE_INPUT'],
      apiKey: 'synthetic',
      requestCostUsdMicros: 250,
      source: 'ADMIN_CONFIGURATION',
      admission: { id: 'synthetic' },
    });
    f.admit.mockResolvedValue({
      id,
      operationHash: 'a'.repeat(64),
      maxRequestBytes: 16000,
      maxOutputTokens: 2000,
    });
    f.record.mockResolvedValue(undefined);
    f.cost.mockResolvedValue({ reservedCostUsdMicros: 48000n, settledAt: new Date() });
    f.settle.mockResolvedValue(undefined);
    f.save.mockResolvedValue({ id: 'candidate' });
    f.prices.mockReturnValue([
      {
        provider: 'openai',
        model,
        effectiveFrom: '2026-01-01T00:00:00Z',
        inputPriceMicrosPerMillion: 2000000,
        outputPriceMicrosPerMillion: 8000000,
        cachedInputPriceMicrosPerMillion: 200000,
        currency: 'USD',
        pricingVersion: 'synthetic',
      },
    ]);
    f.generate.mockResolvedValue({
      value: proposal,
      measurement,
      requestFinished: true,
    });
  });
  afterEach(() => vi.unstubAllEnvs());
  it('records durable costs and settles Provider reservation before saving the candidate', async () => {
    expect(await prepareLearningLesson(actor, id, 1, id)).toEqual({ id: 'candidate' });
    expect(f.record).toHaveBeenCalledOnce();
    expect(f.reserve).toHaveBeenCalledOnce();
    expect(f.settle).toHaveBeenCalledOnce();
    expect(f.save).toHaveBeenCalledOnce();
    expect(f.record.mock.invocationCallOrder[0]).toBeLessThan(
      f.settle.mock.invocationCallOrder[0]!,
    );
    expect(f.settle.mock.invocationCallOrder[0]).toBeLessThan(f.save.mock.invocationCallOrder[0]!);
  });
  it('uses the existing Google call and cost reservation for structured learning intent', async () => {
    vi.stubEnv('APP_ENV', 'development');
    f.browserMaterials.mockReturnValue(true);
    const previousPolicy = JSON.parse(process.env['PERSONAL_LEARNING_LESSON_ADMISSION']!);
    vi.stubEnv(
      'PERSONAL_LEARNING_LESSON_ADMISSION',
      JSON.stringify({ ...previousPolicy, provider: 'google' }),
    );
    const prices = f.prices() as object[];
    f.prices.mockReturnValue(prices.map((price) => ({ ...price, provider: 'google' })));
    f.reserve.mockResolvedValue({
      provider: 'google',
      model,
      modelCapabilities: ['STRUCTURED_OUTPUT'],
    });
    const generated = await f.generate();
    const intentAnalysis = {
      kind: 'knowledge',
      goal: '作りたいホームページの構成を理解する',
      environment: {
        device: 'PC',
        os: null,
        client: null,
        plan: null,
        language: null,
        experience: null,
        channel: 'unknown',
      },
      prerequisites: [],
      steps: [
        {
          objective: '見出しの役割を説明する',
          service: null,
          feature: null,
          deliverable: null,
          success: { kind: 'manual', expected: '見出しの役割を自分の言葉で説明できる' },
        },
      ],
      questions: [],
    };
    f.generate.mockClear();
    f.generate.mockResolvedValue({
      ...generated,
      value: { ...proposal, intentAnalysis },
      measurement: { ...generated.measurement, provider: 'google' },
    });

    await expect(prepareLearningLesson(actor, id, 1, id)).resolves.toEqual({ id: 'candidate' });
    expect(f.generate).toHaveBeenCalledOnce();
    const { body } = f.generate.mock.calls[0]![0] as { body: string };
    const payload = JSON.parse(body);
    expect(payload.text.format.schema.required).toContain('intentAnalysis');
    expect(f.record).toHaveBeenCalledOnce();
    expect(f.save).toHaveBeenCalledWith(
      expect.objectContaining({
        promptVersion: expect.stringMatching(/-intent-v1-adaptive-practice-v1$/),
        proposal: expect.objectContaining({ intentAnalysis }),
      }),
    );
  });

  it.each([
    {
      role: '営業',
      deviceType: 'PC',
      experienceDescription: '提案後の顧客応対を担当。AIは初めて。',
      source: '物流から回答した出荷可否',
      draft: '先方が希望する納期を確約する',
      decision: '確約せず、回答する日を伝える',
      criterion: '承認された日程だけを確約する',
      format: 'DIALOGUE',
    },
    {
      role: '経理',
      deviceType: 'PC',
      experienceDescription: '消込を担当。AIも照合に使っている。',
      source: '入金明細と2件の請求書',
      draft: '差額の理由を手数料と断定する',
      decision: '差額を記録し、手数料の根拠を確認する',
      criterion: '入金の確認と費目の確定を区別する',
      format: 'SIMULATION',
    },
    {
      role: '飲食店',
      deviceType: 'SMARTPHONE',
      experienceDescription: 'スマートフォンで予約と当日の仕込みを管理。',
      source: '確定予約一覧と追加分の問い合わせ',
      draft: '問い合わせ分をすべて確定数に加える',
      decision: '確定数と追加希望を別々に集計する',
      criterion: '確定分と仮の不足数を区別する',
      format: 'EVIDENCE_COMPARE',
    },
    {
      role: 'AI初心者',
      originalText: 'スマートフォンでChatGPTに質問する基本を覚えたい',
      deviceType: 'SMARTPHONE',
      experienceDescription: 'AIを使うのは初めて。',
      source: '架空の質問と返答の例',
      draft: '返答を確認せずそのまま信じる',
      decision: '質問と返答を読み直して確かめる',
      criterion: '返答を自分で確認する',
      format: 'DIALOGUE',
    },
    {
      role: '営業担当者',
      originalText: 'AIを使って営業資料の下書きを作りたい',
      deviceType: 'PC',
      experienceDescription: 'Windowsで顧客向け提案資料を作っている。',
      source: '架空の顧客要望と下書き',
      draft: '不明な納期を確約する',
      decision: '顧客要望と下書きを照合する',
      criterion: '未確認の納期を断定しない',
      format: 'EVIDENCE_COMPARE',
    },
    {
      role: '事務担当者',
      originalText: 'AIで日常の事務作業を効率化したい',
      deviceType: 'PC',
      experienceDescription: 'Windowsで会議案内を作っている。',
      source: '架空の会議日程と案内文',
      draft: '未確認の会議時刻を送信する',
      decision: '日程表と案内文を照合する',
      criterion: '送信前に会議時刻を確認する',
      format: 'DECISION',
    },
    {
      role: '図書館の案内担当者',
      originalText: '地域の図書館で外国語の利用案内をわかりやすくしたい',
      deviceType: 'PC',
      experienceDescription: '地域の利用案内を作成。翻訳経験は少ない。',
      source: '架空の利用ルールと翻訳案',
      draft: '原文にない貸出条件を追加する',
      decision: '原文と翻訳案を照らし合わせる',
      criterion: '原文にない条件を付け足さない',
      format: 'EVIDENCE_COMPARE',
    },
  ])('passes the $role evidence and saves a validated mock follow-up', async (profile) => {
    const request = {
      id,
      revision: 2,
      originalText: 'originalText' in profile ? profile.originalText : 'AIの下書きを根拠と照合する',
      deviceType: profile.deviceType,
      toolDescription: 'AIチャット',
      experienceDescription: profile.experienceDescription,
      currentPosition: `前回の根拠: ${profile.source}。次の実践形式の参考: 応用`,
      createdAt: '2026-10-13T00:00:00Z',
    };
    const interactiveProposal = validateLearningLessonProposal({
      ...proposal,
      outcome: profile.criterion,
      practice: [profile.decision],
      evidence: [profile.source],
      criteria: [profile.criterion],
      interaction: {
        version: 'LEARNING_INTERACTIVE_V1',
        format: profile.format,
        difficulty: 'CHALLENGE',
        estimatedMinutes: 6,
        title: `${profile.role}の判断練習`,
        objective: profile.criterion,
        scenario: profile.experienceDescription,
        sources: [{ label: '確認する資料', text: profile.source }],
        question: '確認後に取る行動を選ぶ',
        options: [
          { id: 'review', label: profile.decision, feedback: profile.criterion },
          { id: 'assume', label: profile.draft, feedback: '確定情報を見直してください。' },
        ],
        correctOptionId: 'review',
        criterion: profile.criterion,
      },
    });
    f.request.mockResolvedValue(request);
    f.generate.mockResolvedValue({
      value: interactiveProposal,
      measurement,
      requestFinished: true,
    });

    await expect(prepareLearningLesson(actor, id, 2, id)).resolves.toEqual({ id: 'candidate' });
    expect(f.generate).toHaveBeenCalledOnce();
    const call = f.generate.mock.calls[0]?.[0] as { body: string };
    const envelope = JSON.parse(call.body) as { input: { role: string; content: string }[] };
    const learnerInput = envelope.input.find(({ role }) => role === 'user');
    if (!learnerInput) throw new Error('missing learner input');
    const context: unknown = JSON.parse(learnerInput.content);
    expect(context).toMatchObject({
      originalText: request.originalText,
      deviceType: request.deviceType,
      experienceDescription: request.experienceDescription,
      currentPosition: request.currentPosition,
    });
    expect(f.record).toHaveBeenCalledOnce();
    expect(f.save).toHaveBeenCalledWith(
      expect.objectContaining({
        actor,
        request,
        proposal: interactiveProposal,
        usageKey: `personal-learning-operation:${'a'.repeat(64)}`,
      }),
    );
  });

  it('reuses a saved candidate without resolving or calling AI', async () => {
    const saved = { id: 'saved', requestId: id, requestRevision: 1 };
    f.prior.mockResolvedValue(saved);
    expect(await prepareLearningLesson(actor, id, 1, id)).toEqual(saved);
    expect(f.generate).not.toHaveBeenCalled();
    expect(f.resolve).not.toHaveBeenCalled();
  });
  it('denies missing prices before program/provider reservation', async () => {
    f.prices.mockReturnValue([]);
    await expect(prepareLearningLesson(actor, id, 1, id)).rejects.toThrow();
    expect(f.admit).not.toHaveBeenCalled();
    expect(f.reserve).not.toHaveBeenCalled();
  });
  it('opts into interactive output and retries a measured quality failure exactly once', async () => {
    const admission = JSON.parse(process.env['PERSONAL_LEARNING_LESSON_ADMISSION']!) as object;
    vi.stubEnv(
      'PERSONAL_LEARNING_LESSON_ADMISSION',
      JSON.stringify({ ...admission, lessonOutput: 'INTERACTIVE_V1' }),
    );
    f.admit.mockResolvedValueOnce({
      id,
      operationHash: 'f'.repeat(64),
      maxRequestBytes: 16000,
      maxOutputTokens: 2000,
    });
    f.generate.mockResolvedValueOnce({
      value: null,
      requestFinished: true,
      measurement: {
        ...measurement,
        success: false,
        errorCategory: 'INVALID_RESPONSE',
        validationResult: 'FAILED',
      },
    });

    await expect(prepareLearningLesson(actor, id, 1, id)).resolves.toEqual({ id: 'candidate' });
    expect(f.admit).toHaveBeenNthCalledWith(1, expect.objectContaining({ attempt: 1 }));
    expect(f.admit).toHaveBeenNthCalledWith(2, expect.objectContaining({ attempt: 2 }));
    expect(f.record).toHaveBeenCalledTimes(2);
    expect(f.settle).toHaveBeenCalledTimes(2);
    expect(f.generate).toHaveBeenCalledTimes(2);
    expect(f.generate).toHaveBeenCalledWith(expect.objectContaining({ interactiveOutput: true }));
    expect(f.save).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        usageKey: `personal-learning-operation:${'a'.repeat(64)}`,
        promptVersion: expect.stringMatching(/-interactive-v1$/),
      }),
    );
  });

  it('stops after two failed outputs and never saves a candidate', async () => {
    const admission = JSON.parse(process.env['PERSONAL_LEARNING_LESSON_ADMISSION']!) as object;
    vi.stubEnv(
      'PERSONAL_LEARNING_LESSON_ADMISSION',
      JSON.stringify({ ...admission, lessonOutput: 'INTERACTIVE_V1' }),
    );
    f.generate.mockResolvedValue({
      value: null,
      requestFinished: true,
      measurement: {
        ...measurement,
        success: false,
        errorCategory: 'INVALID_RESPONSE',
        validationResult: 'FAILED',
      },
    });
    await expect(prepareLearningLesson(actor, id, 1, id)).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
    });
    expect(f.generate).toHaveBeenCalledTimes(2);
    expect(f.record).toHaveBeenCalledTimes(2);
    expect(f.save).not.toHaveBeenCalled();
  });

  it('retains the measured cost and leaves no candidate when quality validation fails', async () => {
    const failure = {
      ...measurement,
      success: false,
      errorCategory: 'INVALID_RESPONSE',
      validationResult: 'FAILED',
    };
    f.generate.mockResolvedValue({ value: null, measurement: failure, requestFinished: true });

    await expect(prepareLearningLesson(actor, id, 1, id)).rejects.toMatchObject({
      code: 'AI_PROVIDER_UNAVAILABLE',
    });
    expect(f.record).toHaveBeenCalledWith(
      expect.objectContaining({ measurement: failure, requestFinished: true }),
    );
    expect(f.settle).toHaveBeenCalledOnce();
    expect(f.generate).toHaveBeenCalledOnce();
    expect(f.save).not.toHaveBeenCalled();
  });

  it('never saves output after cost recording fails and retains Provider reservation', async () => {
    f.record.mockRejectedValue(new Error('synthetic persistence failure'));
    f.cost.mockResolvedValue({ reservedCostUsdMicros: 48000n, settledAt: null });
    await expect(prepareLearningLesson(actor, id, 1, id)).rejects.toThrow();
    expect(f.save).not.toHaveBeenCalled();
    expect(f.settle).not.toHaveBeenCalled();
  });
});
