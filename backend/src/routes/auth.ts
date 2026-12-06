import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { clearAuthCookie, requireAuth, setAuthCookie } from '../middlewares/auth.js';
import { AppError } from '../middlewares/error.js';

export const authRouter = Router();

const USERNAME_REGEX = /^[a-z0-9._-]{3,30}$/;

function normalizeUsername(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

// POST /api/auth/register — Registro público (siempre crea CUSTOMER)
authRouter.post('/register', async (req, res, next) => {
  try {
    const username = normalizeUsername(req.body?.username);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_REGEX.test(username)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'El usuario debe tener entre 3 y 30 caracteres (solo letras, números, punto, guion o guion bajo)',
      );
    }

    if (name.length < 2 || name.length > 80) {
      throw new AppError(400, 'VALIDATION_ERROR', 'El nombre debe tener entre 2 y 80 caracteres');
    }

    if (password.length < 8) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'La contraseña debe tener al menos 8 caracteres',
      );
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      throw new AppError(409, 'USERNAME_TAKEN', 'Ese nombre de usuario ya está en uso');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        username,
        name,
        passwordHash,
        role: UserRole.CUSTOMER,
      },
      select: { id: true, username: true, name: true, role: true },
    });

    setAuthCookie(res, user);
    return res.status(201).json({ user });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login — Inicio de sesión con username + password
authRouter.post('/login', async (req, res, next) => {
  try {
    const username = normalizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Ingresá usuario y contraseña');
    }

    const found = await prisma.user.findUnique({ where: { username } });
    if (!found) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Usuario o contraseña incorrectos');
    }

    const validPassword = await bcrypt.compare(password, found.passwordHash);
    if (!validPassword) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Usuario o contraseña incorrectos');
    }

    const user = {
      id: found.id,
      username: found.username,
      name: found.name,
      role: found.role,
    };

    setAuthCookie(res, user);
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout — Cierra la sesión borrando la cookie httpOnly
authRouter.post('/logout', requireAuth, (_req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

// GET /api/auth/me — Devuelve el usuario logueado actual (usado por React al cargar la web)
authRouter.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});
