import styles from './browser-material.module.css';

const images = [
  { file: 'before', caption: '固定前', alt: '下にスクロールすると1行目の見出しが消える' },
  { file: 'after', caption: '固定後', alt: '下にスクロールしても1行目の見出しが上に残る' },
] as const;

export function SheetsFreezeFirstRowMaterial({ sourceUrl }: { sourceUrl: string }) {
  return (
    <section className={styles.step} aria-labelledby="sheets-freeze-title">
      <h2 id="sheets-freeze-title">Google スプレッドシートで先頭行を固定する</h2>
      <p>パソコン向け。架空の案件一覧を使い、実際の画面で操作を確認しました（2026年12月15日）。</p>
      <ol>
        <li>練習用のシートを開きます。</li>
        <li>［表示］→［固定］→［1 行］を選びます。</li>
        <li>下へスクロールし、見出しが画面の上部に残ることを確かめます。</li>
      </ol>
      <div className={styles.images}>
        {images.map(({ file, caption, alt }) => {
          const src = `/learning-materials/sheets-freeze-first-row/${file}.jpg`;
          return (
            <figure key={file}>
              <a href={src} target="_blank" rel="noopener noreferrer">
                <img src={src} width={349} height={186} alt={alt} />
              </a>
              <figcaption>{caption}の画面 · 画像を開く</figcaption>
            </figure>
          );
        })}
      </div>
      <p>練習用の一覧で先頭行を固定し、下の行だけがスクロールすることを確認してください。</p>
      <details>
        <summary>見出しの直下の行まで固定されたら？</summary>
        <p>［表示］→［固定］で固定する行数を1行に変更します。</p>
      </details>
      <a href={sourceUrl}>Google公式の操作手順</a>
    </section>
  );
}
