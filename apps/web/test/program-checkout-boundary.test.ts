import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const http = readFileSync(new URL('../src/http/program-checkout.ts', import.meta.url), 'utf8');
const purchase = [
  'program-purchase.ts',
  'program-purchase-checkout.ts',
  'program-purchase-completion.ts',
  'program-purchase-lifecycle.ts',
  'program-payment-disputes.ts',
  'program-purchase-context.ts',
  'program-payment-webhook-events.ts',
]
  .map((file) => readFileSync(new URL(`../src/payments/${file}`, import.meta.url), 'utf8'))
  .join('\n');

describe('OEM program checkout boundary', () => {
  it('authenticates checkout and derives tenant, buyer and amount on the server', () => {
    expect(http).toContain('requireSameOrigin(request)');
    expect(http).toContain('resolveMemberServiceContext(serviceSlug, actor.userId)');
    expect(purchase).toContain('amountYen: context.terms.amountYen');
    expect(purchase).toContain('paymentConfigurationId: context.paymentConfiguration.id');
  });

  it('verifies the raw webhook before parsing and cross-checks purchase ownership', () => {
    const read = http.indexOf('await readWebhookBody(request)');
    const verify = http.indexOf('verifyStripeWebhookSignature({ rawBody');
    const parse = http.indexOf('JSON.parse(new TextDecoder().decode(rawBody))');
    expect(read).toBeGreaterThanOrEqual(0);
    expect(verify).toBeGreaterThan(read);
    expect(parse).toBeGreaterThan(verify);
    expect(purchase).toContain('workspaceId: configuration.workspaceId');
    expect(purchase).toContain('paymentConfigurationId: configuration.id');
    expect(purchase).toContain('purchase.amountYen !== input.amountTotal');
  });

  it('records idempotent provider events and enrollments', () => {
    expect(purchase).toContain('paymentConfigurationId_providerEventId');
    expect(purchase).toContain('stripe:checkout:${input.checkoutSessionId}');
    expect(purchase).toContain("status: 'PAID'");
  });
});
