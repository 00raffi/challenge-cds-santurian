import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { normalizeSearch } from '../lib/text.js';
import { requireAuth } from '../middlewares/auth.js';
import { AppError } from '../middlewares/error.js';
import { serializeProduct } from './adminProducts.js';

export const productsRouter = Router();

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;

// Todo el sitio requiere sesión iniciada (tanto CUSTOMER como ADMIN pueden consultar el catálogo)
productsRouter.use(requireAuth);

function parsePositiveInt(raw: unknown, fallback: number): number {
  if (typeof raw !== 'string' || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return fallback;
  return parsed;
}

function parseProductId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID de producto inválido');
  }
  return id;
}

// GET /api/products?search=&page=1&pageSize=12 — Catálogo paginado de productos activos
productsRouter.get('/', async (req, res, next) => {
  try {
    const rawSearch = typeof req.query.search === 'string' ? req.query.search : '';
    const normalizedSearch = normalizeSearch(rawSearch);

    const page = parsePositiveInt(req.query.page, DEFAULT_PAGE);
    const pageSize = Math.min(
      parsePositiveInt(req.query.pageSize, DEFAULT_PAGE_SIZE),
      MAX_PAGE_SIZE,
    );

    const where = {
      active: true,
      ...(normalizedSearch ? { nameSearch: { contains: normalizedSearch } } : {}),
    };

    const total = await prisma.product.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const skip = (page - 1) * pageSize;

    // Si la página pedida supera el total disponible, devolvemos vacío sin ejecutar OFFSET innecesario
    const products =
      skip < total
        ? await prisma.product.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take: pageSize,
          })
        : [];

    return res.json({
      items: products.map(serializeProduct),
      page,
      pageSize,
      total,
      totalPages,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/products/:id — Detalle de un producto activo
productsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = parseProductId(req.params.id);
    const product = await prisma.product.findFirst({
      where: { id, active: true },
    });

    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Producto no encontrado');
    }

    return res.json({ product: serializeProduct(product) });
  } catch (err) {
    return next(err);
  }
});
