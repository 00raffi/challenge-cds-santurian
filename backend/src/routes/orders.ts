import { Router } from 'express';
import { OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { AppError } from '../middlewares/error.js';

export const ordersRouter = Router();

// Las órdenes son exclusivas para clientes (el ADMIN no ve órdenes)
ordersRouter.use(requireAuth, requireRole('CUSTOMER'));

type OrderWithItems = Prisma.OrderGetPayload<{
  include: { items: true };
}>;

function parseOrderIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID de orden inválido');
  }
  return id;
}

function serializeOrder(order: OrderWithItems) {
  const items = order.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    productName: item.productName,
    unitPriceCents: item.unitPriceCents,
    quantity: item.quantity,
    subtotalCents: item.unitPriceCents * item.quantity,
  }));

  const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);

  return {
    id: order.id,
    status: order.status,
    totalCents: order.totalCents,
    currency: order.currency,
    totalItems,
    createdAt: order.createdAt,
    items,
  };
}

// GET /api/orders — Lista las órdenes propias con estado PAID (más recientes primero)
ordersRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const sessionId =
      typeof req.query.sessionId === 'string' && req.query.sessionId.trim()
        ? req.query.sessionId.trim()
        : undefined;

    const orders = await prisma.order.findMany({
      where: {
        userId,
        status: OrderStatus.PAID,
        ...(sessionId ? { stripeSessionId: sessionId } : {}),
      },
      include: {
        items: {
          orderBy: { id: 'asc' },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    const serializedOrders = orders.map(serializeOrder);
    const hasPendingSession =
      sessionId && serializedOrders.length === 0
        ? (await prisma.order.count({
            where: { userId, stripeSessionId: sessionId, status: OrderStatus.PENDING },
          })) > 0
        : false;

    return res.json({
      orders: serializedOrders,
      ...(sessionId ? { pending: hasPendingSession } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/orders/:id — Devuelve el detalle de una orden propia con estado PAID
ordersRouter.get('/:id', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const orderId = parseOrderIdParam(req.params.id);

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId,
        status: OrderStatus.PAID,
      },
      include: {
        items: {
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Orden no encontrada');
    }

    return res.json({ order: serializeOrder(order) });
  } catch (err) {
    return next(err);
  }
});
