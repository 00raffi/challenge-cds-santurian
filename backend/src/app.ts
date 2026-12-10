import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from './lib/openapi.js';
import { authRouter } from './routes/auth.js';
import { productsRouter } from './routes/products.js';
import { adminProductsRouter } from './routes/adminProducts.js';
import { cartRouter } from './routes/cart.js';
import { checkoutRouter, stripeWebhookHandler } from './routes/checkout.js';
import { ordersRouter } from './routes/orders.js';
import { errorHandler, notFoundHandler } from './middlewares/error.js';

export function createApp() {
  const app = express();
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

  // CORS con `credentials: true` permite que el navegador envíe y reciba cookies httpOnly
  app.use(
    cors({
      origin: frontendUrl,
      credentials: true,
    }),
  );

  // El webhook de Stripe DEBE ir antes de `express.json()` para verificar la firma con el body crudo
  app.post(
    '/api/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    stripeWebhookHandler,
  );

  app.use(cookieParser());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Documentación OpenAPI 3.0 y Swagger UI (pública para consultar el contrato de la API)
  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use('/api/auth', authRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/admin/products', adminProductsRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/checkout', checkoutRouter);
  app.use('/api/orders', ordersRouter);

  // Manejo uniforme de rutas inexistentes y errores (siempre al final)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
