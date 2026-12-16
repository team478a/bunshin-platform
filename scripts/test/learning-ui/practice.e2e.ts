import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { interactivePracticeFixture, practiceFixture } from './practice-fixture';
import { lessonCandidate, lessonWish } from './lesson-fixture';

test('the full learner page includes the quiz in the submission and opens guided review', async ({
  app,
  browser,
  screen,
}) => {
  const calls: Record<string, unknown>[] = [];
  await browser.route('**/api/synthetic/practice', async (route) => {
    const body = JSON.parse(route.request.postData ?? '{}') as Record<string, unknown>;
    calls.push(body);
    await route.fulfill({
      json: {
        data: {
          allowed: true,
          current: {
            ...interactivePracticeFixture,
            submissions: [
              {
                answerId: '99999999-9999-4999-8999-999999999999',
                revision: 1,
                kind: 'TEXT',
                content: '営業時間表を確認しました',
                quizOptionId: 'correct',
                status: 'READY',
                review: {
                  state: 'FOLLOW_UP',
                  observed: ['営業時間表を確認した'],
                  notEstablished: ['別の案内でも照合できる'],
                  feedback: 'もう一例を確認しましょう。',
                  nextAction: '営業時間表をもう一度確認します。',
                },
                createdAt: lessonWish.createdAt,
              },
            ],
          },
        },
      },
    });
  });
  await app.open('/?practice&resume&interactive');
  await screen.getByRole('button', '9時').tap();
  await expect(screen.getByText('営業時間表をもう一度確認します。')).toBeVisible();
  await screen.getByRole('button', 'もう一度試す').tap();
  await screen.getByRole('button', '10時').tap();
  await expect(screen.getByText('この練習の判断は合っています。')).toBeVisible();
  expect(calls).toHaveLength(0);
  await expect(screen.getByRole('button', '次の実践を提案してもらう')).toHaveCount(0);
  await screen.getByLabel('できたこと、または確認してほしい内容').fill('営業時間表を確認しました');
  await screen.getByRole('button', '提出して今回の基準を確認').tap();
  await expect(screen.getByRole('heading', '復習：お店の案内を確認する')).toBeVisible();
  await screen.getByRole('button', 'もう一度試す').tap();
  await expect(screen.getByText('営業時間表を見てください。')).toBeVisible();
  await expect(screen.getByRole('button', '次の実践を提案してもらう')).toHaveCount(0);
  await expect(screen.getByRole('button', '10時')).toBeEnabled();
  await screen.getByRole('button', '9時').tap();
  await expect(screen.getByText('解説を読んで、もう一度試せます。')).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({
    action: 'EVIDENCE',
    assignmentId: interactivePracticeFixture.assignmentId,
    candidateId: interactivePracticeFixture.candidate.id,
    content: '営業時間表を確認しました',
    quizOptionId: 'correct',
  });
});
test('confirmed material starts once and records short self report on smartphone', async ({
  app,
  browser,
  screen,
}) => {
  const calls: Record<string, unknown>[] = [];
  await browser.route('**/api/synthetic/practice', async (route) => {
    const body = JSON.parse(route.request.postData ?? '{}') as Record<string, unknown>;
    calls.push(body);
    await route.fulfill({
      json: {
        data: {
          ...practiceFixture,
          note:
            body.action === 'NOTE'
              ? {
                  revision: 1,
                  text: '画面が違う',
                  reportedAt: lessonWish.createdAt,
                  evidenceLevel: 'SELF_REPORT',
                }
              : null,
        },
      },
    });
  });
  await app.open('/?practice');
  await screen.getByRole('button', '希望と教材を確認して実践を始める').tap();
  await expect(screen.getByText('紹介ページの見出しを自分で直せる')).toBeVisible();
  await screen.getByLabel('進めたこと・止まったこと（短く）').fill('画面が違う');
  await screen.getByRole('button', '途中の記録を保存').tap();
  await expect(
    screen.getByText('本人の報告です。提出物による達成確認・独力再現の確認ではありません。'),
  ).toBeVisible();
  expect(calls.map((x) => x.action)).toEqual(['START', 'NOTE']);
  expect(calls[0]).toEqual({
    action: 'START',
    requestId: lessonWish.id,
    requestRevision: 1,
    candidateId: practiceFixture.candidate.id,
  });
  expect(calls[1]).toMatchObject({
    assignmentId: practiceFixture.assignmentId,
    expectedRevision: 0,
    text: '画面が違う',
  });
  expect(calls[1]).not.toHaveProperty('evaluation');
});
test('saving another wish never replaces executing material or work note', async ({
  app,
  browser,
  screen,
}) => {
  await browser.route('**/api/synthetic/wish', async (route) => {
    await route.fulfill({
      json: {
        data: {
          ...lessonWish,
          id: '66666666-6666-4666-8666-666666666666',
          revision: 2,
          originalText: 'AIで発表の練習をしたい',
        },
      },
    });
  });
  await app.open('/?practice&resume');
  await screen.getByLabel('実現したいこと').fill('AIで発表の練習をしたい');
  await screen.getByRole('button', '希望を保存').tap();
  await expect(screen.getByText('前回保存した希望（版 2）：AIで発表の練習をしたい')).toBeVisible();
  await expect(screen.getByText('紹介ページの見出しを自分で直せる')).toBeVisible();
  await expect(screen.getByLabel('進めたこと・止まったこと（短く）')).toHaveValue(
    '見出しで止まった',
  );
});
test('revisit retains material and note without regeneration or write', async ({
  app,
  browser,
  screen,
}) => {
  let calls = 0;
  await browser.route('**/api/synthetic/**', async (route) => {
    calls++;
    await route.abort();
  });
  await app.open('/?practice&resume');
  await browser.reload();
  await expect(screen.getByText('紹介ページの見出しを自分で直せる')).toBeVisible();
  await expect(screen.getByLabel('進めたこと・止まったこと（短く）')).toHaveValue(
    '見出しで止まった',
  );
  expect(calls).toBe(0);
});
test('policy stop preserves readable material but disables writes', async ({ app, screen }) => {
  await app.open('/?practice&resume&stopped');
  await expect(screen.getByText('紹介ページの見出しを自分で直せる')).toBeVisible();
  await expect(screen.getByRole('button', '途中の記録を保存')).toBeDisabled();
  await expect(
    screen.getByText('現在は実践の保存を停止しています。保存済みの内容は確認できます。'),
  ).toBeVisible();
});
test('editing a new wish cannot start material for a different displayed wish', async ({
  app,
  screen,
}) => {
  await app.open('/?practice');
  await expect(screen.getByRole('button', '希望と教材を確認して実践を始める')).toBeVisible();
  await screen.getByLabel('実現したいこと').fill('AIで発表の練習をしたい');
  await expect(screen.getByRole('button', '希望と教材を確認して実践を始める')).not.toBeVisible();
  await screen.getByLabel('実現したいこと').fill(lessonWish.originalText);
  await expect(screen.getByRole('button', '希望と教材を確認して実践を始める')).toBeVisible();
});

