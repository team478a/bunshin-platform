// Test-only adapter: encode the real captured images with synthetic silent narration.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderMaterialVideo } from '../src/material-video';

const root = process.argv[2];
if (!root) throw new Error('Fixture directory is required');
const input = JSON.parse(await readFile(join(root, 'video-input.json'), 'utf8')) as {
  steps: {
    instruction: string;
    beforeImage: string | null;
    afterImage: string | null;
    detailImage: string | null;
  }[];
};
const image = (value: string | null) => (value === null ? null : Buffer.from(value, 'base64'));
const steps = input.steps.map((step) => ({
  instruction: step.instruction,
  beforeImage: image(step.beforeImage),
  afterImage: image(step.afterImage),
  detailImage: image(step.detailImage),
}));
const pcm = Buffer.alloc(44 + 1600);
pcm.write('RIFF');
pcm.writeUInt32LE(pcm.length - 8, 4);
pcm.write('WAVEfmt ', 8);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(8000, 24);
pcm.writeUInt32LE(16000, 28);
pcm.writeUInt16LE(2, 32);
pcm.writeUInt16LE(16, 34);
pcm.write('data', 36);
pcm.writeUInt32LE(pcm.length - 44, 40);
const video = await renderMaterialVideo(
  steps,
  AbortSignal.timeout(90_000),
  async ({ directory, file }) => {
    await writeFile(join(directory, file), pcm);
  },
);
await writeFile(join(root, 'video-output.mp4'), video.mp4);
await writeFile(
  join(root, 'video-output.json'),
  JSON.stringify({
    captions: video.captions,
    chapters: video.chapters,
    durationMs: video.durationMs,
  }),
);
