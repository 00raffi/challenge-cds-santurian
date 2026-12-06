import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.js';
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

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);

  // Manejo uniforme de rutas inexistentes y errores (siempre al final)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