test('submits typed evidence and shows scoped review without claiming mastery', async ({
  app,
  browser,
  screen,
}) => {
  let submitted: Record<string, unknown> | null = null;
  await browser.route('**/api/synthetic/practice', async (route) => {
    submitted = JSON.parse(route.request.postData ?? '{}') as Record<string, unknown>;
    await route.fulfill({
      json: {
        data: {
          allowed: true,
          current: {
            ...practiceFixture,
            submissions: [
              {
                answerId: '99999999-9999-4999-8999-999999999999',
                revision: 1,
                kind: 'TEXT',
                content: '見出しを修正した結果です',
                status: 'READY',
                review: {
                  state: 'FOLLOW_UP',
                  observed: ['見出しの修正結果が提出された'],
                  notEstablished: ['別の文章でも本人が一人で直せること'],
                  feedback: '今回の結果は確認できました。もう一例あると判断しやすくなります。',
                  nextAction: '別の見出しを一か所、自分で直してみてください。',
                },
                createdAt: lessonWish.createdAt,
              },
            ],
          },
        },
      },
    });
  });
  await app.open('/?practice&resume');
  await screen.getByLabel('提出内容の種類').selectOption({ value: 'TEXT' });
  await screen.getByLabel('できたこと、または確認してほしい内容').fill('見出しを修正した結果です');
  await screen.getByRole('button', '提出して今回の基準を確認').tap();
  await expect(screen.getByText('追加の確認が必要です。')).toBeVisible();
  await expect(screen.getByRole('button', '次の実践を提案してもらう')).toHaveCount(0);
  await expect(
    screen.getByText('提出文で確認できた点：見出しの修正結果が提出された'),
  ).toBeVisible();
  await expect(screen.getByText(/独力で別の実践ができることは別に扱います/)).toBeVisible();
  expect(submitted).toMatchObject({
    action: 'EVIDENCE',
    assignmentId: practiceFixture.assignmentId,
    candidateId: practiceFixture.candidate.id,
    materialVersion: 1,
    expectedRevision: 0,
    kind: 'TEXT',
    content: '見出しを修正した結果です',
  });
  expect(submitted).toHaveProperty('idempotencyKey');
});

