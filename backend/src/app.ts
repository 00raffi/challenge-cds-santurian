import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { UPLOADS_DIR } from './lib/storage.js';
import { authRouter } from './routes/auth.js';
import { productsRouter } from './routes/products.js';
import { adminProductsRouter } from './routes/adminProducts.js';
import { cartRouter } from './routes/cart.js';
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

  app.use(cookieParser());
  app.use(express.json());

  // Sirve las imágenes subidas en disco local (en Etapa 6 pasarán a MinIO/S3)
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/admin/products', adminProductsRouter);
  app.use('/api/cart', cartRouter);

  // Manejo uniforme de rutas inexistentes y errores (siempre al final)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
