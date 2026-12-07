import 'dotenv/config';
import zlib from 'node:zlib';
import { PrismaClient } from '@prisma/client';
import { saveProductImage } from '../src/lib/storage.js';
import { normalizeSearch } from '../src/lib/text.js';

const prisma = new PrismaClient();

interface DemoProduct {
  name: string;
  description: string;
  priceCents: number;
  color: [number, number, number];
  active?: boolean;
}

const DEMO_PRODUCTS: DemoProduct[] = [
  { name: 'Café Térmico de Acero', description: 'Vaso térmico de doble pared de 450 ml. Mantiene bebidas calientes hasta 6 horas.', priceCents: 2490, color: [180, 83, 9] },
  { name: 'Cafetera Prensa Francesa', description: 'Prensa de vidrio borosilicato de 800 ml con filtro de acero inoxidable.', priceCents: 3450, color: [120, 53, 15] },
  { name: 'Molinillo de Café Manual', description: 'Muelas cónicas de cerámica con ajuste de molienda para espresso o filtrado.', priceCents: 2890, color: [146, 64, 14] },
  { name: 'Taza de Cerámica Artesanal', description: 'Taza esmaltada a mano de 320 ml, apta para microondas y lavavajillas.', priceCents: 1450, color: [194, 65, 12] },
  { name: 'Pava Eléctrica Cuello de Cisne', description: 'Control preciso de temperatura y pico vertedor ideal para café de especialidad.', priceCents: 6800, color: [55, 65, 81] },
  { name: 'Mate de Calabaza Forrado', description: 'Mate artesanal forrado en cuero vacuno con virola de acero inoxidable.', priceCents: 2200, color: [21, 128, 61] },
  { name: 'Bombilla Pico de Loro', description: 'Bombilla de acero inoxidable pulido con filtro ranurado desarmable.', priceCents: 950, color: [100, 116, 139] },
  { name: 'Termo Inoxidable 1 Litro', description: 'Aislamiento al vacío con tapón cebador. Conserva agua caliente 24 horas.', priceCents: 4990, color: [22, 101, 52] },
  { name: 'Lámpara LED de Escritorio', description: 'Brazo articulado, 3 temperaturas de color y regulador táctil de intensidad.', priceCents: 4200, color: [202, 138, 4] },
  { name: 'Teclado Mecánico Compacto', description: 'Formato 75%, switches táctiles silenciosos y retroiluminación blanca.', priceCents: 8900, color: [30, 41, 59] },
  { name: 'Mouse Inalámbrico Ergonómico', description: 'Conexión Bluetooth y receptor USB, batería recargable por USB-C.', priceCents: 3900, color: [51, 65, 85] },
  { name: 'Auriculares Inalámbricos Studio', description: 'Cancelación activa de ruido y hasta 30 horas de autonomía continua.', priceCents: 12900, color: [37, 99, 235] },
  { name: 'Soporte de Aluminio para Laptop', description: 'Eleva la pantalla a altura ergonómica y mejora la ventilación del equipo.', priceCents: 3100, color: [71, 85, 105] },
  { name: 'Hub USB-C 7 en 1', description: 'Incluye HDMI 4K, 3 puertos USB 3.0, lector SD/microSD y carga PD 100W.', priceCents: 4500, color: [29, 78, 216] },
  { name: 'Webcam Full HD 1080p', description: 'Lente gran angular con corrección automática de luz y tapa de privacidad.', priceCents: 5400, color: [15, 23, 42] },
  { name: 'Micrófono Condensador USB', description: 'Patrón cardioide ideal para videollamadas, clases y grabación de voz.', priceCents: 7400, color: [67, 56, 202] },
  { name: 'Alfombrilla de Escritorio XL', description: 'Superficie de tela microtexturizada de 80x35 cm con base antideslizante.', priceCents: 1850, color: [31, 41, 55] },
  { name: 'Batería Portátil 20000 mAh', description: 'Carga rápida de 22.5W con dos salidas USB-A y una salida USB-C.', priceCents: 4490, color: [14, 116, 144] },
  { name: 'Cargador GaN 65W USB-C', description: 'Tamaño ultracompacto con 3 puertos para cargar laptop y teléfono a la vez.', priceCents: 3800, color: [8, 145, 178] },
  { name: 'Mochila Urbana Antirrobo 20L', description: 'Tela impermeable, compartimento acolchado para laptop de 16" y bolsillo oculto.', priceCents: 6400, color: [17, 24, 39] },
  { name: 'Bolso Organizador de Cables', description: 'Estuche rígido compacto con divisiones elásticas para viajes y oficina.', priceCents: 1690, color: [75, 85, 99] },
  { name: 'Botella Térmica Deportiva 750ml', description: 'Tapa a rosca antiderrame, libre de BPA, mantiene el frío por 24 horas.', priceCents: 2150, color: [2, 132, 199] },
  { name: 'Cuaderno Tapa Dura Punteado', description: '160 páginas de papel marfil de 100 g/m², elástico de cierre y señalador.', priceCents: 1250, color: [124, 58, 237] },
  { name: 'Set de Bolígrafos Gel 0.5mm', description: 'Pack de 6 bolígrafos de secado rápido y trazo suave en tinta negra y azul.', priceCents: 850, color: [91, 33, 182] },
  { name: 'Sillón Ergonómico de Oficina', description: 'Respaldo de malla transpirable, soporte lumbar regulable y apoyabrazos 3D.', priceCents: 18900, color: [30, 58, 138] },
  { name: 'Reloj Despertador Minimalista', description: 'Display LED regulable con temperatura ambiente y alarma progresiva.', priceCents: 2350, color: [153, 27, 27] },
  { name: 'Parlante Bluetooth Portátil', description: 'Sonido 360°, resistencia al agua IPX7 y 12 horas de reproducción.', priceCents: 5200, color: [190, 24, 93] },
  { name: 'Remera de Algodón Orgánico', description: 'Corte clásico unisex en algodón peinado 100%, suave y respirable.', priceCents: 2600, color: [13, 148, 136] },
  // 2 productos archivados para verificar que aparecen en /admin/products pero no en / (catálogo)
  { name: 'Café Edición Limitada (Archivado)', description: 'Lote estacional fuera de catálogo público para pruebas de administración.', priceCents: 2990, color: [107, 114, 128], active: false },
  { name: 'Agenda 2025 (Archivada)', description: 'Producto de temporada anterior archivado para verificar el filtrado del catálogo.', priceCents: 1100, color: [156, 163, 175], active: false },
];

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Genera un PNG válido de 64x48 (relación 4:3) con un degradado suave usando solo `node:zlib`.
 */
