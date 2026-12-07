import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { UPLOADS_DIR } from '../src/lib/storage.js';
import {
  createAdminUser,
  resetDb,
  VALID_JPG_BUFFER,
  VALID_PNG_BUFFER,
} from './helpers.js';

const app = createApp();

async function loginAsAdmin() {
  await createAdminUser('admin', 'admin1234');
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({
    username: 'admin',
    password: 'admin1234',
  });
  expect(res.status).toBe(200);
  return agent;
}

describe('Etapa 2 — Panel Admin de Productos (/api/admin/products)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('bloquea acceso sin sesión (401) y con rol CUSTOMER (403)', async () => {
    const anonRes = await request(app).get('/api/admin/products');
    expect(anonRes.status).toBe(401);
    expect(anonRes.body.error.code).toBe('UNAUTHORIZED');

    const customerAgent = request.agent(app);
    await customerAgent.post('/api/auth/register').send({
      username: 'cliente1',
      name: 'Cliente Uno',
      password: 'password123',
    });

    const forbiddenGet = await customerAgent.get('/api/admin/products');
    expect(forbiddenGet.status).toBe(403);
    expect(forbiddenGet.body.error.code).toBe('FORBIDDEN');

    const forbiddenPost = await customerAgent
      .post('/api/admin/products')
      .field('name', 'Producto')
      .field('description', 'Desc')
      .field('priceCents', '1000')
      .attach('image', VALID_PNG_BUFFER, { filename: 'foto.png', contentType: 'image/png' });
    expect(forbiddenPost.status).toBe(403);
    expect(forbiddenPost.body.error.code).toBe('FORBIDDEN');
  });

  it('crea producto con imagen válida, normaliza nameSearch y sirve la imagen en /uploads', async () => {
    const admin = await loginAsAdmin();

    const createRes = await admin
      .post('/api/admin/products')
      .field('name', 'Café Térmico')
      .field('description', 'Vaso térmico de acero inoxidable')
      .field('priceCents', '1999')
      .attach('image', VALID_PNG_BUFFER, { filename: 'cafe.png', contentType: 'image/png' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.product).toMatchObject({
      name: 'Café Térmico',
      description: 'Vaso térmico de acero inoxidable',
      priceCents: 1999,
      active: true,
    });
    expect(createRes.body.product.imageUrl).toMatch(/^\/uploads\/.+\.png$/);

    const inDb = await prisma.product.findUnique({ where: { id: createRes.body.product.id } });
    expect(inDb?.nameSearch).toBe('cafe termico');

    const imgRes = await request(app).get(createRes.body.product.imageUrl);
    expect(imgRes.status).toBe(200);
    expect(Buffer.from(imgRes.body)).toEqual(VALID_PNG_BUFFER);
  });

  it('rechaza creación sin imagen y con archivo de texto renombrado a .jpg', async () => {
    const admin = await loginAsAdmin();

    const noImageRes = await admin
      .post('/api/admin/products')
      .field('name', 'Sin foto')
      .field('description', 'Producto sin imagen')
      .field('priceCents', '1500');
    expect(noImageRes.status).toBe(400);
    expect(noImageRes.body.error.code).toBe('VALIDATION_ERROR');

    const fakeImageRes = await admin
      .post('/api/admin/products')
      .field('name', 'Foto falsa')
      .field('description', 'Archivo de texto disfrazado')
      .field('priceCents', '1500')
      .attach('image', Buffer.from('esto no es un jpg real'), {
        filename: 'falso.jpg',
        contentType: 'image/jpeg',
      });
    expect(fakeImageRes.status).toBe(400);
    expect(fakeImageRes.body.error.code).toBe('INVALID_IMAGE');
  });

  it('rechaza imágenes mayores a 5 MB con IMAGE_TOO_LARGE', async () => {
    const admin = await loginAsAdmin();

    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024);
    VALID_PNG_BUFFER.copy(oversizedBuffer);

    const res = await admin
      .post('/api/admin/products')
      .field('name', 'Imagen pesada')
      .field('description', 'Supera el límite de 5 MB')
      .field('priceCents', '2500')
      .attach('image', oversizedBuffer, { filename: 'grande.png', contentType: 'image/png' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IMAGE_TOO_LARGE');
  });

  it('edita producto y al reemplazar la imagen borra el archivo anterior', async () => {
    const admin = await loginAsAdmin();

    const created = await admin
      .post('/api/admin/products')
      .field('name', 'Campera')
      .field('description', 'Versión inicial')
      .field('priceCents', '5000')
      .attach('image', VALID_PNG_BUFFER, { filename: 'vieja.png', contentType: 'image/png' });

    const productId = created.body.product.id;
    const oldImageKey = path.basename(created.body.product.imageUrl);

    const updated = await admin
      .put(`/api/admin/products/${productId}`)
      .field('name', 'Campera Impermeable')
      .field('description', 'Versión actualizada')
      .field('priceCents', '6500')
      .field('active', 'false')
      .attach('image', VALID_JPG_BUFFER, { filename: 'nueva.jpg', contentType: 'image/jpeg' });

    expect(updated.status).toBe(200);
    expect(updated.body.product).toMatchObject({
      id: productId,
      name: 'Campera Impermeable',
      priceCents: 6500,
      active: false,
    });
    expect(updated.body.product.imageUrl).toMatch(/^\/uploads\/.+\.jpg$/);

    // La imagen anterior fue eliminada del disco y la nueva se sirve correctamente
    await expect(fs.access(path.join(UPLOADS_DIR, oldImageKey))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    const newImgRes = await request(app).get(updated.body.product.imageUrl);
    expect(newImgRes.status).toBe(200);
  });

  it('archiva con DELETE (active = false) y GET lista tanto activos como archivados', async () => {
    const admin = await loginAsAdmin();

    const activeProd = await admin
      .post('/api/admin/products')
      .field('name', 'Producto Activo')
      .field('description', 'Sigue visible')
      .field('priceCents', '1000')
      .attach('image', VALID_PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' });

    const archivedProd = await admin
      .post('/api/admin/products')
      .field('name', 'Producto Archivado')
      .field('description', 'Se va a archivar')
      .field('priceCents', '2000')
      .attach('image', VALID_PNG_BUFFER, { filename: 'b.png', contentType: 'image/png' });

    const delRes = await admin.delete(`/api/admin/products/${archivedProd.body.product.id}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.product.active).toBe(false);

    const listRes = await admin.get('/api/admin/products');
    expect(listRes.status).toBe(200);
    expect(listRes.body.products).toHaveLength(2);

    const byId = new Map(
      listRes.body.products.map((p: { id: number; active: boolean }) => [p.id, p.active]),
    );
    expect(byId.get(activeProd.body.product.id)).toBe(true);
    expect(byId.get(archivedProd.body.product.id)).toBe(false);
  });
});
