import { Router } from 'express';
import { Product, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { deleteProductImage, getImageUrl, saveProductImage } from '../lib/storage.js';
import { normalizeSearch } from '../lib/text.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { AppError } from '../middlewares/error.js';
import { uploadProductImage } from '../middlewares/upload.js';

export const adminProductsRouter = Router();

// Todas las rutas de este router exigen sesión iniciada con rol ADMIN
adminProductsRouter.use(requireAuth, requireRole(UserRole.ADMIN));

export function serializeProduct(product: Product) {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    priceCents: product.priceCents,
    imageUrl: getImageUrl(product.imageKey),
    active: product.active,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function parseProductId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ID de producto inválido');
  }
  return id;
}

function parseProductFields(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const priceCents = Number(body.priceCents);

  if (name.length < 2 || name.length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'El nombre debe tener entre 2 y 120 caracteres');
  }
  if (description.length < 1 || description.length > 1000) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'La descripción debe tener entre 1 y 1000 caracteres',
    );
  }
  if (!Number.isInteger(priceCents) || priceCents <= 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'El precio en centavos debe ser un entero mayor a 0',
    );
  }

  return { name, nameSearch: normalizeSearch(name), description, priceCents };
}

function parseOptionalActive(raw: unknown): boolean | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw === true || raw === 'true') return true;
  if (raw === false || raw === 'false') return false;
  throw new AppError(400, 'VALIDATION_ERROR', 'El campo active debe ser booleano');
}

// GET /api/admin/products — Lista TODOS los productos (activos y archivados)
adminProductsRouter.get('/', async (_req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ products: products.map(serializeProduct) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/products — Crea producto con imagen obligatoria (multipart/form-data)
adminProductsRouter.post('/', uploadProductImage, async (req, res, next) => {
  let savedImageKey: string | null = null;
  try {
    const fields = parseProductFields(req.body ?? {});

    if (!req.file) {
      throw new AppError(400, 'VALIDATION_ERROR', 'La imagen del producto es obligatoria');
    }

    savedImageKey = await saveProductImage(req.file);

    const product = await prisma.product.create({
      data: {
        ...fields,
        imageKey: savedImageKey,
      },
    });

    return res.status(201).json({ product: serializeProduct(product) });
  } catch (err) {
    if (savedImageKey) {
      await deleteProductImage(savedImageKey);
    }
    return next(err);
  }
});

// PUT /api/admin/products/:id — Edita datos, estado `active` opcional y/o reemplaza imagen
adminProductsRouter.put('/:id', uploadProductImage, async (req, res, next) => {
  let newImageKey: string | null = null;
  try {
    const id = parseProductId(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Producto no encontrado');
    }

    const fields = parseProductFields(req.body ?? {});
    const active = parseOptionalActive(req.body?.active);

    if (req.file) {
      newImageKey = await saveProductImage(req.file);
    }

    const updated = await prisma.product.update({
      where: { id },
      data: {
        ...fields,
        ...(active !== undefined ? { active } : {}),
        ...(newImageKey ? { imageKey: newImageKey } : {}),
      },
    });

    // Si subimos una imagen nueva con éxito, borramos la anterior para no dejar basura
    if (newImageKey && existing.imageKey !== newImageKey) {
      await deleteProductImage(existing.imageKey);
    }

    return res.json({ product: serializeProduct(updated) });
  } catch (err) {
    if (newImageKey) {
      await deleteProductImage(newImageKey);
    }
    return next(err);
  }
});

// DELETE /api/admin/products/:id — Borrado lógico: archiva el producto (`active = false`)
adminProductsRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = parseProductId(req.params.id);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Producto no encontrado');
    }

    const archived = await prisma.product.update({
      where: { id },
      data: { active: false },
    });

    return res.json({ product: serializeProduct(archived) });
  } catch (err) {
    return next(err);
  }
});
