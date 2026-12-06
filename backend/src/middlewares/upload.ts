import multer from 'multer';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '../lib/storage.js';
import { AppError } from './error.js';

/**
 * Middleware `multer` para recibir `multipart/form-data` con un campo `image`.
 * Usa `memoryStorage()` para que el buffer pueda enviarse igual a disco local o a S3/MinIO.
 */
export const uploadProductImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES[file.mimetype]) {
      return cb(new AppError(400, 'INVALID_IMAGE_TYPE', 'Solo se permiten imágenes JPG, PNG o WebP'));
    }
    cb(null, true);
  },
}).single('image');
