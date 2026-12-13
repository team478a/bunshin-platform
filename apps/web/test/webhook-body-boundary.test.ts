import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProcessGroupLineWebhookEvents, ProcessLineWebhookEvents } from '@bunshin/application';

const m = vi.hoisted(() => ({
  secret: 'synthetic-webhook-secret',
  line: vi.fn(),
  program: vi.fn(),
  billing: vi.fn(),
}));
vi.mock('@bunshin/database', () => ({
  prisma: {
    organizationPaymentConfiguration: {
      findFirst: () => Promise.resolve({ id: 'config', encryptedWebhookSecret: 'encrypted' }),
    },
  },
}));
vi.mock('../src/payments/program-purchase', () => ({
  createProgramCheckout: vi.fn(),
  createDirectProgramCheckout: vi.fn(),
}));
vi.mock('../src/payments/instructor-review-stripe-event', () => ({
  processInstructorReviewStripeEvent: () => Promise.resolve(false),
}));
vi.mock('../src/fortune/stripe-events', () => ({
  processFortuneStripeEvent: () => Promise.resolve(false),
}));
vi.mock('../src/payments/stripe-program-event', () => ({ processStripeProgramEvent: m.program }));
vi.mock('../src/payments/commercial-invoice-payment', () => ({
  platformBillingWebhookSecret: () => m.secret,
  processCommercialBillingStripeEvent: m.billing,
}));
vi.mock('../src/payments/secure-configuration', async () => ({
  ...(await import('../src/payments/stripe-webhook-signature')),
  currentPaymentEnvironment: () => 'DEVELOPMENT',
  AesGcmPaymentSecretCrypto: class {
    decrypt() {
      return m.secret;
    }
  },
}));

import { commercialBillingWebhookResponse } from '../src/http/commercial-billing-webhook';
import { stripeProgramWebhookResponse } from '../src/http/program-checkout';
import { handleGroupLineWebhook, handleLineWebhook } from '../src/line/webhook';
const id = '11111111-1111-4111-8111-111111111111';
const routes = [
  {
    name: 'LINE',
    stripe: false,
    business: m.line,
    handle: (request: Request) =>
      handleLineWebhook(request, {
        environment: 'DEVELOPMENT',
        secrets: { get: () => Promise.resolve(m.secret) },
        processor: { execute: m.line } as unknown as ProcessLineWebhookEvents,
      }),
  },
  {
    name: 'group LINE',
    stripe: false,
    business: m.line,
    handle: (request: Request) =>
      handleGroupLineWebhook(request, id, {
        environment: 'DEVELOPMENT',
        configurations: {
          get: () =>
            Promise.resolve({
              workspaceId: id,
              groupId: id,
              configurationId: id,
              secret: m.secret,
              accessToken: 'synthetic-access-token',
              serviceSlug: null,
              serviceName: null,
              registrationMode: null,
              registrationLineEnabled: false,
            }),
        },
        processor: { execute: m.line } as unknown as ProcessGroupLineWebhookEvents,
      }),
  },
  {
    name: 'Stripe program',
    stripe: true,
    business: m.program,
    handle: (request: Request) => stripeProgramWebhookResponse(request, id),
  },
  {
    name: 'Stripe commercial billing',
    stripe: true,
    business: m.billing,
    handle: commercialBillingWebhookResponse,
  },
];

function delivery(size: number, stripe: boolean, valid = true) {
  const data = Buffer.from(
    '\uFEFF{"events":[{"type":"testing","timestamp":1234,"webhookEventId":"ev"}],"label":"日本語"}',
  );
  const body = Buffer.concat([data, Buffer.alloc(size - data.length, 0x20)]);
  const cancel = vi.fn();
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (offset === body.length) return controller.close();
        const end = offset === 0 ? 2 : body.length;
        controller.enqueue(body.subarray(offset, end));
        offset = end;
      },
      cancel,
    },
    { highWaterMark: 0 },
  );
  const mac = createHmac('sha256', valid ? m.secret : 'invalid-secret');
  const timestamp = Math.floor(Date.now() / 1000);
  const headers = stripe
    ? {
        'stripe-signature': `t=${timestamp},v1=${mac.update(`${timestamp}.`).update(body).digest('hex')}`,
      }
    : { 'x-line-signature': mac.update(body).digest('base64') };
  return {
    request: new Request('https://example.invalid/webhook', {
      method: 'POST',
      headers,
      body: stream,
      duplex: 'half',
    } as RequestInit & { duplex: 'half' }),
    cancel,
  };
}

describe.each(routes)('$name webhook', ({ stripe, business, handle }) => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.line.mockResolvedValue({ outcomes: {} });
  });

  it('accepts exactly the byte limit with a signed BOM and UTF-8 without Content-Length', async () => {
    const { request } = delivery(1_000_000, stripe);
    expect(request.headers.has('content-length')).toBe(false);
    expect((await handle(request)).status).toBe(200);
    expect(business).toHaveBeenCalledTimes(1);
  });

  it('cancels reading when the actual bytes exceed the limit', async () => {
    const { request, cancel } = delivery(1_000_001, stripe);
    expect((await handle(request)).status).toBe(stripe ? 400 : 413);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(business).not.toHaveBeenCalled();
  });

  it('skips processing when the signature does not match the raw bytes', async () => {
    const { request } = delivery(128, stripe, false);
    expect((await handle(request)).status).toBe(stripe ? 403 : 401);
    expect(business).not.toHaveBeenCalled();
  });
});
