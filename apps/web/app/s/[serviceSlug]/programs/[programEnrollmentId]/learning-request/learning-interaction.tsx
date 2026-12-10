'use client';

import {
  evaluateLearningInteractiveChoice,
  type LearningInteractiveMaterial,
} from '@bunshin/application';
import { useState } from 'react';
import styles from '../../../../../../src/components/manaberu-learner.module.css';

function LearningSources({
  format,
  sources,
}: Pick<LearningInteractiveMaterial, 'format' | 'sources'>) {
  if (format === 'EVIDENCE_COMPARE' || format === 'SIMULATION') {
    return (
      <dl className={styles.interactionEvidence}>
        {sources.map(({ label, text }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    );
  }
  if (format === 'DIALOGUE') {
    return (
      <div className={styles.interactionEvidence}>
        {sources.map(({ label, text }) => (
          <figure key={label}>
            <figcaption>{label}</figcaption>
            <blockquote>{text}</blockquote>
          </figure>
        ))}
      </div>
    );
  }
  const List = format === 'TIMELINE' ? 'ol' : 'ul';
  return (
    <List className={styles.interactionEvidence}>
      {sources.map(({ label, text }) => (
        <li key={label}>
          <strong>{label}</strong> {text}
        </li>
      ))}
    </List>
  );
}

export function LearningInteraction({ material }: { material: LearningInteractiveMaterial }) {
  const [choice, setChoice] = useState<string | null>(null);
  const result = choice === null ? null : evaluateLearningInteractiveChoice(material, choice);
  return (
    <section className={styles.learningInteraction} aria-label={material.title}>
      <h3>{material.title}</h3>
      <p>約{material.estimatedMinutes}分</p>
      <p>{material.scenario}</p>
      <LearningSources format={material.format} sources={material.sources} />
      <fieldset>
        <legend>{material.question}</legend>
        {material.options.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={choice === id}
            disabled={choice !== null}
            onClick={() => setChoice(id)}
          >
            {label}
          </button>
        ))}
      </fieldset>
      {material.hint && choice === null && (
        <details>
          <summary>ヒントを見る</summary>
          <p>{material.hint}</p>
        </details>
      )}
      {result && (
        <>
          <div role="status">
            <p>
              {result.correct
                ? 'この練習の判断は合っています。'
                : '解説を読んで、もう一度試せます。'}
            </p>
            <p>{result.feedback}</p>
            <p>確認するポイント：{material.criterion}</p>
          </div>
          <button type="button" onClick={() => setChoice(null)}>
            もう一度試す
          </button>
        </>
      )}
    </section>
  );
}
