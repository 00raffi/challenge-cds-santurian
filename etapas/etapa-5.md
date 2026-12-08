# Yo

# Gemini

## Etapa 5 — Stripe Checkout, Webhook y Órdenes

| | |
|---|---|
| **Objetivo** | Permitir que los clientes (`CUSTOMER`) paguen su carrito con Stripe Checkout en modo test (USD), confirmar el pago de forma segura e idempotente mediante webhook vaciando el carrito y permitir consultar el historial y detalle de sus órdenes pagadas (`PAID`). |
| **Estado** | ✅ Completa |
| **Depende de** | Etapa 4 (carrito persistido en BD) y tablas `orders` / `order_items` creadas en la Etapa 1. |
| **Habilita** | Etapa 6 (opcionales: MinIO/S3, documentación OpenAPI/Swagger y README final). Con esta etapa quedan cubiertos todos los requisitos obligatorios de la letra. |
| **Requisitos de la letra que cubre** | Checkout con Stripe en modo test (USD), precios y disponibilidad tomados siempre desde BD, orden `PENDING` → `PAID` congelando nombre y precio de cada producto, eliminación de la orden `PENDING` con carrito intacto ante cancelación/fallo/expiración, confirmación por webhook firmado e idempotente, vaciado de carrito tras pago exitoso, listado y detalle de órdenes propias para `CUSTOMER` (`ADMIN` sin acceso). |

### Qué se implementó

1. **Integración con Stripe (`backend/src/lib/stripe.ts` y `backend/.env.example`):**
   - Se incorporó el SDK oficial `stripe` y las variables `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`.
   - Módulo aislado `stripeService` con `createCheckoutSession(...)` (modo `payment`, moneda `usd`, `metadata.orderId` y `metadata.userId`, URLs de retorno `/checkout/success` y `/checkout/cancel`) y `constructWebhookEvent(rawBody, signature)` para verificar la firma criptográfica del webhook.

2. **Endpoints de checkout y webhook (`backend/src/routes/checkout.ts` y `app.ts`):**
   - `POST /api/webhooks/stripe` montado en `app.ts` **antes** de `express.json()` usando `express.raw({ type: 'application/json' })` para validar `stripe-signature` sobre el payload crudo:
     - Ante `checkout.session.completed` o `checkout.session.async_payment_succeeded` (con `payment_status === 'paid'`): ejecuta una transacción (`prisma.$transaction`) con transición atómica `PENDING` → `PAID` (idempotente ante reenvíos de Stripe), guarda `stripePaymentIntentId` y vacía `cart_items` del usuario.
     - Ante `checkout.session.expired` o `checkout.session.async_payment_failed`: elimina la orden `PENDING` y deja el carrito intacto.
   - `POST /api/checkout` (`CUSTOMER`): valida carrito no vacío (`400 EMPTY_CART`) y todos los productos activos (`400 PRODUCT_UNAVAILABLE`), crea la `Order` en estado `PENDING` + `OrderItem`s congelando nombre y precio desde BD, crea la Checkout Session en Stripe y devuelve `{ url, orderId }`. Si Stripe falla, elimina la orden `PENDING`, deja el carrito intacto y responde `502 PAYMENT_PROVIDER_ERROR`.
   - `POST /api/checkout/cancel` (`CUSTOMER`): elimina la orden propia si coincide `stripeSessionId`, `userId` y `status = 'PENDING'` (sin tocar órdenes `PAID` ni el carrito).

3. **Endpoints de órdenes (`backend/src/routes/orders.ts`):**
   - Router montado en `/api/orders`, protegido con `requireAuth` y `requireRole('CUSTOMER')` (`ADMIN` recibe `403 FORBIDDEN`).
   - `GET /api/orders`: lista únicamente las órdenes propias con `status = 'PAID'` (más recientes primero), incluyendo los ítems congelados. Si se pasa `?sessionId=...` y aún no aparece `PAID`, devuelve además `pending: true/false` indicando si existe una sesión propia en estado `PENDING` (sin exponer datos de órdenes pendientes ni ajenas).
   - `GET /api/orders/:id`: devuelve el detalle de una orden propia `PAID` con sus `order_items` congelados (`404 ORDER_NOT_FOUND` si no existe, es de otro usuario o sigue `PENDING`).

4. **Frontend de pago y órdenes (`frontend/src/`):**
   - `api.ts`: interfaces `Order` y `OrderItem`, helper `formatDateTime`, y métodos `createCheckout()`, `cancelCheckout()`, `listOrders()` y `getOrder()`.
   - `pages/CartPage.tsx`: botón `"Pagar con Stripe"` en el resumen del carrito (deshabilitado si hay productos no disponibles o mientras redirige).
   - `pages/CheckoutSuccessPage.tsx` (`/checkout/success`): espera brevemente la confirmación asíncrona del webhook sincronizando el contador del carrito, muestra enlaces directos al detalle de la orden y a `/orders`, y redirige a `/orders` si falta `session_id` o si la sesión no corresponde al usuario (`!pending`).
   - `pages/CheckoutCancelPage.tsx` (`/checkout/cancel`): avisa al backend (`POST /api/checkout/cancel`) para limpiar la orden `PENDING` e informa que el carrito sigue intacto.
   - `pages/OrdersPage.tsx` (`/orders`) y `pages/OrderDetailPage.tsx` (`/orders/:id`): historial de órdenes pagadas y detalle con precios congelados.
   - `pages/AdminProductsPage.tsx`: filtro rápido por nombre en el listado del panel admin (sin distinguir mayúsculas ni tildes).
   - `App.tsx` y `styles.css`: enlace `"Mis órdenes"` en la barra superior y rutas de checkout/órdenes exclusivas para `CUSTOMER`.

5. **Tests automatizados (`backend/tests/checkout.test.ts` — Vitest + Supertest):**
   - 5 tests enfocados sobre `ecommerce_test`: permisos `401`/`403` y validaciones `400` (carrito vacío/archivado), flujo completo `PENDING` → `PAID` con precios congelados tras edición/archivado del admin y webhook firmado idempotente, rechazo `400` por firma inválida, limpieza de orden `PENDING` con carrito intacto en cancelación/expiración/fallo de Stripe, y aislamiento de órdenes entre clientes.

### Estado en que queda el proyecto

- **Tests automatizados (`npm test`):** 6 suites / 29 tests en verde (`unit.test.ts`, `auth.test.ts`, `adminProducts.test.ts`, `products.test.ts`, `cart.test.ts` y `checkout.test.ts`).
- **Compilación:** `backend` (`tsc`) y `frontend` (`tsc --noEmit && vite build`) sin errores.
- **Pendiente para la Etapa 6 (opcionales):** migrar `storage.ts` a MinIO (S3), documentación OpenAPI/Swagger (`/api/docs`) y pulido final del README.
