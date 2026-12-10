import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getImageUrl } from '../lib/storage.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { AppError } from '../middlewares/error.js';

export const cartRouter = Router();

export const MAX_CART_ITEM_QUANTITY = 99;

// El carrito es exclusivo para usuarios con rol CUSTOMER
cartRouter.use(requireAuth, requireRole('CUSTOMER'));

function parseProductIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID de producto inválido');
  }
  return id;
}

function parsePositiveInt(raw: unknown, message: string): number {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 1) {
    throw new AppError(400, 'VALIDATION_ERROR', message);
  }
  return raw;
}

function parseQuantity(raw: unknown): number {
  if (
    typeof raw !== 'number' ||
    !Number.isSafeInteger(raw) ||
    raw < 1 ||
    raw > MAX_CART_ITEM_QUANTITY
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `La cantidad debe ser un número entero entre 1 y ${MAX_CART_ITEM_QUANTITY}`,
    );
  }
  return raw;
}

/**
 * Arma la respuesta del carrito leyendo siempre precios y estado `active` actuales desde la BD.
 */
async function buildCartResponse(userId: number) {
  const rows = await prisma.cartItem.findMany({
    where: { userId },
    include: { product: true },
    orderBy: { id: 'asc' },
  });

  const items = rows.map((row) => ({
    productId: row.productId,
    name: row.product.name,
    imageUrl: getImageUrl(row.product.imageKey),
    unitPriceCents: row.product.priceCents,
    quantity: row.quantity,
    subtotalCents: row.product.active ? row.product.priceCents * row.quantity : 0,
    active: row.product.active,
  }));

  const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);
  const totalCents = items.reduce((acc, item) => acc + item.subtotalCents, 0);
  const hasUnavailableItems = items.some((item) => !item.active);

  return {
    items,
    totalItems,
    totalCents,
    currency: 'usd' as const,
    hasUnavailableItems,
  };
}

// GET /api/cart — Devuelve el carrito del cliente con precios y disponibilidad actuales
cartRouter.get('/', async (req, res, next) => {
  try {
    const cart = await buildCartResponse(req.user!.id);
    return res.json(cart);
  } catch (err) {
    return next(err);
  }
});

// POST /api/cart/items — Agrega un producto activo al carrito (si ya existe, suma la cantidad)
cartRouter.post('/items', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body ?? {};
    const productId = parsePositiveInt(body.productId, 'ID de producto inválido');
    const quantity = body.quantity === undefined ? 1 : parseQuantity(body.quantity);

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Producto no encontrado');
    }
    if (!product.active) {
      throw new AppError(400, 'PRODUCT_UNAVAILABLE', 'El producto no está disponible');
    }

    const existing = await prisma.cartItem.findUnique({
      where: { userId_productId: { userId, productId } },
    });
    if ((existing?.quantity ?? 0) + quantity > MAX_CART_ITEM_QUANTITY) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `No podés superar las ${MAX_CART_ITEM_QUANTITY} unidades de un mismo producto`,
      );
    }

    await prisma.cartItem.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId, quantity },
      update: { quantity: { increment: quantity } },
    });

    const cart = await buildCartResponse(userId);
    return res.json(cart);
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/cart/items/:productId — Actualiza la cantidad de un ítem del carrito
cartRouter.patch('/items/:productId', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const productId = parseProductIdParam(req.params.productId);
    const quantity = parseQuantity(req.body?.quantity);

    const existing = await prisma.cartItem.findUnique({
      where: { userId_productId: { userId, productId } },
      include: { product: true },
    });

    if (!existing) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'El producto no está en tu carrito');
    }
    if (!existing.product.active) {
      throw new AppError(
        400,
        'PRODUCT_UNAVAILABLE',
        'El producto ya no está disponible; podés quitarlo del carrito',
      );
    }

    await prisma.cartItem.update({
      where: { userId_productId: { userId, productId } },
      data: { quantity },
    });

    const cart = await buildCartResponse(userId);
    return res.json(cart);
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/cart/items/:productId — Quita un producto del carrito (activo o archivado)
cartRouter.delete('/items/:productId', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const productId = parseProductIdParam(req.params.productId);

    const deleted = await prisma.cartItem.deleteMany({
      where: { userId, productId },
    });

    if (deleted.count === 0) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'El producto no está en tu carrito');
    }

    const cart = await buildCartResponse(userId);
    return res.json(cart);
  } catch (err) {
    return next(err);
  }
});
