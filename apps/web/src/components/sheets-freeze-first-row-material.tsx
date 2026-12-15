import styles from './browser-material.module.css';

const images = [
  { file: 'before', caption: '固定前', alt: '下にスクロールすると1行目の見出しが消える' },
  { file: 'after', caption: '固定後', alt: '下にスクロールしても1行目の見出しが上に残る' },
] as const;

export function SheetsFreezeFirstRowMaterial({ sourceUrl }: { sourceUrl: string }) {
  return (
    <section className={styles.step} aria-labelledby="sheets-freeze-title">
      <h2 id="sheets-freeze-title">Google スプレッドシートで先頭行を固定する</h2>
      <p>パソコン向け。画像は操作結果の模式図です。</p>
      <ol>
        <li>練習用のシートで1行目の行番号を選びます。</li>
        <li>［表示］→［固定］を開き、固定する行数を1行にします。</li>
        <li>下へスクロールし、見出しが画面の上部に残ることを確かめます。</li>
      </ol>
      <div className={styles.images}>
        {images.map(({ file, caption, alt }) => {
          const src = `/learning-materials/sheets-freeze-first-row/${file}.png`;
          return (
            <figure key={file}>
              <a href={src} target="_blank" rel="noopener noreferrer">
                <img src={src} width={820} height={364} alt={alt} />
              </a>
              <figcaption>{caption}の模式図 · 画像を開いて拡大</figcaption>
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
