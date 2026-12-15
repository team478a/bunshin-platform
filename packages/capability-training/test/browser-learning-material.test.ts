import { describe, expect, it } from 'vitest';
import {
  browserLearningDevice,
  classifyLearningIntent,
  learningOperationMaterialDecision,
} from '../src/browser-learning-material';

describe('browser learning materials', () => {
  it.each([
    ['生成AIとはどんな仕組み？', 'knowledge'],
    ['最新ツールを比較したい', 'research'],
    ['練習用メモをプレビューしたい', 'practice'],
    ['練習用メモをプレビューする手順と仕組みを知りたい', 'combined'],
  ])('classifies %s', (text, intent) => expect(classifyLearningIntent(text)).toBe(intent));

  it('limits automation to the built-in exercise and the declared browser device', () => {
    const originalText = '練習用メモをプレビューしたい';
    expect(browserLearningDevice({ originalText, deviceType: 'SMARTPHONE' })).toBe('mobile');
    expect(browserLearningDevice({ originalText, deviceType: 'PC' })).toBe('desktop');
    expect(browserLearningDevice({ originalText, deviceType: null })).toBeNull();
    expect(browserLearningDevice({ originalText: 'Canvaの操作手順', deviceType: 'PC' })).toBeNull();
  });

  it('selects the illustrated official reference only for freezing the first row on a known PC', () => {
    const wish = { originalText: 'Googleスプレッドシートで先頭行を固定したい', deviceType: 'PC' };
    expect(learningOperationMaterialDecision(wish)).toEqual({
      kind: 'illustrated-reference',
      reason: 'external-operation-unverified',
      url: 'https://support.google.com/docs/answer/9060449?hl=ja',
    });
    expect(
      learningOperationMaterialDecision({
        originalText: '1行目を固定する操作',
        toolDescription: 'Google Sheets',
        deviceType: 'BOTH',
      }).kind,
    ).toBe('illustrated-reference');
    expect(learningOperationMaterialDecision({ ...wish, deviceType: 'SMARTPHONE' }).kind).toBe(
      'text',
    );
    expect(learningOperationMaterialDecision({ ...wish, deviceType: null }).kind).toBe('text');
    expect(
      learningOperationMaterialDecision({
        ...wish,
        originalText: 'Google Sheetsで11行目を固定する',
      }).kind,
    ).toBe('text');
    expect(
      learningOperationMaterialDecision({
        ...wish,
        originalText: 'Googleスプレッドシートで先頭行の固定を解除する',
      }).kind,
    ).toBe('text');
  });
});
