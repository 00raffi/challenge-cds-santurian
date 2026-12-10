import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('Etapa 6 — Documentación OpenAPI / Swagger UI (/api/docs)', () => {
  it('expone la especificación OpenAPI 3.0 en GET /api/docs.json con todos los módulos', async () => {
    const res = await request(app).get('/api/docs.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.info?.title).toBe('CDS E-commerce API');
    expect(res.body.components?.securitySchemes?.cookieAuth).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: 'token',
    });

    const expectedPaths = [
      '/api/health',
      '/api/auth/register',
      '/api/auth/login',
      '/api/auth/logout',
      '/api/auth/me',
      '/api/products',
      '/api/products/{id}',
      '/api/admin/products',
      '/api/admin/products/{id}',
      '/api/cart',
      '/api/cart/items',
      '/api/cart/items/{productId}',
      '/api/checkout',
      '/api/checkout/cancel',
      '/api/webhooks/stripe',
      '/api/orders',
      '/api/orders/{id}',
    ];

    for (const routePath of expectedPaths) {
      expect(res.body.paths).toHaveProperty(routePath);
    }
  });

  it('sirve la interfaz HTML de Swagger UI en GET /api/docs/', async () => {
    const res = await request(app).get('/api/docs/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('Swagger UI');
  });
});
