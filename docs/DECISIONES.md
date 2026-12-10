# Decisiones de implementación

En este documento se detallan las decisiones tomadas durante el desarrollo de la implementación.

## Comunicación con el cliente

Se realizaron diversas preguntas al cliente, a partir de las cuales se llegó a los siguientes requisitos:

- No hay control de stock, un producto está disponible mientras esté activo
- Los precios y disponibilidades se toman siempre de la base de datos, al mostrar el carrito y al hacer checkout
- Subtotal por producto (precio × cantidad), total = suma, sin envío ni impuestos
- La orden se crea en estado `PENDING` al comenzar el checkout y al completar el pago de manera exitosa pasa a `PAID`. Guarda el nombre y el precio de cada producto al momento de la compra
- Si el pago falla o se cancela, se elimina la orden y el carrito queda intacto
- El `ADMIN` hace CRUD de productos ("eliminar" archiva el producto). No ve órdenes ni hay cancelaciones o reembolsos
- Contraseña mínima de 8 caracteres. Sin verificación de email, recuperación de contraseña ni emails de confirmación
- El primer `ADMIN` se crea con un seed. El registro público siempre crea `CUSTOMER`

Además, se define:

- Todo el sitio requiere iniciar sesión
- La búsqueda es por nombre, parcial, sin distinguir mayúsculas ni tildes, con resultados paginados
- El carrito se guarda en la base de datos, uno por usuario
- Moneda única (`USD`) y solo pagos de prueba con Stripe
- Cada producto tiene una imagen obligatoria (JPG, PNG o WebP, máximo 5 MB)

## Arquitectura general

```mermaid
flowchart LR
  Browser["Navegador (React + Vite)"]
  Nginx["Nginx (proxy /api)"]
  API["Backend (Express + TS)"]
  DB[("PostgreSQL (Prisma)")]
  Storage["MinIO S3"]
  Stripe["Stripe Checkout (Test Mode)"]

  Browser -->|"HTTP (JSON / multipart) + Cookie httpOnly"| Nginx
  Nginx --> API
  API -->|"Consultas y Transacciones"| DB
  API -->|"Subida de imágenes"| Storage
  Browser -->|"Lectura de imágenes (URL pública)"| Storage
  API -->|"Crear Checkout Session"| Stripe
  Browser -->|"Formulario seguro de pago"| Stripe
  Stripe -->|"Webhook firmado (POST raw)"| API
```

## Stack técnico elegido

En general se eligió teniendo en cuenta las tecnologías conocidas y utilizadas anteriormente, buscando una implementación simple y entendible.

| Capa                  | Tecnología                                           | Por qué se eligió                                                                                                                                                                                                                                               |
| --------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**           | Node.js 22 + Express + TypeScript                    | Liviano, transparente y extensible                                                                                                                                                                                                                              |
| **Base de datos**     | PostgreSQL 16 + Prisma ORM                           | A partir de `schema.prisma`, Prisma genera el cliente con autocompletado, chequeo de tipos y transacciones simples (`$transaction`) para la confirmación atómica del webhook                                                                                    |
| **Frontend**          | React 18 + Vite + TypeScript + CSS limpio            | Estructura plana (una página por vista y un módulo `api.ts`), responsive y sin dependencias visuales innecesarias                                                                                                                                               |
| **Autenticación**     | JWT en cookie `httpOnly` (`SameSite=Lax`) + `bcrypt` | Protege el token frente a XSS (inaccesible desde JS) y mitiga CSRF con `SameSite=Lax`. Simplifica el frontend y permite logout real borrando la cookie                                                                                                          |
| **Pagos**             | Stripe Checkout Sessions + Webhooks (Test Mode, USD) | Los datos de tarjeta nunca pasan por el servidor y las órdenes pasan a `PAID` únicamente desde el webhook verificado con firma criptográfica                                                                                                                    |
| **Almacenamiento**    | MinIO (S3) vía `@aws-sdk/client-s3`                  | Está encapsulado detrás de `storage.ts` (`forcePathStyle: true` y política pública de lectura), lo que permite cambiar a otro proveedor S3-compatible ajustando variables de entorno (o a Amazon S3 ajustando `storage.ts`), sin tocar las rutas ni el frontend |
| **Documentación API** | OpenAPI 3.0.3 + Swagger UI (`swagger-ui-express`)    | Contrato interactivo en `/api/docs` y especificación cruda en `/api/docs.json` alineados con las rutas del backend                                                                                                                                              |
| **Tests**             | Vitest + Supertest                                   | Soporte nativo de TypeScript y ESM; permite probar la API Express (`createApp()`) contra PostgreSQL (`ecommerce_test`) y MinIO (`products-test`) aislados                                                                                                       |
| **Infraestructura**   | Docker Compose + Nginx                               | Levanta los 4 servicios (PostgreSQL, MinIO, Backend y Frontend servido por Nginx como proxy de `/api`) de forma reproducible con un solo comando                                                                                                                |

## Mapa de pantallas y navegación

_Nota: el botón `SALIR` en la barra superior vuelve a `LoginPage` desde cualquier pantalla._

