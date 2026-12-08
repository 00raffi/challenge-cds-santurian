import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import { OrderStatus } from '@prisma/client';
import type Stripe from 'stripe';
import { prisma } from '../lib/prisma.js';
import { stripeService } from '../lib/stripe.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { AppError } from '../middlewares/error.js';

export const checkoutRouter = Router();

// El checkout es exclusivo para usuarios CUSTOMER
checkoutRouter.use(requireAuth, requireRole('CUSTOMER'));

// POST /api/checkout — Valida el carrito en BD, crea orden PENDING y abre sesión en Stripe
checkoutRouter.post('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

    const cartRows = await prisma.cartItem.findMany({
      where: { userId },
      include: { product: true },
      orderBy: { id: 'asc' },
    });

    if (cartRows.length === 0) {
      throw new AppError(400, 'EMPTY_CART', 'Tu carrito está vacío');
    }

    const hasUnavailable = cartRows.some((row) => !row.product.active);
    if (hasUnavailable) {
      throw new AppError(
        400,
        'PRODUCT_UNAVAILABLE',
        'Hay productos no disponibles en tu carrito. Quitalos antes de avanzar al pago.',
      );
    }

    const totalCents = cartRows.reduce(
      (acc, row) => acc + row.product.priceCents * row.quantity,
      0,
    );

    // Creamos la orden PENDING congelando nombre y precio actual de cada producto (sin vaciar el carrito)
    const order = await prisma.order.create({
      data: {
        userId,
        status: OrderStatus.PENDING,
        totalCents,
        currency: 'usd',
        items: {
          create: cartRows.map((row) => ({
            productId: row.productId,
            productName: row.product.name,
            unitPriceCents: row.product.priceCents,
            quantity: row.quantity,
          })),
        },
      },
    });

    let session: { id: string; url: string };
    try {
      session = await stripeService.createCheckoutSession({
        orderId: order.id,
        userId,
        frontendUrl,
        items: cartRows.map((row) => ({
          name: row.product.name,
          description: row.product.description,
          unitPriceCents: row.product.priceCents,
          quantity: row.quantity,
        })),
      });
    } catch (err) {
      // Si Stripe falla al crear la sesión, eliminamos la orden PENDING y el carrito queda intacto
      await prisma.order.delete({ where: { id: order.id } }).catch(() => {});

      if (err instanceof AppError) {
        throw err;
      }

      console.error('[Checkout] Error creando sesión de Stripe:', err);
      throw new AppError(
        502,
        'PAYMENT_PROVIDER_ERROR',
        'No se pudo iniciar la sesión de pago con Stripe',
      );
    }

    await prisma.order.update({
      where: { id: order.id },
      data: { stripeSessionId: session.id },
    });

    return res.status(201).json({
      url: session.url,
      orderId: order.id,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/checkout/cancel — Elimina la orden PENDING propia al cancelar en Stripe (carrito intacto)
checkoutRouter.post('/cancel', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';

    if (!sessionId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Falta el identificador de sesión de pago');
    }

    await prisma.order.deleteMany({
      where: {
        stripeSessionId: sessionId,
        userId,
        status: OrderStatus.PENDING,
      },
    });

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/**
 * Webhook de Stripe (`POST /api/webhooks/stripe`).
 * Debe montarse ANTES de `express.json()` usando `express.raw({ type: 'application/json' })`
 * para validar la firma criptográfica sobre los bytes crudos del payload.
 */
export async function stripeWebhookHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const signature = req.headers['stripe-signature'];
    if (typeof signature !== 'string' || !Buffer.isBuffer(req.body)) {
      throw new AppError(
        400,
        'INVALID_WEBHOOK_SIGNATURE',
        'Firma de webhook de Stripe inválida o faltante',
      );
    }

    let event: Stripe.Event;
    try {
      event = stripeService.constructWebhookEvent(req.body, signature);
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(
        400,
        'INVALID_WEBHOOK_SIGNATURE',
        'Firma de webhook de Stripe inválida',
      );
    }

    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status === 'paid') {
        const paymentIntentId =
          typeof session.payment_intent === 'string'
            ? session.payment_intent
            : (session.payment_intent?.id ?? null);

        const rawOrderId = session.metadata?.orderId ? Number(session.metadata.orderId) : null;
        const orderIdFromMeta =
          rawOrderId !== null && Number.isSafeInteger(rawOrderId) && rawOrderId > 0
            ? rawOrderId
            : null;

        await prisma.$transaction(async (tx) => {
          const order =
            (await tx.order.findUnique({ where: { stripeSessionId: session.id } })) ??
            (orderIdFromMeta ? await tx.order.findUnique({ where: { id: orderIdFromMeta } }) : null);

          if (!order) {
            return;
          }

          // Transición atómica PENDING -> PAID para garantizar idempotencia ante reenvíos de Stripe
          const updated = await tx.order.updateMany({
            where: {
              id: order.id,
              status: OrderStatus.PENDING,
            },
            data: {
              status: OrderStatus.PAID,
              stripeSessionId: order.stripeSessionId ?? session.id,
              stripePaymentIntentId: paymentIntentId,
            },
          });

          if (updated.count === 1) {
            await tx.cartItem.deleteMany({
              where: { userId: order.userId },
            });
          }
        });
      }
    } else if (
      event.type === 'checkout.session.expired' ||
      event.type === 'checkout.session.async_payment_failed'
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      // Si el pago falla o la sesión expira sin cobrarse, eliminamos el borrador PENDING
      await prisma.order.deleteMany({
        where: {
          stripeSessionId: session.id,
          status: OrderStatus.PENDING,
        },
      });
    }

    return res.json({ received: true });
  } catch (err) {
    return next(err);
  }
}
