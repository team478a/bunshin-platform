import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runtimeDatabaseUrl } from '../src/runtime-database-url';

const schemaReadinessScript = readFileSync(
  new URL('../scripts/deployment-database-gate.mjs', import.meta.url),
  'utf8',
);

describe('runtimeDatabaseUrl', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the configured CA with strict TLS in staging', () => {
    const certificate = new X509Certificate(
      readFileSync(new URL('../scripts/certs/supabase-prod-ca-2021.crt', import.meta.url)),
    );
    vi.stubEnv('APP_ENV', 'staging');
    vi.stubEnv('BUNSHIN_STAGING_DB_CA_B64', certificate.raw.toString('base64'));

    const url = new URL(
      runtimeDatabaseUrl(
        'postgresql://user:secret@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=require',
      )!,
    );
    expect(url.searchParams.get('sslaccept')).toBe('strict');
    expect(url.searchParams.get('sslmode')).toBe('require');
    expect(readFileSync(url.searchParams.get('sslcert')!, 'utf8')).toBe(certificate.toString());
    expect(() =>
      runtimeDatabaseUrl('postgresql://user:secret@other.example:6543/postgres?sslmode=require'),
    ).toThrow('Invalid staging database certificate configuration');
  });

  it('adds safe Prisma settings to a transaction pooler URL', () => {
    const result = new URL(
      runtimeDatabaseUrl('postgresql://user:secret@pooler.example.com:6543/postgres')!,
    );
    expect(result.searchParams.get('pgbouncer')).toBe('true');
    expect(result.searchParams.get('connection_limit')).toBe('1');
  });

  it('repairs incorrect transaction pooler settings', () => {
    const result = new URL(
      runtimeDatabaseUrl(
        'postgresql://user:secret@pooler.example.com:6543/postgres?pgbouncer=false&connection_limit=9&schema=public',
      )!,
    );
    expect(result.searchParams.get('pgbouncer')).toBe('true');
    expect(result.searchParams.get('connection_limit')).toBe('1');
    expect(result.searchParams.get('schema')).toBe('public');
  });

  it('uses transaction mode for a Supabase runtime session URL', () => {
    const result = new URL(
      runtimeDatabaseUrl(
        'postgresql://user:secret@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=require',
      )!,
    );
    expect(result.port).toBe('6543');
    expect(result.searchParams.get('pgbouncer')).toBe('true');
    expect(result.searchParams.get('connection_limit')).toBe('1');
    expect(result.searchParams.get('sslmode')).toBe('require');
    expect(result.username).toBe('user');
    expect(result.password).toBe('secret');
  });

  it('uses the runtime pooler URL normalization in the production schema gate', () => {
    expect(schemaReadinessScript).toContain(
      "import { runtimeDatabaseUrl } from '../src/runtime-database-url.ts';",
    );
    expect(schemaReadinessScript).toContain('runtimeDatabaseUrl(url.toString())');
  });

  it('does not modify direct or unrelated session-pooler URLs', () => {
    const direct = 'postgresql://user:secret@db.example.com:5432/postgres';
    expect(runtimeDatabaseUrl(direct)).toBe(direct);
  });

  it('leaves missing or malformed values for Prisma configuration errors', () => {
    expect(runtimeDatabaseUrl(undefined)).toBeUndefined();
    expect(runtimeDatabaseUrl('not-a-url')).toBe('not-a-url');
  });
});
