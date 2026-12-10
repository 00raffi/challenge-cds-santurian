import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { getStripeClient, stripeService } from '../src/lib/stripe.js';
import { normalizeSearch } from '../src/lib/text.js';
import { createAdminUser, resetDb } from './helpers.js';

const app = createApp();
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_cds_vitest_dummy';

async function registerCustomerAgent(username = 'cliente_checkout') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    username,
    name: `Cliente ${username}`,
    password: 'password123',
  });
  expect(res.status).toBe(201);
  return agent;
}

async function loginAdminAgent() {
  await createAdminUser('admin_checkout', 'admin1234');
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({
    username: 'admin_checkout',
    password: 'admin1234',
  });
  expect(res.status).toBe(200);
  return agent;
}

async function seedProduct(data: { name: string; priceCents?: number; active?: boolean }) {
  return prisma.product.create({
    data: {
      name: data.name,
      nameSearch: normalizeSearch(data.name),
      description: 'Descripción de prueba',
      priceCents: data.priceCents ?? 1500,
      imageKey: 'checkout-test.png',
      active: data.active ?? true,
    },
  });
}

function sendSignedStripeWebhook(eventPayload: Record<string, unknown>) {
  const payloadString = JSON.stringify(eventPayload);
  const stripe = getStripeClient();
  const signature = stripe.webhooks.generateTestHeaderString({
    payload: payloadString,
    secret: WEBHOOK_SECRET,
  });

  return request(app)
    .post('/api/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', signature)
    .send(payloadString);
}

