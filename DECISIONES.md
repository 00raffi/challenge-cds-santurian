# Yo

En este documento se detallan las decisiones tomadas durante el desarrollo de la implementación.
Se utiliza como respaldo para el desarrollo con inteligencia artificial.

## Respuestas del cliente

Se realizaron diversas preguntas al cliente, a partir de las cuales se llegó a los siguientes requisitos:
- No hay control de stock, un producto está disponible mientras esté activo
- Todo el sitio requiere iniciar sesión
- Los precios y disponibilidades se toman siempre de la base de datos, al mostrar el carrito y al hacer checkout
- Subtotal por producto (precio × cantidad), total = suma, sin envío ni impuestos
- La orden se crea solo tras un pago exitoso, con estado PAID. Guarda el nombre
  y el precio de cada producto al momento de la compra
- Si el pago falla o se cancela, no se crea orden y el carrito queda intacto
- El admin hace CRUD de productos ("eliminar" archiva el producto). No ve
  órdenes ni hay cancelaciones o reembolsos
- Contraseña mínima de 8 caracteres. Sin verificación de email, recuperación
  de contraseña ni emails de confirmación
- El primer admin se crea con un seed. El registro público siempre crea CUSTOMER

Además, se define:
- La búsqueda es por nombre, parcial, sin distinguir mayúsculas ni tildes, con resultados paginados
- El carrito se guarda en la base de datos, uno por usuario
- Moneda única (USD) y solo pagos de prueba con Stripe
- Cada producto tiene una imagen obligatoria (JPG, PNG o WebP, máximo 5 MB)


## Estructura

# Gemini

## Stack técnico elegido

| Capa                | Tecnología                                             | Por qué se eligió                                                                                                                                     |
| ------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**         | Node.js + Express + TypeScript                         | Liviano, transparente, fácil de explicar y modificar en defensa.                                                                                      |
| **Base de datos**   | PostgreSQL + Prisma ORM                                | Esquema tipado en TypeScript, migraciones `.sql` versionadas (similar a Flyway) y transacciones simples (`$transaction`) para el webhook.             |
| **Frontend**        | React + Vite + TypeScript + CSS limpio                 | Separado del backend (`frontend/`), estructura chata (un archivo por pantalla y un `api.ts`), responsive desde el inicio y sin librerías complejas.   |
| **Autenticación**   | JWT en cookie `httpOnly` (`SameSite=Lax`) + `bcrypt`   | Protege el token frente a XSS (JS no puede leerlo) y mitiga CSRF con `SameSite=Lax`. Simplifica el frontend y permite logout real borrando la cookie. |
| **Pagos**           | Stripe Checkout Sessions + Webhooks (Test Mode, USD)   | Los datos de tarjeta nunca pasan por nuestro servidor; la orden pasa a `PAID` únicamente desde el webhook verificado con firma criptográfica.         |
| **Imágenes**        | Módulo aislado `storage.ts` (disco local → MinIO / S3) | Permite construir y probar rápido en local, y luego pasar a MinIO (compatible con S3) cambiando solo ese módulo sin tocar las rutas de productos.     |
| **Infraestructura** | Docker Compose                                         | Levanta PostgreSQL (y luego MinIO) de forma reproducible con un solo comando.                                                                         |

## Estructura de carpetas del repositorio

```text
challenge-cds-santurian/
├── docker-compose.yml       # PostgreSQL (+ MinIO en Etapa 6)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma    # Definición de las 5 tablas
│   │   ├── migrations/      # Migraciones SQL generadas por Prisma
│   │   └── seed.ts          # Crea el primer usuario ADMIN
│   └── src/
│       ├── index.ts         # Arranque del servidor Express
│       ├── app.ts           # Middlewares y registro de rutas (exportable para tests)
│       ├── lib/
│       │   ├── prisma.ts    # Cliente único de Prisma
│       │   ├── stripe.ts    # Cliente de Stripe aislado (fácil de mockear)
│       │   └── storage.ts   # Guardar/servir imágenes (local -> MinIO/S3)
│       ├── middlewares/
│       │   ├── auth.ts      # requireAuth y requireAdmin
│       │   └── error.ts     # Clase AppError y manejo centralizado de errores
│       └── routes/
│           ├── auth.ts
│           ├── products.ts
│           ├── cart.ts
│           ├── checkout.ts  # Checkout Session + Webhook de Stripe
│           └── orders.ts
└── frontend/
    └── src/
        ├── api.ts           # Todas las llamadas fetch al backend
        ├── styles.css       # Estilos responsive simples
        ├── App.tsx          # Rutas y guardas de sesión/rol
        └── pages/
            ├── LoginPage.tsx
            ├── CatalogPage.tsx
            ├── ProductDetailPage.tsx
            ├── CartPage.tsx
            ├── OrdersPage.tsx
            ├── OrderDetailPage.tsx
            └── AdminProductsPage.tsx
```

