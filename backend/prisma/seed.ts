import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const name = (process.env.ADMIN_NAME || 'Administrador').trim();
  const password = process.env.ADMIN_PASSWORD || 'admin1234';

  const passwordHash = await bcrypt.hash(password, 10);

  // upsert: si el admin ya existe no lo duplica; si no existe, lo crea
  const admin = await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      name,
      passwordHash,
      role: UserRole.ADMIN,
    },
  });

  console.log(`Seed completado. Admin disponible: username="${admin.username}" (id=${admin.id})`);
}

main()
  .catch((err) => {
    console.error('Error ejecutando seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
