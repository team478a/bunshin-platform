// Test-only adapter: print the existing web component with Chromium.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root = process.argv[2];
if (!root) throw new Error('Fixture directory is required');
const browser = await chromium.launch({
  chromiumSandbox: process.platform === 'linux',
  args: ['--disable-background-networking'],
});
try {
  const page = await browser.newPage();
  for (const format of ['guide', 'quick', 'compare', 'practice']) {
    await page.setContent(await readFile(join(root, `pdf-${format}.html`), 'utf8'));
    const images = await page.locator('#browser-material-print img').count();
    if ((format === 'guide' || format === 'compare') && images === 0)
      throw new Error(`${format} has no captured images`);
    if ((format === 'quick' || format === 'practice') && images !== 0)
      throw new Error(`${format} unexpectedly has images`);
    await page.locator('#browser-material-print img').evaluateAll(async (elements) => {
      await Promise.all(elements.map((element) => (element as HTMLImageElement).decode()));
    });
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({ format: 'A4', printBackground: true });
    if (pdf.subarray(0, 5).toString() !== '%PDF-') throw new Error('Invalid PDF header');
    await writeFile(join(root, `pdf-${format}.pdf`), pdf);
  }
} finally {
  await browser.close();
}