## Arquitectura general

```mermaid
flowchart LR
  Browser["Navegador (React + Vite)"]
  API["Backend (Express + TS)"]
  DB[("PostgreSQL (Prisma)")]
  Storage["Storage (Local -> MinIO S3)"]
  Stripe["Stripe Checkout (Test Mode)"]

  Browser -->|"HTTP JSON + Cookie httpOnly"| API
  API -->|"Consultas y Transacciones"| DB
  API -->|"Subida/lectura de imágenes"| Storage
  API -->|"1. Crear Checkout Session"| Stripe
  Browser -->|"2. Formulario seguro de pago"| Stripe
  Stripe -->|"3. Webhook firmado (POST raw)"| API
```

## Mapa de pantallas y navegación

```mermaid
flowchart TD
  Login["/login y /register (Sin sesión)"]
  Catalog["/ Catálogo (Búsqueda + Paginación)"]
  Detail["/products/:id Detalle de producto"]
  Cart["/cart Carrito + Botón Pagar"]
  StripeUI["Stripe Checkout (Externo)"]
  Success["/checkout/success"]
  Cancel["/checkout/cancel"]
  Orders["/orders Mis órdenes (PAID)"]
  OrderDetail["/orders/:id Detalle de orden"]
  Admin["/admin/products Panel Admin (CRUD + Imagen)"]

  Login -->|"Rol CUSTOMER"| Catalog
  Login -->|"Rol ADMIN"| Admin
  Catalog --> Detail
  Catalog --> Cart
  Detail --> Cart
  Catalog --> Orders
  Orders --> OrderDetail
  Cart -->|"Inicia pago"| StripeUI
  StripeUI -->|"Pago OK"| Success
  StripeUI -->|"Cancelado"| Cancel
  Success --> Orders
  Cancel --> Cart
```

## Decisiones de diseño clave

- **Identificador de usuario (`username` + `name`):** La letra no exige correo electrónico, por lo que el acceso se realiza con `username` (nickname único normalizado en minúsculas) y `password`, guardando además `name` para mostrar en la interfaz.
- **Órdenes `PENDING` → `PAID` (sin tabla `checkout_sessions`):**
  - Al iniciar el pago (`POST /api/checkout`), se crea la orden con estado `PENDING` junto con sus `order_items` (congelando nombres y precios de ese momento), sin vaciar el carrito.
  - Si el usuario cancela o falla el pago, el carrito permanece intacto y la orden `PENDING` queda oculta.
  - Cuando Stripe confirma el cobro vía webhook, la orden pasa de `PENDING` a `PAID` y se vacía el carrito en una única transacción idempotente.
  - Los endpoints de cliente (`GET /api/orders` y `GET /api/orders/:id`) filtran siempre por `status = 'PAID'`, de modo que el cliente únicamente ve órdenes efectivamente pagadas.
- **Imágenes desacopladas (`image_key` → `imageUrl`):** La base de datos guarda únicamente `image_key`; el módulo `storage.ts` construye la `imageUrl` que se devuelve en las respuestas JSON (apuntando a `/uploads/...` en disco local y luego a MinIO/S3) para que el frontend nunca dependa de dónde se almacena el archivo.

## Convenciones de la API REST

