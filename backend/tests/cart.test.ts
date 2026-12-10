import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { normalizeSearch } from '../src/lib/text.js';
import { createAdminUser, resetDb } from './helpers.js';

const app = createApp();

async function registerCustomerAgent(username = 'cliente_cart') {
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
  await createAdminUser('admin_cart', 'admin1234');
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({
    username: 'admin_cart',
    password: 'admin1234',
  });
  expect(res.status).toBe(200);
  return agent;
}

async function seedProduct(data: {
  name: string;
  priceCents?: number;
  active?: boolean;
}) {
  return prisma.product.create({
    data: {
      name: data.name,
      nameSearch: normalizeSearch(data.name),
      description: 'Descripción de prueba',
      priceCents: data.priceCents ?? 1500,
      imageKey: 'cart-test.png',
      active: data.active ?? true,
    },
  });
}

describe('Etapa 4 — Carrito en BD (/api/cart)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('bloquea acceso sin sesión (401) y a usuarios ADMIN (403)', async () => {
    const anonRes = await request(app).get('/api/cart');
    expect(anonRes.status).toBe(401);
    expect(anonRes.body.error.code).toBe('UNAUTHORIZED');

    const admin = await loginAdminAgent();
    const adminRes = await admin.get('/api/cart');
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error.code).toBe('FORBIDDEN');
  });

  it('agrega productos, suma cantidades, actualiza y quita ítems calculando subtotales y total', async () => {
    const customer = await registerCustomerAgent();
    const p1 = await seedProduct({ name: 'Café Térmico', priceCents: 1500 });
    const p2 = await seedProduct({ name: 'Taza Cerámica', priceCents: 800 });

    const emptyRes = await customer.get('/api/cart');
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body).toEqual({
      items: [],
      totalItems: 0,
      totalCents: 0,
      currency: 'usd',
      hasUnavailableItems: false,
    });

    // Agrega p1 (cantidad por defecto = 1)
    const add1 = await customer.post('/api/cart/items').send({ productId: p1.id });
    expect(add1.status).toBe(200);
    expect(add1.body.totalItems).toBe(1);
    expect(add1.body.totalCents).toBe(1500);

    // Repetir p1 suma la cantidad (1 + 2 = 3)
    const add1Again = await customer
      .post('/api/cart/items')
      .send({ productId: p1.id, quantity: 2 });
    expect(add1Again.status).toBe(200);
    expect(add1Again.body.items).toHaveLength(1);
    expect(add1Again.body.items[0]).toMatchObject({
      productId: p1.id,
      name: 'Café Térmico',
      imageUrl: 'http://localhost:9000/products-test/cart-test.png',
      unitPriceCents: 1500,
      quantity: 3,
      subtotalCents: 4500,
      active: true,
    });

    // Agrega p2
    const add2 = await customer.post('/api/cart/items').send({ productId: p2.id, quantity: 2 });
    expect(add2.status).toBe(200);
    expect(add2.body.totalItems).toBe(5);
    expect(add2.body.totalCents).toBe(6100); // 4500 + 1600

    // PATCH cambia la cantidad de p1 a 2
    const patchRes = await customer.patch(`/api/cart/items/${p1.id}`).send({ quantity: 2 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.totalItems).toBe(4);
    expect(patchRes.body.totalCents).toBe(4600); // 3000 + 1600

    // DELETE quita p2
    const deleteRes = await customer.delete(`/api/cart/items/${p2.id}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.items).toHaveLength(1);
    expect(deleteRes.body.totalItems).toBe(2);
    expect(deleteRes.body.totalCents).toBe(3000);
  });

  it('mantiene el carrito aislado por usuario', async () => {
    const clienteA = await registerCustomerAgent('cliente_a');
    const clienteB = await registerCustomerAgent('cliente_b');
    const product = await seedProduct({ name: 'Mochila', priceCents: 5000 });

    await clienteA.post('/api/cart/items').send({ productId: product.id, quantity: 2 });

    const cartB = await clienteB.get('/api/cart');
    expect(cartB.status).toBe(200);
    expect(cartB.body.items).toEqual([]);

    const patchB = await clienteB.patch(`/api/cart/items/${product.id}`).send({ quantity: 1 });
    expect(patchB.status).toBe(404);
    expect(patchB.body.error.code).toBe('CART_ITEM_NOT_FOUND');

    const deleteB = await clienteB.delete(`/api/cart/items/${product.id}`);
    expect(deleteB.status).toBe(404);
    expect(deleteB.body.error.code).toBe('CART_ITEM_NOT_FOUND');
  });

  it('toma siempre precios y estado active desde la BD', async () => {
    const customer = await registerCustomerAgent();
    const active = await seedProduct({ name: 'Termo Acero', priceCents: 2000, active: true });
    const archived = await seedProduct({ name: 'Termo Viejo', priceCents: 1000, active: false });

    // No se puede agregar un producto archivado ni inexistente
    const addArchived = await customer.post('/api/cart/items').send({ productId: archived.id });
    expect(addArchived.status).toBe(400);
    expect(addArchived.body.error.code).toBe('PRODUCT_UNAVAILABLE');

    const addMissing = await customer.post('/api/cart/items').send({ productId: 999999 });
    expect(addMissing.status).toBe(404);
    expect(addMissing.body.error.code).toBe('PRODUCT_NOT_FOUND');

    // Agregamos el producto activo (2 x $20 = $40)
    await customer.post('/api/cart/items').send({ productId: active.id, quantity: 2 });

    // El admin actualiza el precio en BD a $25
    await prisma.product.update({ where: { id: active.id }, data: { priceCents: 2500 } });

    const afterPriceChange = await customer.get('/api/cart');
    expect(afterPriceChange.status).toBe(200);
    expect(afterPriceChange.body.items[0].unitPriceCents).toBe(2500);
    expect(afterPriceChange.body.items[0].subtotalCents).toBe(5000);
    expect(afterPriceChange.body.totalCents).toBe(5000);

    // El admin archiva el producto que ya estaba en el carrito
    await prisma.product.update({ where: { id: active.id }, data: { active: false } });

    const afterArchive = await customer.get('/api/cart');
    expect(afterArchive.status).toBe(200);
    expect(afterArchive.body.hasUnavailableItems).toBe(true);
    expect(afterArchive.body.items[0].active).toBe(false);
    expect(afterArchive.body.items[0].subtotalCents).toBe(0);
    expect(afterArchive.body.totalCents).toBe(0);

    // No se puede cambiar la cantidad de un ítem archivado, pero sí quitarlo
    const patchArchived = await customer
      .patch(`/api/cart/items/${active.id}`)
      .send({ quantity: 3 });
    expect(patchArchived.status).toBe(400);
    expect(patchArchived.body.error.code).toBe('PRODUCT_UNAVAILABLE');

    const removeArchived = await customer.delete(`/api/cart/items/${active.id}`);
    expect(removeArchived.status).toBe(200);
    expect(removeArchived.body.items).toEqual([]);
    expect(removeArchived.body.hasUnavailableItems).toBe(false);
  });

  it('rechaza cantidades fuera de rango (1..99) en POST y PATCH (400)', async () => {
    const customer = await registerCustomerAgent();
    const product = await seedProduct({ name: 'Cuaderno', priceCents: 900 });

    const badPost = await customer
      .post('/api/cart/items')
      .send({ productId: product.id, quantity: 0 });
    expect(badPost.status).toBe(400);
    expect(badPost.body.error.code).toBe('VALIDATION_ERROR');

    const overMaxPost = await customer
      .post('/api/cart/items')
      .send({ productId: product.id, quantity: 100 });
    expect(overMaxPost.status).toBe(400);
    expect(overMaxPost.body.error.code).toBe('VALIDATION_ERROR');

    await customer.post('/api/cart/items').send({ productId: product.id, quantity: 1 });

    const overAccumulatedPost = await customer
      .post('/api/cart/items')
      .send({ productId: product.id, quantity: 99 });
    expect(overAccumulatedPost.status).toBe(400);
    expect(overAccumulatedPost.body.error.code).toBe('VALIDATION_ERROR');

    const badPatch = await customer
      .patch(`/api/cart/items/${product.id}`)
      .send({ quantity: 0 });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.error.code).toBe('VALIDATION_ERROR');

    const overMaxPatch = await customer
      .patch(`/api/cart/items/${product.id}`)
      .send({ quantity: 100 });
    expect(overMaxPatch.status).toBe(400);
    expect(overMaxPatch.body.error.code).toBe('VALIDATION_ERROR');
  });
});
