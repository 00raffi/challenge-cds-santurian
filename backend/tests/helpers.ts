import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';

// Cabeceras válidas (magic bytes) mínimas para probar subidas sin guardar imágenes reales en el repo
export const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

export const VALID_JPG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
]);

export const VALID_WEBP_BUFFER = Buffer.from(
  'RIFF\x00\x00\x00\x00WEBP\x00\x00\x00\x00',
  'binary',
);

/**
 * Limpia todas las tablas de `ecommerce_test` en orden seguro por claves foráneas.
 */
export async function resetDb() {
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();
}

/**
 * Crea un usuario ADMIN directamente en la base de prueba para tests de rutas protegidas.
 */
export async function createAdminUser(
  username = 'admin',
  password = 'admin1234',
  name = 'Administrador',
) {
  const passwordHash = await bcrypt.hash(password, 4);
  return prisma.user.create({
    data: {
      username: username.toLowerCase(),
      name,
      passwordHash,
      role: UserRole.ADMIN,
    },
  });
}
