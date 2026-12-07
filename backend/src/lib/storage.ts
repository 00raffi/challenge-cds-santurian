import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../middlewares/error.js';

export const UPLOADS_DIR = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(import.meta.dirname, '../../uploads');
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * Valida la firma real de bytes (magic bytes) del archivo para confirmar que sea
 * realmente JPG, PNG o WebP y no un archivo cualquiera renombrado.
 */
function hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
}

/**
 * Módulo de almacenamiento desacoplado.
 * Hoy guarda las imágenes en disco local (`backend/uploads/`); en la Etapa 6
 * se reemplaza solo la implementación interna por MinIO/S3 sin tocar las rutas.
 */
export async function saveProductImage(file: {
  buffer: Buffer;
  mimetype: string;
}): Promise<string> {
  const extension = ALLOWED_IMAGE_MIME_TYPES[file.mimetype];
  if (!extension || !hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new AppError(400, 'INVALID_IMAGE', 'La imagen debe ser un archivo JPG, PNG o WebP válido');
  }

  const imageKey = `${crypto.randomUUID()}${extension}`;
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOADS_DIR, imageKey), file.buffer);

  return imageKey;
}

export function getImageUrl(imageKey: string): string {
  return `/uploads/${imageKey}`;
}

export async function deleteProductImage(imageKey: string): Promise<void> {
  try {
    await fs.unlink(path.join(UPLOADS_DIR, imageKey));
  } catch (err) {
    // Si el archivo ya no existe en disco, no interrumpimos la operación
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('[Storage] No se pudo borrar imagen anterior:', err);
    }
  }
}
