import { PrismaClient } from '@prisma/client';

// Instancia única de Prisma compartida por toda la aplicación para reutilizar conexiones a PostgreSQL.
export const prisma = new PrismaClient();
