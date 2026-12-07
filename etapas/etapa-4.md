# Yo

# Gemini

## Etapa 4 — Carrito de Compras en Base de Datos

| | |
|---|---|
| **Objetivo** | Que los clientes (`CUSTOMER`) puedan agregar productos activos al carrito, modificar cantidades, quitar ítems y consultar subtotales y total persistidos en PostgreSQL, leyendo siempre precios y disponibilidad actuales desde la base de datos. |
| **Estado** | ✅ Completa |
| **Depende de** | Etapa 3 (catálogo activo y vista de detalle) y tabla `cart_items` creada en la Etapa 1. |
| **Habilita** | Etapa 5: el checkout con Stripe leerá directamente el carrito del usuario desde PostgreSQL y lo vaciará al confirmar el pago en el webhook. |
| **Requisitos de la letra que cubre** | Carrito persistido en BD (uno por usuario), agregar/modificar/quitar productos, cálculo de subtotales por ítem y total en USD sin impuestos ni envío, precios y disponibilidad (`active`) leídos siempre de la BD. |

### Qué se implementó

1. **Endpoints del carrito (`backend/src/routes/cart.ts` y `app.ts`):**
   - Router montado en `/api/cart`, protegido con `requireAuth` y `requireRole('CUSTOMER')` (un `ADMIN` recibe `403 FORBIDDEN`).
   - Helper `buildCartResponse(userId)`: consulta `cart_items` con `include: { product: true }` ordenado por `id ASC`, construye `imageUrl` vía `getImageUrl()` y calcula `subtotalCents`, `totalItems`, `totalCents` (`currency: "usd"`) y `hasUnavailableItems` usando siempre los precios y el estado `active` actuales de `products` (los ítems archivados tienen `subtotalCents: 0` y no suman al total).
   - `GET /api/cart`: devuelve el estado actual del carrito del usuario autenticado.
   - `POST /api/cart/items`: valida `productId` y `quantity` (por defecto `1`, entero ≥ `1`), verifica que el producto exista (`404`) y esté activo (`400 PRODUCT_UNAVAILABLE`), hace `prisma.cartItem.upsert` sobre `@@unique([userId, productId])` sumando la cantidad si ya estaba en el carrito, y devuelve el carrito actualizado.
   - `PATCH /api/cart/items/:productId`: valida `quantity >= 1`, verifica que el ítem exista en el carrito del usuario (`404 CART_ITEM_NOT_FOUND`) y que el producto siga activo (`400 PRODUCT_UNAVAILABLE`), actualiza la cantidad y devuelve el carrito actualizado.
   - `DELETE /api/cart/items/:productId`: elimina el ítem del carrito del usuario (incluso si el producto fue archivado) y devuelve el carrito actualizado (`404` si no existía).

2. **Frontend del carrito e integración (`frontend/src/`):**
   - `api.ts`: interfaces `CartItem` y `Cart`, más métodos `getCart()`, `addToCart()`, `updateCartItem()` y `removeCartItem()`.
   - `App.tsx`: contador `cartCount` en la barra de navegación (`Carrito (N)`) y ruta `/cart` habilitados únicamente para `CUSTOMER`.
   - `pages/CatalogPage.tsx`: botón `"Agregar"` en cada tarjeta para `CUSTOMER` con feedback breve (`"Agregado ✓"`), manteniendo el modo lectura para `ADMIN`.
   - `pages/ProductDetailPage.tsx`: selector de cantidad (≥ `1`), botón `"Agregar al carrito"` y confirmación con enlace directo a `/cart` para `CUSTOMER`.
   - `pages/CartPage.tsx` y `styles.css`: pantalla responsive con miniatura, enlace al detalle (si el producto está activo), precio unitario, controles `−` / `+`, subtotal por ítem, botón `"Quitar"`, aviso claro para productos archivados (`No disponible`) y resumen con total de unidades y total en USD.

3. **Tests automatizados (`backend/tests/cart.test.ts` — Vitest + Supertest):**
   - 5 tests enfocados sobre `ecommerce_test`: bloqueo `401`/`403` por sesión y rol, flujo completo `GET`/`POST` (con suma)/`PATCH`/`DELETE` con subtotales y total, aislamiento entre usuarios, precios y `active` tomados siempre desde BD (incluyendo cambio de precio y archivado posterior), y validación `400` para cantidades `< 1`.

### Estado en que queda el proyecto

- **Tests automatizados (`npm test`):** 5 suites / 24 tests en verde (`unit.test.ts`, `auth.test.ts`, `adminProducts.test.ts`, `products.test.ts` y `cart.test.ts`).
- **Compilación:** `backend` (`tsc`) y `frontend` (`tsc --noEmit && vite build`) sin errores.
- **Pendiente para la Etapa 5:** Stripe Checkout (`POST /api/checkout`), webhook idempotente (`POST /api/webhooks/stripe`), endpoints de órdenes pagadas (`/api/orders/*`) y pantallas de pago y órdenes (`OrdersPage` / `OrderDetailPage`).
