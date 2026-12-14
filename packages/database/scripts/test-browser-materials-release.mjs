import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBrowserMaterialsReleaseMigration } from './apply-browser-materials-release.mjs';

const project = 'vtkzinaudznwbsjoyszk';
const environment = {
  VERCEL_ENV: 'production',
  MIGRATION_APPLY_EXPECTED_PROJECT_REF: project,
  MIGRATION_APPLY_CONFIRMATION: `APPLY_MANABERU_BROWSER_MATERIALS_TO_${project}`,
  DATABASE_URL: `postgresql://postgres.${project}:fake@aws-0-test.pooler.supabase.com:5432/postgres`,
  DIRECT_URL: `postgresql://postgres.${project}:fake@aws-0-test.pooler.supabase.com:5432/postgres`,
  SUPABASE_SESSION_POOLER_HOST: 'aws-0-test.pooler.supabase.com',
};

test('rejects wrong environment, confirmation, project and mode before invoking psql', async () => {
  const cases = [
    { VERCEL_ENV: 'preview' },
    { MIGRATION_APPLY_CONFIRMATION: 'wrong' },
    { MIGRATION_APPLY_EXPECTED_PROJECT_REF: 'wrong' },
    { MIGRATION_APPLY_MODE: 'invalid' },
  ];
  for (const change of cases) {
    let invoked = false;
    const result = await runBrowserMaterialsReleaseMigration(
      async () => {
        invoked = true;
      },
      { ...environment, ...change },
    );
    assert.equal(result, 1);
    assert.equal(invoked, false);
  }
});

test('defaults to preview with exactly the four approved migrations', async () => {
  let calls = 0;
  const result = await runBrowserMaterialsReleaseMigration(async (command, args, options) => {
    calls++;
    assert.equal(command, 'psql');
    assert.match(options.input, /RELEASE_PSQL_PREVIEW_VERIFIED/);
    assert.match(
      options.input,
      /ARRAY\['20261124150000_browser_fixture_recipes','20261124160000_browser_fixture_materials','20261124170000_training_browser_materials','20261125090000_training_browser_material_review'\]::text\[\]/,
    );
    return { reason: 'EXITED', status: 0, capturedOutput: 'RELEASE_PSQL_PREVIEW_VERIFIED\n' };
  }, environment);
  assert.equal(result, 0);
  assert.equal(calls, 1);
});
