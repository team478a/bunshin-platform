import { validateLearningInteractiveMaterial } from '@bunshin/application';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LearningInteraction } from '../app/s/[serviceSlug]/programs/[programEnrollmentId]/learning-request/learning-interaction';

const material = validateLearningInteractiveMaterial({
  version: 'LEARNING_INTERACTIVE_V1',
  format: 'DECISION',
  difficulty: 'STANDARD',
  estimatedMinutes: 3,
  title: '確認済みの案内を選ぶ',
  objective: '元資料と照合する',
  scenario: '店頭の予定を案内します',
  sources: [
    { label: '予約票', text: '11時に受取' },
    { label: '下書き', text: '10時に受取' },
  ],
  question: '採用する時刻',
  options: [
    { id: 'a', label: '11時', feedback: '確定時刻と一致' },
    { id: 'b', label: '10時', feedback: '原票を見直す' },
  ],
  correctOptionId: 'a',
  criterion: '確認済みの時刻だけを記載する',
});

describe('structured practice block', () => {
  it.each([
    ['DECISION', '<ul'],
    ['EVIDENCE_COMPARE', '<dl'],
    ['DIALOGUE', '<blockquote'],
    ['TIMELINE', '<ol'],
    ['SIMULATION', '<dl'],
  ] as const)('renders %s without revealing feedback before a choice', (format, tag) => {
    const html = renderToStaticMarkup(<LearningInteraction material={{ ...material, format }} />);
    expect(html).toContain(tag);
    expect(html).toContain('採用する時刻');
    expect(html).toContain('type="button"');
    expect(html).not.toContain('確定時刻と一致');
  });

  it('presents the stored material in a shorter guided review without preselecting an answer', () => {
    const html = renderToStaticMarkup(
      <LearningInteraction
        material={{ ...material, hint: '予約票に確定した時刻を探す' }}
        guidedReview
      />,
    );
    expect(html).toContain('復習：確認済みの案内を選ぶ');
    expect(html).toMatch(/約.*2.*分/);
    expect(html).toContain('<dl');
    expect(html).toContain('<details open="">');
    expect(html).toContain('予約票に確定した時刻を探す');
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).not.toContain('確定時刻と一致');
  });
});
