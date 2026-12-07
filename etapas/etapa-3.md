# Yo

# Gemini

## Etapa 3 — Catálogo de Productos y Vista de Detalle

| | |
|---|---|
| **Objetivo** | Que los usuarios autenticados puedan explorar productos activos, buscar por nombre sin distinguir mayúsculas ni tildes, navegar páginas y ver el detalle completo de un producto. |
| **Estado** | ✅ Completa (commit `a5f86d7` + ajustes `96ab369`) |
| **Depende de** | Etapa 2 (productos con imagen y `name_search` poblado). |
| **Habilita** | Etapa 4: el carrito se conecta directamente desde el catálogo y la ficha de detalle. |
| **Requisitos de la letra que cubre** | Listado de productos disponibles (solo `active = true`), detalle de producto, búsqueda por nombre, visualización de nombre, descripción, precio e imagen. |

### Qué se implementó

1. **Endpoints del catálogo (`backend/src/routes/products.ts` y `app.ts`):**
   - Router bajo `/api/products`, protegido con `requireAuth` (todo el sitio requiere iniciar sesión).
   - `GET /api/products?search=&page=1&pageSize=12`:
     - Filtra siempre `active = true`.
     - Normaliza `search` con `normalizeSearch()` y busca coincidencias parciales sobre `name_search` (sin distinguir mayúsculas ni tildes).
     - Acota parámetros de paginación sin devolver error (`page` mínimo `1`, `pageSize` por defecto `12` y máximo `50`). Si la página supera el total disponible, responde `items: []` sin ejecutar `OFFSET` innecesario.
     - Devuelve `{ items, page, pageSize, total, totalPages }` reutilizando `serializeProduct()`.
   - `GET /api/products/:id`: devuelve el producto solo si existe y está activo (`active = true`); en caso contrario responde `404 PRODUCT_NOT_FOUND`.
2. **Frontend del catálogo y detalle (`frontend/src/`):**
   - `api.ts`: interfaz `PaginatedProducts` y métodos `listProducts()` y `getProduct()`.
   - `pages/CatalogPage.tsx` (`/`): buscador por nombre (reinicia a página 1 + botón limpiar), selector de cantidad por página (`12`, `24` o `48`), grilla responsive de tarjetas con imagen/nombre/precio y paginación (`Anterior` / `Siguiente`).
   - `pages/ProductDetailPage.tsx` (`/products/:id`): vista de detalle con imagen grande, nombre, precio en USD, descripción completa y enlace para volver al catálogo.
   - `App.tsx` y `styles.css`: navegación de `/` y `/products/:id` habilitada tanto para `CUSTOMER` como para `ADMIN` (modo lectura del catálogo para previsualizar productos activos; `ADMIN` sigue aterrizando en `/admin/products` al iniciar sesión), más estilos responsive de grilla y ficha de detalle.
3. **Tests automatizados (`backend/tests/products.test.ts` — Vitest + Supertest):**
   - 5 tests enfocados cubriendo `401` sin sesión, ocultamiento de productos archivados, búsqueda parcial sin tildes/mayúsculas, paginación y acotado de `page`/`pageSize`, y detalle `200`/`404` según estado `active`.

4. **Datos de demo (`backend/prisma/seedDemo.ts`):**
   - `npm run db:seed:demo` carga 30 productos de ejemplo (28 activos y 2 archivados) con imágenes PNG generadas por código y guardadas mediante `storage.ts`, para probar búsqueda, paginación y que los archivados no aparezcan en el catálogo.
   - Es idempotente: si ya existe un producto con el mismo `name_search`, lo saltea.
   - Es opcional y solo para desarrollo/demo; no se usa en los tests.

### Estado en que queda el proyecto

- **Tests automatizados (`npm test`):** 4 suites / 19 tests en verde (`unit.test.ts`, `auth.test.ts`, `adminProducts.test.ts` y `products.test.ts`).
- **Compilación:** `backend` (`tsc`) y `frontend` (`tsc --noEmit && vite build`) sin errores.
- **Pendiente para la Etapa 4:** carrito de compras en PostgreSQL (`/api/cart/*` leyendo precios y `active` desde la BD), botones "Agregar al carrito" para `CUSTOMER` y pantalla `CartPage`.
