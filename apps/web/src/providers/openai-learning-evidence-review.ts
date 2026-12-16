import 'server-only';
import {
  validatePersonalLearningEvidenceReview,
  type PersonalLearningEvidenceReview,
  type PersonalLearningEvidenceKind,
  type PersonalLearningQuizEvidence,
  type AiModelCapability,
} from '@bunshin/application';
import { serializeOpenAiTaskRequest } from '../ai/openai-task-compatibility';
import { generateLearningStructured } from './openai-learning-lesson';
import type { PersonalLearningOfferPolicy } from '@bunshin/capability-training';
import { personalLearningOfferPromptPolicy } from './personal-learning-offer-policy';

interface LessonMaterial {
  originalWish: string;
  outcome: string;
  criteria: string[];
  practice?: string[];
  quiz?: PersonalLearningQuizEvidence | null;
}

interface ProviderReview {
  matched: {
    criterionIndex: number;
    state: 'SEEN_IN_TEXT' | 'SEEN_IN_QUIZ' | 'NOT_SHOWN' | 'UNCLEAR';
    evidence: string;
  }[];
  feedback: string;
  nextAction: string;
}

function normalizeExcerpt(text: string): string {
  return text.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

function validateProviderReview(
  value: unknown,
  material: LessonMaterial,
  kind: PersonalLearningEvidenceKind,
  content: string,
  offerPolicy: PersonalLearningOfferPolicy,
): PersonalLearningEvidenceReview {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('invalid review');
  const v = value as Record<string, unknown>;
  if (
    Object.keys(v).length !== 3 ||
    !Array.isArray(v.matched) ||
    v.matched.length > material.criteria.length ||
    typeof v.feedback !== 'string' ||
    !v.feedback.trim() ||
    v.feedback.length > 500 ||
    typeof v.nextAction !== 'string' ||
    !v.nextAction.trim() ||
    v.nextAction.length > 500
  )
    throw new Error('invalid review');
  const matched = v.matched as unknown as ProviderReview['matched'];
  const indices = new Set<number>();
  for (const item of matched) {
    if (
      !item ||
      typeof item !== 'object' ||
      !Number.isInteger(item.criterionIndex) ||
      item.criterionIndex < 0 ||
      item.criterionIndex >= material.criteria.length ||
      indices.has(item.criterionIndex) ||
      !['SEEN_IN_TEXT', 'SEEN_IN_QUIZ', 'NOT_SHOWN', 'UNCLEAR'].includes(item.state) ||
      typeof item.evidence !== 'string' ||
      item.evidence.length > 240
    )
      throw new Error('invalid review');
    indices.add(item.criterionIndex);
  }
  const quizMatch = matched.filter((item) => item.state === 'SEEN_IN_QUIZ');
  const quizCriterionIndex =
    material.quiz?.correct &&
    quizMatch.length === 1 &&
    quizMatch[0]?.evidence === material.quiz.selectedAnswer
      ? quizMatch[0].criterionIndex
      : undefined;
  const normalize = offerPolicy === 'AI_SKILL_V1' ? normalizeExcerpt : (text: string) => text;
  const submittedText = normalize(content);
  const seen =
    kind === 'TEXT'
      ? matched
          .filter((item) => {
            if (item.criterionIndex === quizCriterionIndex) return true;
            if (item.state !== 'SEEN_IN_TEXT') return false;
            const excerpt = normalize(item.evidence);
            return excerpt.trim().length > 0 && submittedText.includes(excerpt);
          })
          .map((item) => material.criteria[item.criterionIndex]!)
      : [];
  const notEstablished =
    kind === 'SELF_REPORT'
      ? ['本人の報告として記録。提出物による確認はしていません。', ...material.criteria]
      : material.criteria.filter((_, index) => !seen.includes(material.criteria[index]!));
  const review: PersonalLearningEvidenceReview = {
    state:
      kind === 'SELF_REPORT'
        ? 'SELF_REPORT_ONLY'
        : seen.length === material.criteria.length
          ? 'CURRENT_STEP_EVIDENCE'
          : 'FOLLOW_UP',
    observed: seen,
    notEstablished: notEstablished.slice(0, 8),
    feedback: v.feedback,
    nextAction: v.nextAction,
  };
  if (!validatePersonalLearningEvidenceReview(review)) throw new Error('invalid review');
  return review;
}

export function learningEvidenceReviewBody(input: {
  material: LessonMaterial;
  kind: PersonalLearningEvidenceKind;
  content: string;
  model: string;
  maxRequestBytes: number;
  maxOutputTokens: number;
  offerPolicy?: PersonalLearningOfferPolicy;
}) {
  const transcriptInstructions =
    input.kind === 'TEXT'
      ? ' 各評価基準に対してmatchedを一つずつ返す。' +
        '提出に実際の発言本文が発言者ごとに順に貼られているときは、会話記録として扱う。' +
        '元の質問、回答、続く質問が読めるなら、質問の内容、会話内の順序、回答を踏まえた追加質問を、それぞれ根拠が見える範囲でSEEN_IN_TEXTにする。' +
        '課題文に「送る」「同じチャット」とあっても、今回の学習の根拠としては提出された記録に見える送受信の順序を確認すればよい。' +
        'サービス側での実送信、画面操作、本人の独力再現を別途確認したとは述べない。会話本文がある場合に同じ箇所の再提出やスクリーンショットを求めない。' +
        '「送った」「同じチャットで質問した」という報告だけで発言本文がない場合は、会話の根拠にしない。' +
        '各基準のevidenceには連続した短い原文を一つ引用し、離れた箇所の連結、三点リーダー、引用符の追加はしない。'
      : '';
  const quizInstructions =
    input.material.quiz === undefined
      ? ''
      : ' quizはこの教材の保存済み設問に対するシステム判定です。nullは未回答、correctがfalseなら不正解です。提出文にクイズに正解したという記述があっても、クイズの正誤はquizだけを根拠にしてください。correctがtrueなら、設問と判定基準だけで全体を確認できる評価項目一つに限りSEEN_IN_QUIZを使い、evidenceはselectedAnswerをそのまま引用してください。設問・選択・正解表示を写した画像を求める既存の評価項目では、システム判定が対象の設問を確認できれば画像の代わりに使ってください。外部サービスでの実践結果は別の項目として、提出文の実例・抜粋だけで確認してください。クイズの判定で外部操作や独力再現を認定しないでください。クイズの回答が必要なら学習画面で解答し、同じ提出文と一緒に送るよう案内してください。';
  const requestBody = (material: LessonMaterial) =>
    serializeOpenAiTaskRequest('TRAINING_ASSESSMENT', {
      model: input.model,
      store: false,
      max_output_tokens: input.maxOutputTokens,
      input: [
        {
          role: 'system',
          content:
            personalLearningOfferPromptPolicy(input.offerPolicy).evidenceReviewInstructions +
            (input.offerPolicy === 'SIDE_HUSTLE_V1'
              ? ''
              : ' matchedの確認済み項目には、基準に対応する短い原文を正確に引用する。feedbackは提出の具体的な箇所を指し、次の行動を選んだ理由を一文で伝える。本人申告や判断材料が不足する場合は確認できる一箇所の提出を促す。一部だけ確認できた場合は、同じ課題の未確認箇所を一つ選び、試せるヒントを添える。全基準の証拠がある場合は、条件を一つ変えて手がかりを減らす次の練習を短く示す。この提出欄には画像やファイルを添付できないので、必要な証拠は貼り付けられる原文の抜粋など、提出欄で受け取れる形で案内する。' +
                transcriptInstructions +
                quizInstructions),
        },
        {
          role: 'user',
          content: JSON.stringify({
            ...material,
            evidenceKind: input.kind,
            submission: input.content,
          }),
        },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'personal_learning_evidence_review',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              matched: {
                type: 'array',
                maxItems: input.material.criteria.length,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    criterionIndex: {
                      type: 'integer',
                      minimum: 0,
                      maximum: Math.max(0, input.material.criteria.length - 1),
                    },
                    state: {
                      type: 'string',
                      enum: [
                        'SEEN_IN_TEXT',
                        ...(material.quiz?.correct && input.kind === 'TEXT'
                          ? ['SEEN_IN_QUIZ']
                          : []),
                        'NOT_SHOWN',
                        'UNCLEAR',
                      ],
                    },
                    evidence: { type: 'string' },
                  },
                  required: ['criterionIndex', 'state', 'evidence'],
                },
              },
              feedback: { type: 'string' },
              nextAction: { type: 'string' },
            },
            required: ['matched', 'feedback', 'nextAction'],
          },
        },
      },
    });
  let body = requestBody(input.material);
  if (input.material.practice && Buffer.byteLength(body, 'utf8') > input.maxRequestBytes) {
    const { originalWish, outcome, criteria, quiz } = input.material;
    body = requestBody({
      originalWish,
      outcome,
      criteria,
      ...(quiz === undefined ? {} : { quiz }),
    });
  }
  if (Buffer.byteLength(body, 'utf8') > input.maxRequestBytes)
    throw new Error('evidence review request limit exceeded');
  return body;
}

export function generateLearningEvidenceReview(options: {
  apiKey: string;
  model: string;
  body: string;
  material: LessonMaterial;
  kind: PersonalLearningEvidenceKind;
  content: string;
  offerPolicy?: PersonalLearningOfferPolicy;
  provider?: 'openai' | 'google';
  modelCapabilities: readonly AiModelCapability[];
  fetch?: typeof fetch;
}) {
  return generateLearningStructured<PersonalLearningEvidenceReview>({
    ...options,
    validate: (value) =>
      validateProviderReview(
        value,
        options.material,
        options.kind,
        options.content,
        options.offerPolicy ?? 'AI_SKILL_V1',
      ),
  });
}
