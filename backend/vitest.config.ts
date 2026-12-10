import { defineConfig } from 'vitest/config';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://cds:cds_password@localhost:5432/ecommerce_test';

export const TEST_S3_BUCKET = process.env.TEST_S3_BUCKET || 'products-test';
export const TEST_S3_ENDPOINT = process.env.S3_ENDPOINT || 'http://localhost:9000';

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
      S3_ENDPOINT: TEST_S3_ENDPOINT,
      S3_PUBLIC_URL: TEST_S3_ENDPOINT,
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY: process.env.S3_ACCESS_KEY || 'minioadmin',
      S3_SECRET_KEY: process.env.S3_SECRET_KEY || 'minioadmin123',
      S3_BUCKET: TEST_S3_BUCKET,
      STRIPE_SECRET_KEY: 'sk_test_cds_vitest_dummy',
      STRIPE_WEBHOOK_SECRET: 'whsec_cds_vitest_dummy',
    },
  },
});
