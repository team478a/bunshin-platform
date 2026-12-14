import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrowserMaterialPrint } from '../src/components/browser-material-print';
import styles from '../src/components/browser-material-print.module.css';

const root = process.env['BUNSHIN_PDF_FIXTURE_ROOT'];

describe('printable captured material', () => {
  it('renders the four existing formats from the same material', async () => {
    const input = root
      ? (JSON.parse(await readFile(join(root, 'pdf-input.json'), 'utf8')) as {
          material: {
            title: string;
            goal: string;
            preparation: string;
            practice: string;
            checkpoint: string;
            verifiedAt: string | null;
            revision: number;
            steps: { ordinal: number; instruction: string }[];
          };
          images: {
            ordinal: number;
            before: string | null;
            after: string | null;
            detail: string | null;
          }[];
        })
      : {
          material: {
            title: '教材',
            goal: '目標',
            preparation: '',
            practice: '実践',
            checkpoint: '確認',
            verifiedAt: null,
            revision: 1,
            steps: [{ ordinal: 1, instruction: '画面を開く' }],
          },
          images: [],
        };
    const material = {
      ...input.material,
      verifiedAt: input.material.verifiedAt ? new Date(input.material.verifiedAt) : null,
    };
    for (const format of ['guide', 'quick', 'compare', 'practice']) {
      const html = renderToStaticMarkup(
        createElement(BrowserMaterialPrint, {
          material,
          device: 'mobile',
          images: input.images.map((image) => ({
            ordinal: image.ordinal,
            before: !!image.before,
            after: !!image.after,
            detail: !!image.detail,
          })),
          imageHref: (ordinal, variant) =>
            'data:image/webp;base64,' +
            (input.images.find((image) => image.ordinal === ordinal)?.[variant] ?? ''),
          backHref: { pathname: '/material', query: {} },
          webMaterialUrl: 'https://example.invalid/material',
          reviewFailed: false,
          requestedStyle: format,
        }),
      );
      expect(html).toContain(material.title);
      for (const step of material.steps) expect(html).toContain(step.instruction);
      if (root) {
        const css = (
          await readFile(
            join(process.cwd(), 'src/components/browser-material-print.module.css'),
            'utf8',
          )
        )
          .replace(/:global\(([^)]+)\)/g, '$1')
          .replace(/\.([a-zA-Z][\w-]*)/g, (match, name: string) =>
            styles[name] ? `.${styles[name]}` : match,
          );
        await writeFile(
          join(root, `pdf-${format}.html`),
          '<!doctype html><html lang="ja"><meta charset="utf-8"><style>' +
            css +
            '</style><body>' +
            html +
            '</body></html>',
        );
      }
    }
  });
});
