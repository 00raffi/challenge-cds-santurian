import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { normalizeSearch } from '../src/lib/text.js';
import { resetDb } from './helpers.js';

const app = createApp();

async function registerCustomerAgent() {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    username: 'cliente_cat',
    name: 'Cliente Catálogo',
    password: 'password123',
  });
  expect(res.status).toBe(201);
  return agent;
}

async function seedProduct(data: {
  name: string;
  description?: string;
  priceCents?: number;
  active?: boolean;
}) {
  return prisma.product.create({
    data: {
      name: data.name,
      nameSearch: normalizeSearch(data.name),
      description: data.description ?? 'Descripción de prueba',
      priceCents: data.priceCents ?? 1500,
      imageKey: 'test-image.png',
      active: data.active ?? true,
    },
  });
}

describe('Etapa 3 — Catálogo de Productos (/api/products)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('bloquea listado y detalle sin sesión activa (401)', async () => {
    const product = await seedProduct({ name: 'Taza' });

    const listRes = await request(app).get('/api/products');
    expect(listRes.status).toBe(401);
    expect(listRes.body.error.code).toBe('UNAUTHORIZED');

    const detailRes = await request(app).get(`/api/products/${product.id}`);
    expect(detailRes.status).toBe(401);
    expect(detailRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('lista únicamente productos activos y expone imageUrl', async () => {
    const customer = await registerCustomerAgent();
    const active = await seedProduct({ name: 'Mochila Urbana', priceCents: 4500, active: true });
    await seedProduct({ name: 'Producto Archivado', priceCents: 3000, active: false });

    const res = await customer.get('/api/products');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      id: active.id,
      name: 'Mochila Urbana',
      priceCents: 4500,
      imageUrl: 'http://localhost:9000/products-test/test-image.png',
      active: true,
    });
  });

  it('busca por nombre de forma parcial sin distinguir mayúsculas ni tildes', async () => {
    const customer = await registerCustomerAgent();
    await seedProduct({ name: 'Café Térmico' });
    await seedProduct({ name: 'Mate de Calabaza' });
    await seedProduct({ name: 'Café Archivado', active: false });

    const resLower = await customer.get('/api/products').query({ search: 'cafe' });
    expect(resLower.status).toBe(200);
    expect(resLower.body.items.map((p: { name: string }) => p.name)).toEqual(['Café Térmico']);

    const resUpper = await customer.get('/api/products').query({ search: 'TERMICO' });
    expect(resUpper.status).toBe(200);
    expect(resUpper.body.items.map((p: { name: string }) => p.name)).toEqual(['Café Térmico']);
  });

  it('pagina resultados y acota pageSize/page sin devolver error', async () => {
    const customer = await registerCustomerAgent();
    for (let i = 1; i <= 5; i++) {
      await seedProduct({ name: `Producto ${i}` });
    }

    const page1 = await customer.get('/api/products').query({ page: '1', pageSize: '2' });
    expect(page1.status).toBe(200);
    expect(page1.body).toMatchObject({
      page: 1,
      pageSize: 2,
      total: 5,
      totalPages: 3,
    });
    expect(page1.body.items).toHaveLength(2);

    const page3 = await customer.get('/api/products').query({ page: '3', pageSize: '2' });
    expect(page3.status).toBe(200);
    expect(page3.body.items).toHaveLength(1);

    const clamped = await customer
      .get('/api/products')
      .query({ page: '1000', pageSize: '1299999' });
    expect(clamped.status).toBe(200);
    expect(clamped.body).toMatchObject({
      items: [],
      page: 1000,
      pageSize: 50,
      total: 5,
      totalPages: 1,
    });
  });

  it('devuelve detalle de producto activo (200) y 404 para archivado o inexistente', async () => {
    const customer = await registerCustomerAgent();
    const active = await seedProduct({
      name: 'Botella Acero',
      description: 'Mantiene frío 24hs',
      priceCents: 2200,
      active: true,
    });
    const archived = await seedProduct({ name: 'Botella Vieja', active: false });

    const okRes = await customer.get(`/api/products/${active.id}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.product).toMatchObject({
      id: active.id,
      name: 'Botella Acero',
      description: 'Mantiene frío 24hs',
      priceCents: 2200,
    });

    const archivedRes = await customer.get(`/api/products/${archived.id}`);
    expect(archivedRes.status).toBe(404);
    expect(archivedRes.body.error.code).toBe('PRODUCT_NOT_FOUND');

    const missingRes = await customer.get('/api/products/999999');
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe('PRODUCT_NOT_FOUND');
  });
});