test('a verified practice can clarify, confirm and start the next task', async ({
  app,
  browser,
  screen,
}) => {
  const calls: Record<string, unknown>[] = [];
  const nextCandidate = {
    ...lessonCandidate,
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    requestRevision: 2,
    confirmedAt: null,
    proposal: {
      ...lessonCandidate.proposal,
      outcome: '見出しの順番を自分で比べられる',
      practice: ['二つの見出し順を比べて本人が選ぶ'],
    },
  };
  const question = '別の練習用シートは用意できますか？';
  const clarificationCandidate = {
    ...nextCandidate,
    id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    requestRevision: 2,
    proposal: {
      status: 'NEEDS_CONTEXT',
      reason: '練習環境を確認する',
      questions: [question],
      outcome: '',
      explanation: '',
      example: '',
      practice: [],
      evidence: [],
      criteria: [],
    },
  };
  const verifiedPractice = {
    ...practiceFixture,
    submissions: [
      {
        answerId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        revision: 1,
        kind: 'TEXT' as const,
        content: '見出しを直した結果',
        status: 'READY' as const,
        review: {
          state: 'CURRENT_STEP_EVIDENCE' as const,
          observed: ['提出文で変更を確認'],
          notEstablished: ['別課題での再現'],
          feedback: '今回の基準に沿う提出がありました。',
          nextAction: '見出しの順序を比べてください。',
        },
        createdAt: lessonWish.createdAt,
      },
    ],
  };
  await browser.route('**/api/synthetic/practice', async (route) => {
    const body = JSON.parse(route.request.postData ?? '{}') as Record<string, unknown>;
    calls.push(body);
    const confirmed = body.action === 'NEXT_CONFIRM';
    if (body.action === 'START') {
      await route.fulfill({
        json: {
          data: {
            ...practiceFixture,
            assignmentId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            planRevision: 2,
            candidate: { ...nextCandidate, confirmedAt: lessonWish.createdAt },
          },
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        data: {
          allowed: true,
          current: {
            ...verifiedPractice,
            nextCandidate: {
              ...(calls.length === 1 ? clarificationCandidate : nextCandidate),
              ...(confirmed ? { confirmedAt: lessonWish.createdAt } : {}),
            },
          },
        },
      },
    });
  });
  await app.open('/?practice&resume&verified');
  await screen.getByRole('button', '次の実践を提案してもらう').tap();
  await expect(screen.getByText(question)).toBeVisible();
  await expect(screen.getByRole('button', 'この次の課題を始める')).toHaveCount(0);
  const answer = '別シートを用意できます。';
  await screen.getByRole('textbox', '次の課題への追加質問').fill(answer);
  await screen.getByRole('button', '回答して次の課題案を作る').tap();
  await expect(screen.getByText('見出しの順番を自分で比べられる')).toBeVisible();
  await expect(screen.getByRole('button', 'この次の課題を始める')).toHaveCount(0);
  await screen.getByRole('button', 'この次の課題案を確認').tap();
  await screen.getByRole('button', 'この次の課題を始める').tap();
  await expect(screen.getByText('二つの見出し順を比べて本人が選ぶ')).toBeVisible();
  await expect(screen.getByText(/現在は実践の保存を停止しています/)).toHaveCount(0);
  expect(calls.map((call) => call.action)).toEqual([
    'NEXT_PROPOSAL',
    'NEXT_PROPOSAL',
    'NEXT_CONFIRM',
    'START',
  ]);
  expect(calls[1]).toMatchObject({
    assignmentId: practiceFixture.assignmentId,
    clarification: { candidateId: clarificationCandidate.id, answer },
  });
  expect(calls[3]).toMatchObject({
    requestId: nextCandidate.requestId,
    requestRevision: nextCandidate.requestRevision,
    candidateId: nextCandidate.id,
    previousAssignmentId: practiceFixture.assignmentId,
  });
});

test('Manaberu opens the first practice in two actions and saves a separate draft', async ({
  app,
  browser,
  screen,
}) => {
  const calls: string[] = [];
  let mutatingRequests = 0;
  const originalText = '営業週報をまとめたい';
  const draft = '今週の商談を要点でまとめ直した';
  await browser.route('**/api/synthetic/simple-*', async (route) => {
    const body = JSON.parse(route.request.postData ?? '{}') as {
      action?: string;
      content?: { originalText: string };
      text?: string;
    };
    mutatingRequests++;
    const action = body.action ?? 'SAVE';
    calls.push(action);
    if (action === 'SAVE') {
      expect(body.content?.originalText).toBe(originalText);
      await route.fulfill({
        json: { data: { ...lessonWish, originalText, deviceType: null, toolDescription: null } },
      });
    } else if (action === 'GENERATE' || action === 'CONFIRM') {
      await route.fulfill({
        json: {
          data: {
            ...lessonCandidate,
            originalText,
            confirmedAt: action === 'CONFIRM' ? lessonWish.createdAt : null,
          },
        },
      });
    } else if (action === 'DRAFT') {
      expect(body.text).toBe(draft);
      await route.fulfill({
        json: { data: { ...practiceFixture, note: { ...practiceFixture.note, text: draft } } },
      });
    } else {
      await route.fulfill({ json: { data: { ...practiceFixture, note: null } } });
    }
  });
  await app.open('/?simple-start');
  await expect(screen.getByRole('heading', 'AIで何ができるようになりたいですか？')).toBeVisible();
  await screen.getByLabel('実現したいこと').fill(originalText);
  await screen.getByRole('button', '最初の練習を見る').tap();
  await expect(screen.getByRole('button', 'この練習を始める')).toBeVisible();
  await screen.getByRole('button', 'この練習を始める').tap();
  await screen.getByLabel('練習の下書き').fill(draft);
  await expect(screen.getByRole('button', 'フィードバックを見る')).toBeEnabled();
  await screen.getByRole('button', '下書きを保存').tap();
  await expect(screen.getByRole('status', '実践の状態')).toContainText('下書きを保存しました');
  expect(mutatingRequests).toBe(5);
  expect(calls).toEqual(['SAVE', 'GENERATE', 'CONFIRM', 'START', 'DRAFT']);
});

test('Manaberu resumes the saved draft without any mutation', async ({ app, screen }) => {
  await app.open('/?simple-start&resume#practice-record');
  const draft = screen.getByLabel('練習の下書き');
  await expect(draft).toHaveValue(practiceFixture.note.text);
  const unsaved = '講師への相談を見送っても残したい下書き';
  await draft.fill(unsaved);
  await app.open('/?learning-request');
  await app.open('/?simple-start&resume#practice-record');
  await expect(draft).toHaveValue(unsaved);
  await expect(screen.getByRole('button', 'フィードバックを見る')).toBeEnabled();
});

test('Manaberu submits a corrected quiz choice with the same practice text', async ({
  app,
  browser,
  screen,
}) => {
  const calls: (Record<string, unknown> & { quizOptionId: string })[] = [];
  const content = '営業時間表には開店10時と書いてありました';
  await browser.route('**/api/synthetic/simple-practice', async (route) => {
    const body = JSON.parse(route.request.postData ?? '{}') as Record<string, unknown>;
    if (body.action !== 'EVIDENCE') {
      await route.fulfill({
        json: { data: { allowed: true, current: interactivePracticeFixture } },
      });
      return;
    }
    if (typeof body.quizOptionId !== 'string') throw new Error('Quiz selection was not submitted');
    calls.push({ ...body, quizOptionId: body.quizOptionId });
    await route.fulfill({
      json: {
        data: {
          allowed: true,
          current: {
            ...interactivePracticeFixture,
            submissions: calls.map((call, index) => ({
              answerId: String(index),
              revision: index + 1,
              kind: 'TEXT',
              content,
              quizOptionId: call.quizOptionId,
              status: 'READY',
              review: {
                state: index === 0 ? 'FOLLOW_UP' : 'CURRENT_STEP_EVIDENCE',
                observed: [],
                notEstablished: [],
                feedback: '提出を確認しました。',
                nextAction:
                  index === 0 ? '確認問題をもう一度解きましょう。' : '次の実践へ進めます。',
              },
              createdAt: lessonWish.createdAt,
            })),
          },
        },
      },
    });
  });
  await app.open('/?simple-start&resume&interactive');
  await screen.getByRole('button', '9時').tap();
  await expect(screen.getByText('解説を読んで、もう一度試せます。')).toBeVisible();
  expect(calls).toHaveLength(0);
  await screen.getByLabel('練習の下書き').fill(content);
  const feedback = screen.getByRole('button', 'フィードバックを見る');
  await feedback.tap();
  await expect(screen.getByText('次にすること：確認問題をもう一度解きましょう。')).toBeVisible();
  await expect(feedback).toBeDisabled();
  await screen.getByRole('button', 'もう一度試す').tap();
  await screen.getByRole('button', '10時').tap();
  await feedback.tap();
  await expect(screen.getByRole('button', '次の実践を提案してもらう')).toBeVisible();
  expect(calls).toMatchObject([
    { action: 'EVIDENCE', expectedRevision: 0, content, quizOptionId: 'wrong' },
    { action: 'EVIDENCE', expectedRevision: 1, content, quizOptionId: 'correct' },
  ]);
});
