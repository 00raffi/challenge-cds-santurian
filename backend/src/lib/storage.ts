import crypto from 'node:crypto';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { AppError } from '../middlewares/error.js';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

let s3Client: S3Client | null = null;
const readyBuckets = new Map<string, Promise<void>>();

function getS3Endpoint(): string {
  return (process.env.S3_ENDPOINT || 'http://localhost:9000').replace(/\/+$/, '');
}

function getS3PublicUrl(): string {
  return (process.env.S3_PUBLIC_URL || getS3Endpoint()).replace(/\/+$/, '');
}

export function getS3Bucket(): string {
  return process.env.S3_BUCKET || 'products';
}

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      endpoint: getS3Endpoint(),
      region: process.env.S3_REGION || 'us-east-1',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
        secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin123',
      },
      // MinIO local usa rutas /bucket/key en vez de subdominio bucket.host
      forcePathStyle: true,
    });
  }
  return s3Client;
}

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

function isBucketNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.$metadata?.httpStatusCode === 404 ||
    e.name === 'NotFound' ||
    e.name === 'NoSuchBucket'
  );
}

/**
 * Asegura que el bucket exista en MinIO/S3 y tenga política pública de solo lectura
 * (`s3:GetObject`) para que el navegador pueda cargar las imágenes en `<img>`.
 * Se ejecuta una sola vez por bucket y queda cacheado en memoria.
 */
export async function ensureBucket(bucket = getS3Bucket()): Promise<void> {
  const existing = readyBuckets.get(bucket);
  if (existing) return existing;

  const initPromise = (async () => {
    const s3 = getS3Client();
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (err) {
      if (!isBucketNotFoundError(err)) {
        throw err;
      }
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    }

    const publicReadPolicy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: '*',
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${bucket}/*`],
        },
      ],
    };

    await s3.send(
      new PutBucketPolicyCommand({
        Bucket: bucket,
        Policy: JSON.stringify(publicReadPolicy),
      }),
    );
  })().catch((err) => {
    readyBuckets.delete(bucket);
    throw err;
  });

  readyBuckets.set(bucket, initPromise);
  return initPromise;
}

/**
 * Módulo de almacenamiento desacoplado sobre S3 / MinIO.
 * Las rutas de productos solo interactúan con estas 3 funciones y guardan `image_key` en BD.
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
  const bucket = getS3Bucket();

  try {
    await ensureBucket(bucket);
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: imageKey,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );
  } catch (err) {
    console.error('[Storage] Error subiendo imagen a S3/MinIO:', err);
    throw new AppError(502, 'STORAGE_ERROR', 'No se pudo almacenar la imagen del producto');
  }

  return imageKey;
}

export function getImageUrl(imageKey: string): string {
  return `${getS3PublicUrl()}/${getS3Bucket()}/${imageKey}`;
}

export async function deleteProductImage(imageKey: string): Promise<void> {
  try {
    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: getS3Bucket(),
        Key: imageKey,
      }),
    );
  } catch (err) {
    console.error('[Storage] No se pudo borrar imagen anterior en S3/MinIO:', err);
  }
}

/**
 * Vacía todos los objetos de un bucket (usado por `tests/globalSetup.ts` en `products-test`).
 */
export async function clearBucket(bucket = getS3Bucket()): Promise<void> {
  await ensureBucket(bucket);
  const s3 = getS3Client();
  let continuationToken: string | undefined;

  do {
    const list = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );

    const keys = (list.Contents ?? [])
      .map((obj) => obj.Key)
      .filter((key): key is string => Boolean(key));

    if (keys.length > 0) {
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })) },
        }),
      );
    }

    continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (continuationToken);
}