function createSamplePng([r, g, b]: [number, number, number]): Buffer {
  const width = 64;
  const height = 48;
  const raw = Buffer.alloc((width * 3 + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0; // filtro None
    const factor = 0.85 + (y / height) * 0.3;
    for (let x = 0; x < width; x++) {
      const offset = rowStart + 1 + x * 3;
      const inFrame = x > 6 && x < width - 7 && y > 6 && y < height - 7;
      const mult = inFrame ? factor : factor * 0.78;
      raw[offset] = Math.min(255, Math.round(r * mult));
      raw[offset + 1] = Math.min(255, Math.round(g * mult));
      raw[offset + 2] = Math.min(255, Math.round(b * mult));
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 2; // RGB

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  let created = 0;
  let skipped = 0;

  for (const item of DEMO_PRODUCTS) {
    const nameSearch = normalizeSearch(item.name);
    const existing = await prisma.product.findFirst({ where: { nameSearch } });

    if (existing) {
      skipped++;
      continue;
    }

    const imageKey = await saveProductImage({
      buffer: createSamplePng(item.color),
      mimetype: 'image/png',
    });

    await prisma.product.create({
      data: {
        name: item.name,
        nameSearch,
        description: item.description,
        priceCents: item.priceCents,
        imageKey,
        active: item.active ?? true,
      },
    });
    created++;
  }

  console.log(
    `Seed demo completado: ${created} productos creados, ${skipped} ya existían (total catálogo demo: ${DEMO_PRODUCTS.length}).`,
  );
}

main()
  .catch((err) => {
    console.error('Error ejecutando seed demo:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
