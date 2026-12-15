type LearningIntent = 'knowledge' | 'research' | 'practice' | 'combined';

export function classifyLearningIntent(text: string): LearningIntent {
  const practice = /操作|手順|入力|クリック|試したい|練習|プレビュー/.test(text);
  const research = /調べ|比較|最新|検索|調査/.test(text);
  const knowledge = /仕組み|理由|とは|基礎/.test(text);
  if (practice && (research || knowledge)) return 'combined';
  if (practice) return 'practice';
  return research ? 'research' : 'knowledge';
}

export function browserLearningDevice(request: {
  originalText: string;
  deviceType: string | null;
}): 'desktop' | 'mobile' | null {
  const text = request.originalText.normalize('NFKC');
  const intent = classifyLearningIntent(text);
  if (
    (intent !== 'practice' && intent !== 'combined') ||
    !/練習用メモ|操作練習.{0,12}メモ/.test(text) ||
    !/プレビュー/.test(text)
  )
    return null;
  if (request.deviceType === 'SMARTPHONE') return 'mobile';
  if (request.deviceType === 'PC' || request.deviceType === 'BOTH') return 'desktop';
  return null;
}

export function learningOperationMaterialDecision(request: {
  originalText: string;
  deviceType: string | null;
  toolDescription?: string | null;
}) {
  const device = browserLearningDevice(request);
  if (device) return { kind: 'fixture' as const, reason: 'matching-fixture' as const, device };

  const goal = request.originalText.normalize('NFKC');
  const tool = request.toolDescription?.normalize('NFKC') ?? '';
  if (
    (request.deviceType === 'PC' || request.deviceType === 'BOTH') &&
    /google\s*(?:スプレッドシート|sheets)/i.test(`${goal} ${tool}`) &&
    /(?:先頭(?:の)?1?行|最上行|(?<!\d)1行目)(?:だけ)?(?:を|の)?(?:画面(?:の)?上部に)?固定/.test(
      goal,
    ) &&
    !/固定(?:の|を)?解除|固定しない/.test(goal)
  )
    return {
      kind: 'illustrated-reference' as const,
      reason: 'external-operation-unverified' as const,
      url: 'https://support.google.com/docs/answer/9060449?hl=ja',
    };
  if (
    /chat\s*gpt/i.test(`${goal} ${tool}`) &&
    /基本|初めて|使い方|操作|質問|会話|チャット/.test(goal)
  ) {
    return {
      kind: 'official-reference' as const,
      reason: 'external-operation-unverified' as const,
      url: 'https://help.openai.com/ja-jp/articles/12677804-what-is-chatgpt-faq',
    };
  }
  return { kind: 'text' as const, reason: 'no-matching-verified-operation' as const };
}
