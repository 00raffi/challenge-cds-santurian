import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://cds:cds_password@localhost:5432/ecommerce_test';

export const TEST_UPLOADS_DIR = path.join(os.tmpdir(), 'cds-ecommerce-test-uploads');

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['./tests/globalSetup.ts'],
    // Los tests de integración comparten `ecommerce_test` y limpian tablas en `beforeEach`.
    // Correr los archivos en secuencia evita colisiones entre suites.
    fileParallelism: false,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
      JWT_SECRET: 'cds-test-jwt-secret',
      FRONTEND_URL: 'http://localhost:5173',
      UPLOADS_DIR: TEST_UPLOADS_DIR,
      STRIPE_SECRET_KEY: 'sk_test_cds_vitest_dummy',
      STRIPE_WEBHOOK_SECRET: 'whsec_cds_vitest_dummy',
    },
  },
});
