# Yo

# Gemini

## Etapa 2 — Panel Admin de Productos y Subida de Imágenes

| | |
|---|---|
| **Objetivo** | Que el admin pueda crear, editar, activar y archivar productos subiendo una imagen validada. |
| **Estado** | ✅ Completa (commit `95091a2` + tests `4fffbb4`) |
| **Depende de** | Etapa 1 (sesión y `requireRole('ADMIN')`). |
| **Habilita** | Etapa 3: el catálogo del cliente necesita productos cargados y `name_search` poblado. |
| **Requisitos de la letra que cubre** | Panel admin protegido (ver/crear/editar), subida de imagen con validación de tipo y tamaño, imagen referenciada por `image_key` y no guardada en la BD. |

### Qué se implementó

1. **Normalización de búsqueda y almacenamiento desacoplado (`backend/src/lib/`):**
   - `text.ts`: función `normalizeSearch()` que elimina tildes y pasa a minúsculas (`"Café Térmico"` → `"cafe termico"`) para mantener sincronizada la columna `name_search`.
   - `storage.ts`: módulo aislado de almacenamiento de imágenes (`saveProductImage`, `getImageUrl`, `deleteProductImage`).
     - Valida extensión/MIME permitido (`JPG`, `PNG`, `WebP`) y los **magic bytes** reales del archivo para rechazar archivos renombrados.
     - Guarda las imágenes en `backend/uploads/` con nombre UUID y devuelve la clave (`image_key`) para PostgreSQL y su URL pública (`/uploads/<key>`).
     - En la Etapa 6 se reemplazará solo este archivo por MinIO/S3 sin modificar las rutas.
2. **Middleware de subida y manejo de errores (`backend/src/middlewares/`):**
   - `upload.ts`: configuración de `multer` en memoria (`memoryStorage`) con tope de **5 MB** y filtro de MIME types.
   - `error.ts`: soporte para `multer.MulterError` (`LIMIT_FILE_SIZE` → `400 IMAGE_TOO_LARGE`) manteniendo la respuesta de error uniforme.
3. **Endpoints CRUD de administración (`backend/src/routes/adminProducts.ts`):**
   - Protegidos en bloque con `requireAuth` + `requireRole('ADMIN')`.
   - `GET /api/admin/products`: devuelve todos los productos (activos y archivados) con `imageUrl`.
   - `POST /api/admin/products`: crea un producto con imagen obligatoria (`multipart/form-data`) y precio en centavos `> 0`. Si falla la BD, limpia la imagen recién subida.
   - `PUT /api/admin/products/:id`: actualiza datos, estado `active` opcional y permite reemplazar la imagen (borrando la imagen anterior al confirmar el cambio).
   - `DELETE /api/admin/products/:id`: realiza borrado lógico (`active = false`) para no romper referencias históricas de órdenes.
   - `app.ts`: sirve `/uploads` como estático y registra `/api/admin/products`.
4. **Frontend del panel admin (`frontend/src/`):**
   - `api.ts`: tipo `Product`, helper `formatUsd` y funciones `adminListProducts`, `adminCreateProduct`, `adminUpdateProduct` y `adminArchiveProduct`.
   - `pages/AdminProductsPage.tsx`: pantalla sencilla para crear productos con imagen, editar cargando directamente los datos de la fila y archivar/publicar desde el botón de cada fila.
   - `App.tsx` y `styles.css`: montaje de `AdminProductsPage` en `/admin/products` y estilos mínimos para filas de producto y badges `ACTIVO`/`ARCHIVADO`.
5. **Tests automatizados (`backend/tests/` — Vitest + Supertest):**
   - `storage.ts`: soporta `process.env.UPLOADS_DIR` para aislar subidas durante los tests sin tocar `backend/uploads/`.
   - `unit.test.ts` (3 tests): `normalizeSearch()` y validación de firmas reales de imagen (`storage.ts`).
   - `adminProducts.test.ts` (6 tests): acceso bloqueado (`401` sin sesión, `403` como `CUSTOMER`), creación con imagen válida (`201`, `nameSearch` normalizado e imagen accesible en `/uploads/...`), rechazo de falta de imagen / archivo renombrado / > 5 MB, edición reemplazando imagen (borrando la anterior), archivado lógico (`DELETE` → `active = false`) y listado completo (`GET`).

### Estado en que queda el proyecto

- **Permisos y validaciones verificados contra PostgreSQL:**
  - `CUSTOMER` recibe `403 FORBIDDEN` en `/api/admin/products`.
  - Creación sin imagen y creación con archivo de texto renombrado a `.jpg` rechazadas con `400`.
  - Creación con PNG válido devuelve `201`, guarda `name_search` normalizado y sirve la foto en `GET /uploads/...` (`200`).
  - Edición (`PUT`), archivado (`DELETE` → `active = false`) y listado completo incluyendo archivados (`GET`) funcionando.
- **Tests automatizados (`npm test`):** 3 suites / 14 tests en verde (`unit.test.ts`, `auth.test.ts` y `adminProducts.test.ts`) contra `ecommerce_test` y carpeta temporal de uploads.
- **Compilación:** `backend` (`tsc`) y `frontend` (`tsc --noEmit && vite build`) sin errores.
- **Pendiente para la Etapa 3:** catálogo público para usuarios logueados (`GET /api/products` paginado con búsqueda parcial por `name_search`, detalle `GET /api/products/:id` y pantallas `CatalogPage` / `ProductDetailPage`).
