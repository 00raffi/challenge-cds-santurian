import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { createAdminUser, resetDb } from './helpers.js';

const app = createApp();

describe('Etapa 1 — Autenticación (/api/auth)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('registra siempre como CUSTOMER, setea cookie httpOnly y habilita /me', async () => {
    const agent = request.agent(app);

    const registerRes = await agent.post('/api/auth/register').send({
      username: '  Ana_01 ',
      name: 'Ana García',
      password: 'password123',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user).toMatchObject({
      username: 'ana_01',
      name: 'Ana García',
      role: 'CUSTOMER',
    });

    const setCookie = registerRes.headers['set-cookie'] as string[] | undefined;
    expect(setCookie?.[0]).toContain('token=');
    expect(setCookie?.[0]).toContain('HttpOnly');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.username).toBe('ana_01');
    expect(meRes.body.user.role).toBe('CUSTOMER');
  });

  it('rechaza contraseña menor a 8 caracteres y username duplicado', async () => {
    const shortPassRes = await request(app).post('/api/auth/register').send({
      username: 'juan',
      name: 'Juan Pérez',
      password: '1234567',
    });
    expect(shortPassRes.status).toBe(400);
    expect(shortPassRes.body.error.code).toBe('VALIDATION_ERROR');

    const firstRes = await request(app).post('/api/auth/register').send({
      username: 'juan',
      name: 'Juan Pérez',
      password: 'password123',
    });
    expect(firstRes.status).toBe(201);

    const duplicateRes = await request(app).post('/api/auth/register').send({
      username: 'JUAN',
      name: 'Otro Juan',
      password: 'password123',
    });
    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.error.code).toBe('USERNAME_TAKEN');
  });

  it('permite iniciar sesión con credenciales válidas y rechaza clave incorrecta', async () => {
    await createAdminUser('admin', 'admin1234');
    const agent = request.agent(app);

    const badLogin = await agent.post('/api/auth/login').send({
      username: 'admin',
      password: 'clave-incorrecta',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const goodLogin = await agent.post('/api/auth/login').send({
      username: 'admin',
      password: 'admin1234',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.user).toMatchObject({
      username: 'admin',
      role: 'ADMIN',
    });

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe('ADMIN');
  });

  it('devuelve 401 en /me sin sesión activa', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('cierra sesión en /logout e invalida el siguiente /me', async () => {
    const agent = request.agent(app);

    await agent.post('/api/auth/register').send({
      username: 'sofia',
      name: 'Sofía',
      password: 'password123',
    });

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toEqual({ ok: true });

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
    expect(meAfterLogout.body.error.code).toBe('UNAUTHORIZED');
  });
});
