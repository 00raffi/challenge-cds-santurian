import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';

/**
 * Error de negocio controlado.
 * Cualquier ruta puede lanzar `new AppError(400, 'VALIDATION_ERROR', '...')`
 * y el middleware global lo transforma en una respuesta JSON consistente.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'NOT_FOUND', 'Ruta no encontrada'));
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // 1. Errores de negocio lanzados explícitamente por nuestras rutas
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }

  // 2. Errores conocidos de Prisma (claves únicas duplicadas o registros inexistentes)
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Ya existe un registro con esos datos únicos',
        },
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Recurso no encontrado',
        },
      });
    }
  }

  // 3. Errores de subida de archivos (multer)
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: {
          code: 'IMAGE_TOO_LARGE',
          message: 'La imagen no puede superar los 5 MB',
        },
      });
    }
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: 'Error al procesar el archivo subido',
      },
    });
  }

  // 4. JSON malformado en el body del request
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'El cuerpo de la petición no es un JSON válido',
      },
    });
  }

  // 5. Error inesperado: lo logueamos en el servidor sin exponer detalles internos al cliente
  console.error('[Error inesperado]', err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Ocurrió un error interno en el servidor',
    },
  });
}
