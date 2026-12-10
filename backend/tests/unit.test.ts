import { describe, expect, it } from 'vitest';
import { normalizeSearch } from '../src/lib/text.js';
import {
  deleteProductImage,
  getImageUrl,
  getS3Bucket,
  saveProductImage,
} from '../src/lib/storage.js';
import { AppError } from '../src/middlewares/error.js';
import { VALID_JPG_BUFFER, VALID_PNG_BUFFER, VALID_WEBP_BUFFER } from './helpers.js';

describe('Unit — normalizeSearch', () => {
  it('quita tildes, pasa a minúsculas y recorta espacios', () => {
    expect(normalizeSearch('  Café Térmico  ')).toBe('cafe termico');
    expect(normalizeSearch('Mochila Urbana 20L')).toBe('mochila urbana 20l');
    expect(normalizeSearch('Ñandú Árabe')).toBe('nandu arabe');
  });
});

describe('Unit — storage.ts (MinIO / S3)', () => {
  it('sube imágenes PNG, JPG y WebP válidas a MinIO, devuelve URL pública y permite borrarlas', async () => {
    const cases = [
      { buffer: VALID_PNG_BUFFER, mimetype: 'image/png', ext: '.png' },
      { buffer: VALID_JPG_BUFFER, mimetype: 'image/jpeg', ext: '.jpg' },
      { buffer: VALID_WEBP_BUFFER, mimetype: 'image/webp', ext: '.webp' },
    ];

    for (const item of cases) {
      const key = await saveProductImage(item);
      expect(key.endsWith(item.ext)).toBe(true);

      const url = getImageUrl(key);
      expect(url).toBe(`http://localhost:9000/${getS3Bucket()}/${key}`);

      const res = await fetch(url);
      expect(res.status).toBe(200);
      expect(Buffer.from(await res.arrayBuffer())).toEqual(item.buffer);

      await deleteProductImage(key);
      const deletedRes = await fetch(url);
      expect(deletedRes.status).toBe(404);
    }
  });

  it('rechaza archivos de texto renombrados y MIME types no permitidos', async () => {
    const fakeJpg = Buffer.from('esto es texto plano, no una imagen jpg');

    await expect(
      saveProductImage({ buffer: fakeJpg, mimetype: 'image/jpeg' }),
    ).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 400,
      code: 'INVALID_IMAGE',
    });

    await expect(
      saveProductImage({ buffer: VALID_PNG_BUFFER, mimetype: 'application/pdf' }),
    ).rejects.toMatchObject<Partial<AppError>>({
      statusCode: 400,
      code: 'INVALID_IMAGE',
    });
  });
});
