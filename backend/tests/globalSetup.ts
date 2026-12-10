import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { clearBucket } from '../src/lib/storage.js';
import { TEST_DATABASE_URL, TEST_S3_BUCKET } from '../vitest.config.js';

/**
 * Se ejecuta una sola vez antes de toda la suite:
 * 1. Crea la base `ecommerce_test` si todavía no existe en PostgreSQL.
 * 2. Aplica las migraciones de Prisma sobre esa base de prueba.
 * 3. Prepara y limpia el bucket aislado `products-test` en MinIO antes y después de correr los tests.
 */
export default async function globalSetup() {
  const testUrl = new URL(TEST_DATABASE_URL);
  const dbName = testUrl.pathname.replace(/^\//, '');
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Nombre de base de test inválido: ${dbName}`);
  }

  const maintenanceUrl = new URL(TEST_DATABASE_URL);
  maintenanceUrl.pathname = '/postgres';

  const prisma = new PrismaClient({
    datasources: { db: { url: maintenanceUrl.toString() } },
  });

  try {
    const existing = await prisma.$queryRawUnsafe<{ datname: string }[]>(
      'SELECT datname FROM pg_database WHERE datname = $1',
      dbName,
    );
    if (existing.length === 0) {
      await prisma.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await prisma.$disconnect();
  }

  const backendDir = path.resolve(import.meta.dirname, '..');
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });

  await clearBucket(TEST_S3_BUCKET);

  return async () => {
    await clearBucket(TEST_S3_BUCKET);
  };
}