```mermaid
flowchart TD
  Login["LoginPage"]
  Admin["/admin/products — Panel Admin (CRUD + Imagen)"]
  Catalog["/ — Catálogo (Búsqueda + Paginación)"]
  Detail["/products/:id — Detalle de producto"]
  Cart["/cart — Mi carrito"]
  StripeUI["Stripe Checkout (Externo)"]
  Success["/checkout/success"]
  Cancel["/checkout/cancel"]
  Orders["/orders — Mis órdenes (PAID)"]
  OrderDetail["/orders/:id — Detalle de orden"]

  Login -->|"Rol ADMIN"| Admin
  Login -->|"Rol CUSTOMER"| Catalog

  Admin <-->|"Menú lateral"| Catalog
  Catalog --> Detail
  Detail -->|"Ver carrito tras agregar (CUSTOMER)"| Cart

  Catalog -.->|"Navbar (CUSTOMER)"| Cart
  Catalog -.->|"Menú lateral (CUSTOMER)"| Orders

  Cart -->|"Pagar con Stripe"| StripeUI
  StripeUI -->|"Pago OK"| Success
  StripeUI -->|"Cancelado"| Cancel
  Success -->|"Orden confirmada"| OrderDetail
  Success -->|"Si aún procesa"| Orders
  Cancel --> Cart
  Orders --> OrderDetail
```

## Decisiones de diseño clave

- **Acceso por `username` en lugar de `email`:** se usa `username` como identificador porque no hay verificación de email ni recuperación de contraseña; `name` se guarda aparte para mostrarlo en la interfaz.
- **Órdenes `PENDING` → `PAID`:** al iniciar el pago se crea la orden `PENDING` congelando el nombre y el precio de cada producto. El webhook firmado (`express.raw`) la pasa a `PAID` y vacía el carrito en una transacción idempotente.
- **Limpieza de órdenes no pagadas:** si el pago falla, se cancela o expira, se elimina la orden `PENDING` y el carrito queda intacto. Por eso el cliente solo visualiza órdenes en estado `PAID`.
- **Búsqueda normalizada (`name_search`):** el nombre en minúsculas y sin tildes se calcula al crear o editar el producto y permite la búsqueda parcial insensible a mayúsculas y acentos. La tabla cuenta con un índice sobre `(active, name_search)`.
- **Errores uniformes:** un único middleware (`error.ts`) responde siempre `{ "error": { "code", "message" } }` (incluyendo errores de subida y de servicios externos `502`).
- **Validación de imágenes:** además del tipo declarado y del tamaño máximo, las imágenes se validan por *magic bytes* para rechazar archivos renombrados.
- **Montos:** se manejan en centavos enteros (`USD`) para evitar errores de punto flotante y coincidir con Stripe.

## Proceso y uso de IA

### Proceso

El proyecto se construyó de forma incremental en 6 etapas acotadas para revisar cada entrega parcial, evitar retrabajo y mantener control sobre el alcance y el código generado:

1. **Base + Auth:** `docker-compose.yml` con PostgreSQL, esquema Prisma (5 tablas), migración inicial, seed de `ADMIN`, manejo uniforme de errores, endpoints `/api/auth/*`, `LoginPage` y tests de autenticación.
2. **Admin de productos:** módulo `storage.ts` desacoplado (inicialmente en disco local, validando tipo, *magic bytes* y tamaño), CRUD en `/api/admin/products`, `AdminProductsPage` y tests de administración e imágenes.
3. **Catálogo cliente:** búsqueda parcial sin tildes ni mayúsculas (`name_search`), paginación acotada, `CatalogPage`, `ProductDetailPage`, script opcional `seedDemo.ts` (30 productos) y tests del catálogo.
4. **Carrito en BD:** endpoints `/api/cart/*` validando precios y `active` siempre desde PostgreSQL, `CartPage`, integración en detalle de producto y barra superior, y tests de carrito.
5. **Stripe Checkout + Webhook + Órdenes:** creación de orden `PENDING`, confirmación transaccional idempotente a `PAID` + vaciado de carrito en `/api/webhooks/stripe`, limpieza en cancelación/fallo/expiración, `/api/orders/*`, pantallas de checkout/órdenes y tests del flujo completo.
6. **Opcionales e infraestructura:** migración de `storage.ts` a MinIO (S3) con bucket de test aislado, documentación OpenAPI 3.0.3 / Swagger UI (`/api/docs`), Docker Compose full-stack (PostgreSQL, MinIO, Backend y Frontend con Nginx), pulido responsive/accesibilidad y documentación final.

### Uso de inteligencia artificial

Para el desarrollo se utilizó Antigravity, un entorno agéntico, con modelos de la familia Gemini, principalmente Gemini 4 Neon. El enfoque fue tratar a la IA como herramienta de implementación bajo dirección y criterio propio, aplicando controles concretos para evitar código innecesario o desvíos respecto a los requisitos:

- **Definición previa y prototipo exploratorio:** antes de escribir código del proyecto, se despejaron las dudas funcionales con el cliente, se armó un prototipo mínimo aislado para comprender Stripe Checkout y webhooks, y se acordaron el modelo de datos, las pantallas, el stack y las etapas.
- **Plan aprobado por etapa:** antes de implementar cada etapa o incorporar una dependencia nueva, se revisó el plan y el alcance para evitar sobreingeniería.
- **Revisión incremental y criterio de simplicidad:** trabajar en etapas cortas y commits acotados permitió auditar cada cambio, recortar complejidad innecesaria (como tablas intermedias de checkout o lógica fuera de alcance) y mantener un código legible.
- **Verificación real en cada cierre:** ninguna etapa se dio por terminada sin correr los tests automatizados (`npm test`) contra PostgreSQL y MinIO reales y validar el `build` de backend y frontend.
- **Separación de documentación:** toda la documentación de trabajo mantuvo separadas las notas propias de las generadas por la IA, revisando cada decisión y avance en el diseño.