### Formato estándar de respuestas
- **Error uniforme** (manejado por un único middleware `error.ts`):
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "La contraseña debe tener al menos 8 caracteres"
    }
  }
  ```
- **Paginación** (solo en `GET /api/products`):
  ```json
  {
    "items": [],
    "page": 1,
    "pageSize": 12,
    "total": 25,
    "totalPages": 3
  }
  ```
- **Montos:** siempre en centavos enteros (`priceCents`, `subtotalCents`, `totalCents`) en USD (`currency: "usd"`).
- **Normalización de búsqueda:** al crear/editar un producto, `name_search` se calcula automáticamente quitando tildes y pasando a minúsculas (`"Café Térmico"` → `"cafe termico"`). Al buscar, se aplica la misma normalización al texto ingresado.

### Contrato de endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/register` | Público | Registra un usuario `CUSTOMER` (`username`, `name`, `password` ≥ 8 chars) y setea cookie `httpOnly`. |
| `POST` | `/api/auth/login` | Público | Valida `username` y `password` y setea cookie `httpOnly`. |
| `POST` | `/api/auth/logout` | Autenticado | Borra la cookie de sesión. |
| `GET` | `/api/auth/me` | Autenticado | Devuelve el usuario actual (`id, username, name, role`). |
| `GET` | `/api/products` | Autenticado | Lista productos `active = true` (con `imageUrl`), soportando `?search=&page=&pageSize=`. |
| `GET` | `/api/products/:id` | Autenticado | Detalle de un producto activo. |
| `GET` | `/api/admin/products` | `ADMIN` | Lista todos los productos (activos y archivados) con todos sus campos y `imageUrl`. |
| `POST` | `/api/admin/products` | `ADMIN` | Crea producto con imagen obligatoria (`multipart/form-data`, JPG/PNG/WebP ≤ 5 MB). |
| `PUT` | `/api/admin/products/:id` | `ADMIN` | Edita datos (incluyendo `active` si se desea reactivar) y/o reemplaza imagen. |
| `DELETE` | `/api/admin/products/:id` | `ADMIN` | Archiva el producto haciendo borrado lógico (`active = false`). |
| `GET` | `/api/cart` | `CUSTOMER` | Devuelve ítems del carrito con precios actuales de BD, estado `active`, subtotales y total. |
| `POST` | `/api/cart/items` | `CUSTOMER` | Agrega producto activo al carrito (si ya existe, suma cantidad). |
| `PATCH` | `/api/cart/items/:productId` | `CUSTOMER` | Modifica la cantidad (`quantity >= 1`). |
| `DELETE` | `/api/cart/items/:productId` | `CUSTOMER` | Quita el producto del carrito. |
| `POST` | `/api/checkout` | `CUSTOMER` | Valida carrito y productos activos en BD, crea `Order` (`PENDING`) + `OrderItem`s congelados, abre sesión en Stripe (`metadata.orderId`) y devuelve `{ url }`. |
| `POST` | `/api/webhooks/stripe` | Stripe (firma) | Recibe body crudo (`express.raw`), verifica firma, pasa la `Order` de `PENDING` a `PAID` y vacía el carrito del usuario en una transacción idempotente. |
| `GET` | `/api/orders` | `CUSTOMER` | Lista solo las órdenes propias con `status = 'PAID'` (más recientes primero). |
| `GET` | `/api/orders/:id` | `CUSTOMER` | Detalle de una orden propia con `status = 'PAID'` y sus `order_items`. |

## Hoja de ruta incremental

1. **Etapa 1 — Base + Auth:** `docker-compose.yml` (Postgres), Prisma (5 tablas) + migración inicial + seed de `ADMIN`, middleware de errores y auth (`register/login/logout/me` con `username`), y pantalla de Login/Registro responsive.
2. **Etapa 2 — Admin de Productos:** módulo `storage.ts` en disco local (validando tipo y tamaño), CRUD de productos (`GET/POST/PUT/DELETE`) y `AdminProductsPage`.
3. **Etapa 3 — Catálogo Cliente:** búsqueda sin tildes (`name_search`), paginación, `CatalogPage` y `ProductDetailPage`.
4. **Etapa 4 — Carrito en BD:** endpoints de carrito validando precios y `active` en BD + `CartPage`.
5. **Etapa 5 — Stripe Checkout + Webhook + Órdenes:** creación de orden `PENDING`, confirmación transaccional idempotente a `PAID` + vaciado de carrito en el webhook, y páginas de órdenes (`OrdersPage` / `OrderDetailPage`).
6. **Etapa 6 — Opcionales paso a paso:**
   - Cambiar `storage.ts` de disco local a **MinIO (S3)** en `docker-compose.yml`.
   - **Tests automatizados** de reglas críticas (auth/roles, carrito, checkout y webhook idempotente).
   - **Documentación OpenAPI / Swagger UI** (`/api/docs`).
   - **README final** con pasos verificados desde cero y práctica para la defensa.