describe('Etapa 5 — Stripe Checkout, Webhook y Órdenes', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('bloquea acceso sin sesión (401), a ADMIN (403) y valida carrito vacío o con archivados (400)', async () => {
    const anonCheckout = await request(app).post('/api/checkout');
    expect(anonCheckout.status).toBe(401);

    const anonOrders = await request(app).get('/api/orders');
    expect(anonOrders.status).toBe(401);

    const admin = await loginAdminAgent();
    const adminCheckout = await admin.post('/api/checkout');
    expect(adminCheckout.status).toBe(403);
    expect(adminCheckout.body.error.code).toBe('FORBIDDEN');

    const adminOrders = await admin.get('/api/orders');
    expect(adminOrders.status).toBe(403);
    expect(adminOrders.body.error.code).toBe('FORBIDDEN');

    // Carrito vacío
    const customer = await registerCustomerAgent();
    const emptyRes = await customer.post('/api/checkout');
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.error.code).toBe('EMPTY_CART');

    // Carrito con producto archivado posteriormente
    const product = await seedProduct({ name: 'Mouse Inalámbrico', priceCents: 2500 });
    await customer.post('/api/cart/items').send({ productId: product.id, quantity: 1 });
    await prisma.product.update({ where: { id: product.id }, data: { active: false } });

    const unavailableRes = await customer.post('/api/checkout');
    expect(unavailableRes.status).toBe(400);
    expect(unavailableRes.body.error.code).toBe('PRODUCT_UNAVAILABLE');
  });

  it('completa el flujo PENDING -> PAID en webhook idempotente, congela precios y vacía el carrito', async () => {
    const customer = await registerCustomerAgent();
    const p1 = await seedProduct({ name: 'Teclado Mecánico', priceCents: 4500 });
    const p2 = await seedProduct({ name: 'Pad XL', priceCents: 1200 });

    await customer.post('/api/cart/items').send({ productId: p1.id, quantity: 1 });
    await customer.post('/api/cart/items').send({ productId: p2.id, quantity: 2 });

    const createSpy = vi
      .spyOn(stripeService, 'createCheckoutSession')
      .mockResolvedValue({
        id: 'cs_test_paid_001',
        url: 'https://checkout.stripe.com/c/pay/cs_test_paid_001',
      });

    // 1. Iniciar checkout crea orden PENDING y no vacía el carrito ni la expone al cliente
    const checkoutRes = await customer.post('/api/checkout');
    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.url).toBe('https://checkout.stripe.com/c/pay/cs_test_paid_001');
    const orderId = checkoutRes.body.orderId as number;

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId,
        items: [
          expect.objectContaining({ name: 'Teclado Mecánico', unitPriceCents: 4500, quantity: 1 }),
          expect.objectContaining({ name: 'Pad XL', unitPriceCents: 1200, quantity: 2 }),
        ],
      }),
    );

    const pendingList = await customer.get('/api/orders');
    expect(pendingList.status).toBe(200);
    expect(pendingList.body.orders).toEqual([]);

    const pendingBySession = await customer.get('/api/orders?sessionId=cs_test_paid_001');
    expect(pendingBySession.status).toBe(200);
    expect(pendingBySession.body).toEqual({ orders: [], pending: true });

    const pendingDetail = await customer.get(`/api/orders/${orderId}`);
    expect(pendingDetail.status).toBe(404);

    const cartBeforeWebhook = await customer.get('/api/cart');
    expect(cartBeforeWebhook.body.totalItems).toBe(3);

    // 2. El admin edita nombre/precio y archiva un producto antes del webhook
    await prisma.product.update({
      where: { id: p1.id },
      data: { name: 'Teclado Editado', priceCents: 9999, active: false },
    });

    // 3. Llega el webhook firmado de Stripe confirmando el pago
    const completedEvent = {
      id: 'evt_test_completed_001',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_paid_001',
          payment_status: 'paid',
          payment_intent: 'pi_test_001',
          metadata: { orderId: String(orderId) },
        },
      },
    };

    const webhookRes = await sendSignedStripeWebhook(completedEvent);
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body).toEqual({ received: true });

    // 4. Reenvío duplicado del mismo webhook (idempotencia)
    const duplicateRes = await sendSignedStripeWebhook(completedEvent);
    expect(duplicateRes.status).toBe(200);
    expect(duplicateRes.body).toEqual({ received: true });

    // El carrito quedó vacío y la orden pasó a PAID con paymentIntent guardado
    const cartAfterWebhook = await customer.get('/api/cart');
    expect(cartAfterWebhook.body.items).toEqual([]);
    expect(cartAfterWebhook.body.totalItems).toBe(0);

    const dbOrder = await prisma.order.findUnique({ where: { id: orderId } });
    expect(dbOrder?.status).toBe('PAID');
    expect(dbOrder?.stripePaymentIntentId).toBe('pi_test_001');

    // 5. GET /api/orders y GET /api/orders/:id devuelven los nombres y precios congelados originales
    const ordersRes = await customer.get('/api/orders?sessionId=cs_test_paid_001');
    expect(ordersRes.status).toBe(200);
    expect(ordersRes.body.orders).toHaveLength(1);
    expect(ordersRes.body.orders[0]).toMatchObject({
      id: orderId,
      status: 'PAID',
      totalCents: 6900, // 4500 + 2 * 1200
      totalItems: 3,
      currency: 'usd',
    });

    const detailRes = await customer.get(`/api/orders/${orderId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.order.items).toEqual([
      expect.objectContaining({
        productId: p1.id,
        productName: 'Teclado Mecánico',
        unitPriceCents: 4500,
        quantity: 1,
        subtotalCents: 4500,
      }),
      expect.objectContaining({
        productId: p2.id,
        productName: 'Pad XL',
        unitPriceCents: 1200,
        quantity: 2,
        subtotalCents: 2400,
      }),
    ]);
  });

  it('rechaza webhooks con firma inválida (400) sin alterar la orden ni el carrito', async () => {
    const customer = await registerCustomerAgent();
    const product = await seedProduct({ name: 'Auriculares', priceCents: 3000 });
    await customer.post('/api/cart/items').send({ productId: product.id, quantity: 1 });

    vi.spyOn(stripeService, 'createCheckoutSession').mockResolvedValue({
      id: 'cs_test_sig_001',
      url: 'https://checkout.stripe.com/c/pay/cs_test_sig_001',
    });

    const checkoutRes = await customer.post('/api/checkout');
    const orderId = checkoutRes.body.orderId as number;

    const badWebhook = await request(app)
      .post('/api/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('stripe-signature', 't=123,v1=firma_falsa')
      .send(
        JSON.stringify({
          id: 'evt_fake',
          type: 'checkout.session.completed',
          data: { object: { id: 'cs_test_sig_001', payment_status: 'paid' } },
        }),
      );

    expect(badWebhook.status).toBe(400);
    expect(badWebhook.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const dbOrder = await prisma.order.findUnique({ where: { id: orderId } });
    expect(dbOrder?.status).toBe('PENDING');

    const cartRes = await customer.get('/api/cart');
    expect(cartRes.body.totalItems).toBe(1);
  });

  it('elimina la orden PENDING y mantiene el carrito intacto al cancelar, expirar o fallar Stripe', async () => {
    const customer = await registerCustomerAgent();
    const product = await seedProduct({ name: 'Lámpara LED', priceCents: 1800 });
    await customer.post('/api/cart/items').send({ productId: product.id, quantity: 2 });

    // Caso A: cancelación explícita desde /api/checkout/cancel
    vi.spyOn(stripeService, 'createCheckoutSession').mockResolvedValueOnce({
      id: 'cs_test_cancel_001',
      url: 'https://checkout.stripe.com/c/pay/cs_test_cancel_001',
    });

    const checkoutA = await customer.post('/api/checkout');
    expect(checkoutA.status).toBe(201);

    const cancelRes = await customer
      .post('/api/checkout/cancel')
      .send({ sessionId: 'cs_test_cancel_001' });
    expect(cancelRes.status).toBe(200);
    expect(await prisma.order.count()).toBe(0);
    expect((await customer.get('/api/cart')).body.totalItems).toBe(2);

    // Caso B: expiración de sesión por webhook (abandono sin volver a cancel_url)
    vi.spyOn(stripeService, 'createCheckoutSession').mockResolvedValueOnce({
      id: 'cs_test_expired_001',
      url: 'https://checkout.stripe.com/c/pay/cs_test_expired_001',
    });

    const checkoutB = await customer.post('/api/checkout');
    expect(checkoutB.status).toBe(201);

    const expiredRes = await sendSignedStripeWebhook({
      id: 'evt_test_expired_001',
      type: 'checkout.session.expired',
      data: { object: { id: 'cs_test_expired_001' } },
    });
    expect(expiredRes.status).toBe(200);
    expect(await prisma.order.count()).toBe(0);
    expect((await customer.get('/api/cart')).body.totalItems).toBe(2);

    // Caso C: clave placeholder sin reemplazar devuelve 500 STRIPE_NOT_CONFIGURED
    const originalKey = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = 'sk_test_reemplazar';
    try {
      const unconfiguredRes = await customer.post('/api/checkout');
      expect(unconfiguredRes.status).toBe(500);
      expect(unconfiguredRes.body.error.code).toBe('STRIPE_NOT_CONFIGURED');
      expect(await prisma.order.count()).toBe(0);
    } finally {
      process.env.STRIPE_SECRET_KEY = originalKey;
    }

    // Caso D: fallo al crear la sesión en Stripe
    vi.spyOn(stripeService, 'createCheckoutSession').mockRejectedValueOnce(
      new Error('Stripe API down'),
    );

    const checkoutC = await customer.post('/api/checkout');
    expect(checkoutC.status).toBe(502);
    expect(checkoutC.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    expect(await prisma.order.count()).toBe(0);
    expect((await customer.get('/api/cart')).body.totalItems).toBe(2);
  });

  it('aisla las órdenes pagadas entre distintos clientes', async () => {
    const clienteA = await registerCustomerAgent('cliente_ord_a');
    const clienteB = await registerCustomerAgent('cliente_ord_b');
    const product = await seedProduct({ name: 'Webcam HD', priceCents: 5500 });

    await clienteA.post('/api/cart/items').send({ productId: product.id, quantity: 1 });

    vi.spyOn(stripeService, 'createCheckoutSession').mockResolvedValue({
      id: 'cs_test_iso_001',
      url: 'https://checkout.stripe.com/c/pay/cs_test_iso_001',
    });

    const checkoutA = await clienteA.post('/api/checkout');
    const orderIdA = checkoutA.body.orderId as number;

    await sendSignedStripeWebhook({
      id: 'evt_test_iso_001',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_iso_001',
          payment_status: 'paid',
          payment_intent: 'pi_test_iso_001',
          metadata: { orderId: String(orderIdA) },
        },
      },
    });

    // Cliente B no ve la orden de A ni en listado ni en detalle
    const listB = await clienteB.get('/api/orders');
    expect(listB.status).toBe(200);
    expect(listB.body.orders).toEqual([]);

    const foreignSessionB = await clienteB.get('/api/orders?sessionId=cs_test_iso_001');
    expect(foreignSessionB.status).toBe(200);
    expect(foreignSessionB.body).toEqual({ orders: [], pending: false });

    const detailB = await clienteB.get(`/api/orders/${orderIdA}`);
    expect(detailB.status).toBe(404);
    expect(detailB.body.error.code).toBe('ORDER_NOT_FOUND');

    // Cliente A tampoco puede borrar su propia orden ya PAID usando /api/checkout/cancel
    await clienteA.post('/api/checkout/cancel').send({ sessionId: 'cs_test_iso_001' });
    const detailA = await clienteA.get(`/api/orders/${orderIdA}`);
    expect(detailA.status).toBe(200);
    expect(detailA.body.order.status).toBe('PAID');
  });
});
