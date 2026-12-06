import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from './error.js';

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

// Extendemos el tipo Request de Express para tener `req.user` tipado en las rutas protegidas
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const AUTH_COOKIE_NAME = 'token';
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Falta configurar JWT_SECRET en .env');
  }
  return secret;
}

interface JwtPayload {
  userId: number;
}

export function setAuthCookie(res: Response, user: AuthUser) {
  const token = jwt.sign({ userId: user.id } satisfies JwtPayload, getJwtSecret(), {
    expiresIn: '7d',
  });

  // httpOnly impide que JavaScript del navegador lea la cookie (protección XSS).
  // sameSite: 'lax' evita que sitios externos disparen peticiones autenticadas (protección CSRF).
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_MS,
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

/**
 * Verifica que exista una cookie con JWT válido y carga el usuario real desde PostgreSQL.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== 'string') {
      throw new AppError(401, 'UNAUTHORIZED', 'Debés iniciar sesión para acceder');
    }

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, getJwtSecret()) as JwtPayload;
    } catch {
      throw new AppError(401, 'UNAUTHORIZED', 'Sesión inválida o expirada');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, username: true, name: true, role: true },
    });

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Usuario no encontrado');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Restringe una ruta a un rol puntual (ej. `requireRole('ADMIN')` o `requireRole('CUSTOMER')`).
 */
export function requireRole(role: UserRole) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Debés iniciar sesión para acceder'));
    }
    if (req.user.role !== role) {
      return next(new AppError(403, 'FORBIDDEN', 'No tenés permisos para realizar esta acción'));
    }
    next();
  };
}
