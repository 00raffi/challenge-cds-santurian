# Yo

En este documento se detallan las decisiones tomadas durante el desarrollo de la implementación.
Se utiliza como respaldo para el desarrollo con inteligencia artificial.

## Respuestas del cliente

Se realizaron diversas preguntas al cliente, a partir de las cuales se llegó a los siguientes requisitos:
- No hay control de stock, un producto está disponible mientras esté activo
- Los precios y disponibilidades se toman siempre de la base de datos, al mostrar el carrito y al hacer checkout
- Subtotal por producto (precio × cantidad), total = suma, sin envío ni impuestos
- La orden se crea en estado PENDING al comenzar el checkout y al completar el pago de manera exitosa pasa a PAID. Guarda el nombre y el precio de cada producto al momento de la compra
- Si el pago falla o se cancela, se elimina la orden y el carrito queda intacto
- El admin hace CRUD de productos ("eliminar" archiva el producto). No ve
  órdenes ni hay cancelaciones o reembolsos
- Contraseña mínima de 8 caracteres. Sin verificación de email, recuperación
  de contraseña ni emails de confirmación
- El primer admin se crea con un seed. El registro público siempre crea CUSTOMER

Además, se define:
- Todo el sitio requiere iniciar sesión
- La búsqueda es por nombre, parcial, sin distinguir mayúsculas ni tildes, con resultados paginados
- El carrito se guarda en la base de datos, uno por usuario
- Moneda única (USD) y solo pagos de prueba con Stripe
- Cada producto tiene una imagen obligatoria (JPG, PNG o WebP, máximo 5 MB)


## Proceso

Se implementa el proyecto en 6 etapas chicas para revisar cada una, no retrabajar, y tener un plan claro de cómo avanzar en el proyecto para llegar a completarlo. 
Esta estructura resulta de gran utilidad para tener mayor control sobre lo implementado por el modelo de inteligencia artificial elegido, ya que nos permite revisar el código agregado en cada etapa, distinguir si se realizan implementaciones innecesarias y asegurar que no hay un desvío con respecto a los requisitos y objetivos definidos en el producto final. 

Las etapas son:
1. **Base + Auth:** `docker-compose.yml` (Postgres), Prisma (5 tablas) + migración inicial + seed de `ADMIN`, middleware de errores y auth (`register/login/logout/me` con `username`), y pantalla de Login/Registro responsive.
2. **Admin de Productos:** módulo `storage.ts` en disco local (validando tipo y tamaño), CRUD de productos (`GET/POST/PUT/DELETE`) y `AdminProductsPage`.
3. **Catálogo Cliente:** búsqueda sin tildes (`name_search`), paginación, `CatalogPage` y `ProductDetailPage`.
4. **Carrito en BD:** endpoints de carrito validando precios y `active` en BD + `CartPage`.
5. **Stripe Checkout + Webhook + Órdenes:** creación de orden `PENDING`, confirmación transaccional idempotente a `PAID` + vaciado de carrito en el webhook, y páginas de órdenes (`OrdersPage` / `OrderDetailPage`).
6. **Opcionales paso a paso:**
	   - Cambiar `storage.ts` de disco local a MinIO (S3) en `docker-compose.yml`.
	   - Tests automatizados de reglas críticas (auth/roles, carrito, checkout y webhook idempotente).
	   - Documentación OpenAPI / Swagger UI (`/api/docs`).
	   - README final con pasos verificados desde cero y práctica para la defensa.


## Uso de inteligencia artificial

Para el desarrollo del proyecto se utilizó como herramienta principal el modelo Gemini 4 Neon, utilizada para la implementación y para la revisión de documentación.

Se tomaron varias consideraciones para realizar un correcto uso y evitar retrabajo, código innecesario, errores en la implementación, una desviación con respecto a los requisitos o funcionalidades inesperadas.

Al inicio del proyecto se consultaron las dudas más importantes al cliente con respecto al producto esperado, y en base a eso se definió la estructura de la base de datos, las pantallas de la web, el stack a utilizar, las
# Gemini

## Borrador: uso de inteligencia artificial

> **Esto es un borrador para que lo reescribas con tus palabras.** Está armado con lo que se ve en el historial de trabajo (conversaciones, commits y documentos). Los puntos marcados con **[confirmar]** son cosas que no puedo saber desde el repo y dependen de vos.

### 1. Herramienta y modelos

- Entorno: Antigravity (agente con acceso al repo y a la terminal).
- Modelos: **Gemini 4 Carbon** (esfuerzo bajo/alto) para explorar el prototipo de Stripe y planificar la hoja de ruta, y **Gemini 4 Neon** (esfuerzo alto/muy alto) para diseñar la base de datos, implementar las etapas y verificarlas.
- Todo el código del repo fue escrito por la IA. **La responsabilidad de los requisitos, las decisiones y la aceptación de cada etapa fue mía.** [confirmar si querés decirlo así]

### 2. Cómo se usó, fase por fase

| Fase | Qué hizo la IA | Qué hice yo |
|---|---|---|
| **Entender el problema** | Explicó el prototipo de Stripe (Checkout + webhook) línea por línea y lo reescribió más simple cuando le dije que el objetivo era aprender. | Nunca había usado Stripe: armé el prototipo antes del diseño para entender el flujo de pago y evitar descubrirlo en la Etapa 5. |
| **Requisitos** | — | Leí la letra, detecté las dudas y se las hice al cliente; el líder técnico respondió "lo más simple posible", sin stock, sin reembolsos ni casos borde. |
| **Diseño** | Comparó alternativas de stack (ORM, sesión por cookie vs. token, frontend) y propuso un modelo de datos. Generó los diagramas Mermaid y el contrato de endpoints. | Elegí TypeScript y Prisma según mi experiencia (PostgreSQL + Flyway). Cuestioné las propuestas que me parecieron sobrecomplicadas y pedí revisarlas. Decidí usar `username` en vez de email (la letra no lo pide) y simplificar las órdenes con un estado `PENDING` en lugar de una tabla `checkout_sessions`. |
| **Implementación** | Escribió el código de cada etapa respetando el diseño acordado. | Aprobé el plan antes de implementar ("primero dime qué vas a implementar") y revisé lo agregado etapa por etapa. |
| **Verificación** | Compiló backend y frontend y probó los endpoints contra PostgreSQL real (permisos `403`, imagen obligatoria, archivo falso rechazado, etc.). | Pedí revisar que no hubiera cosas innecesarias y que todo fuera legible. [confirmar si probaste algo a mano] |
| **Documentación** | Redactó `BD.md`, `etapas/` y las secciones `# Gemini`. | Escribí las secciones `# Yo` y las respuestas del cliente. |
| **Comprensión** | Explicó Prisma, migraciones, bcrypt, Express (`req`, `res`, `next`), etc., a demanda. | Fui revisando item por item y preguntando hasta entender, porque tengo que poder defender el código. |

### 3. Qué decidí yo y qué propuso la IA

| Decisión                                        | Origen                                      | Comentario                                                                              |
| ----------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------- |
| Construir de forma incremental en etapas        | Mía (la IA ayudó a ordenar la hoja de ruta) | Evitar retrabajo y poder revisar cada etapa.                                            |
| TypeScript en backend y frontend                | Mía                                         | Experiencia previa.                                                                     |
| Prisma como ORM                                 | Recomendación de la IA, aceptada            | Es mi punto más débil (bases de datos), así que pedí que me lo explique.                |
| `username` + `name` en lugar de email           | Mía                                         | La letra no pide email.                                                                 |
| Orden `PENDING` → `PAID` sin tabla de sesiones  | Mía                                         | Reinterpreté "la orden se crea tras el pago" como "el cliente solo ve órdenes pagadas". |
| JWT en cookie `httpOnly`                        | Comparado con la IA, elegido [confirmar]    |                                                                                         |
| Imágenes detrás de `storage.ts` (disco → MinIO) | Propuesta de la IA, aceptada                | Permite cambiar de almacenamiento sin tocar las rutas.                                  |

### 4. Controles para no perder el rumbo

- **Etapas chicas con un commit por etapa:** permite ver el diff de cada una y detectar código de más.
- **Plan aprobado antes de escribir código** y documento de decisiones como fuente de verdad para la IA.
- **Un `.md` por etapa** (`etapas/`) que registra qué se hizo y en qué estado quedó.
- **Verificación real** (build + pruebas contra la base de datos) antes de cerrar cada etapa.
- **Reglas del workspace:** la IA solo escribe en las secciones `# Gemini` y nunca toca `# Yo` ni `DIARIO.md`, para separar lo mío de lo generado.
- **Revisiones de sobrecomplejidad:** más de una vez pedí simplificar (prototipo, modelo de datos, orden de etapas).

### 5. Dónde la IA se equivocó o hubo que corregirla

- El primer prototipo de Stripe era más enrevesado de lo necesario; se rehízo.
- Algunas propuestas de diseño agregaban complejidad (tablas y pasos extra); se recortaron.
- La letra pedía "crear la orden tras el pago" y la propuesta inicial lo seguía literalmente; lo reinterpreté para simplificar (ver tabla anterior).
- [confirmar] Agregá acá algún error concreto que hayas visto en el código.

### 6. Límites y riesgos que reconozco

- El frontend lo delegué casi por completo; mi experiencia está en el backend. Por eso lo mantuve simple y planeo rediseñarlo yo. [confirmar]
- Una IA puede dar código que funciona pero que no entiendo: por eso cada etapa se estudia antes de seguir.
- Cualquier pregunta de la defensa sobre una pieza del código debería poder responderla sin la IA.

### 7. Ideas para que completes

- ¿Qué haría distinto la próxima vez? (ej.: escribir los tests antes de la implementación.)
- ¿Qué parte del código creés que entendés menos hoy? ¿Cómo lo vas a resolver antes de la defensa?
- ¿Hubo algo que la IA propuso y rechazaste por no estar en los requisitos? (ej.: reembolsos, control de stock).
- ¿Qué datos no compartiste con la IA? (ej.: no se suben claves reales; Stripe corre solo en modo test.) [confirmar]

## Stack técnico elegido

| Capa                | Tecnología                                             | Por qué se eligió                                                                                                                                     |
| ------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**         | Node.js + Express + TypeScript                         | Liviano, transparente, fácil de explicar y modificar en defensa.                                                                                      |
| **Base de datos**   | PostgreSQL + Prisma ORM                                | Esquema tipado en TypeScript, migraciones `.sql` versionadas (similar a Flyway) y transacciones simples (`$transaction`) para el webhook.             |
| **Frontend**        | React + Vite + TypeScript + CSS limpio                 | Separado del backend (`frontend/`), estructura chata (un archivo por pantalla y un `api.ts`), responsive desde el inicio y sin librerías complejas.   |
| **Autenticación**   | JWT en cookie `httpOnly` (`SameSite=Lax`) + `bcrypt`   | Protege el token frente a XSS (JS no puede leerlo) y mitiga CSRF con `SameSite=Lax`. Simplifica el frontend y permite logout real borrando la cookie. |
| **Pagos**           | Stripe Checkout Sessions + Webhooks (Test Mode, USD)   | Los datos de tarjeta nunca pasan por nuestro servidor; la orden pasa a `PAID` únicamente desde el webhook verificado con firma criptográfica.         |
| **Imágenes**        | Módulo aislado `storage.ts` (disco local → MinIO / S3) | Permite construir y probar rápido en local, y luego pasar a MinIO (compatible con S3) cambiando solo ese módulo sin tocar las rutas de productos.     |
| **Tests**           | Vitest + Supertest (sobre `ecommerce_test`)            | Soporte nativo de TypeScript + ESM sin configuración extra; permite probar la API Express (`createApp()`) contra PostgreSQL real aislado en cada etapa. |
| **Infraestructura** | Docker Compose                                         | Levanta PostgreSQL (y luego MinIO) de forma reproducible con un solo comando.                                                                         |

## Estructura de carpetas del repositorio

```text
challenge-cds-santurian/
├── docker-compose.yml       # PostgreSQL (+ MinIO en Etapa 6)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma    # Definición de las 5 tablas
│   │   ├── migrations/      # Migraciones SQL generadas por Prisma
│   │   ├── seed.ts          # Crea el primer usuario ADMIN
│   │   └── seedDemo.ts      # Carga 30 productos de ejemplo (opcional, para demo)
│   ├── vitest.config.ts     # Config de Vitest (BD de test aislada y ejecución secuencial)
│   ├── tests/               # Tests unitarios y de integración (crecen en cada etapa)
│   │   ├── globalSetup.ts   # Prepara la BD `ecommerce_test` y aplica migraciones
│   │   ├── helpers.ts       # Limpieza de tablas, admin de prueba e imágenes mínimas
│   │   ├── unit.test.ts     # Funciones puras (`normalizeSearch`, firmas de imagen)
│   │   ├── auth.test.ts     # Etapa 1: registro, login, cookies, logout y roles
│   │   ├── adminProducts.test.ts # Etapa 2: CRUD admin + validaciones de imagen
│   │   ├── products.test.ts # Etapa 3: catálogo activo, búsqueda sin tildes y paginación
│   │   ├── cart.test.ts     # Etapa 4: carrito con precios y `active` desde BD
│   │   └── checkout.test.ts # Etapa 5: checkout, webhook idempotente y órdenes propias
│   └── src/
│       ├── index.ts         # Arranque del servidor Express
│       ├── app.ts           # Middlewares y registro de rutas (exportable para tests)
│       ├── lib/
│       │   ├── prisma.ts    # Cliente único de Prisma
│       │   ├── stripe.ts    # Cliente de Stripe aislado (fácil de mockear)
│       │   └── storage.ts   # Guardar/servir imágenes (local -> MinIO/S3)
│       ├── middlewares/
│       │   ├── auth.ts      # requireAuth y requireRole
│       │   ├── upload.ts    # multer en memoria (tope 5 MB)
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
  Login["LoginPage: Iniciar sesión / Registrarse (se muestra en cualquier ruta sin sesión)"]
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
  Admin -->|"Previsualizar (solo lectura)"| Catalog
  Catalog --> Detail
  Catalog -->|"Solo CUSTOMER"| Cart
  Detail -->|"Solo CUSTOMER"| Cart
  Catalog -->|"Solo CUSTOMER"| Orders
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
  - Si falla la creación del pago, el usuario cancela en Stripe o la sesión expira sin cobrarse, la orden `PENDING` se elimina (junto con sus `order_items` por `ON DELETE CASCADE`) y el carrito permanece intacto.
  - Cuando Stripe confirma el cobro vía webhook, la orden pasa de `PENDING` a `PAID` y se vacía el carrito en una única transacción idempotente.
  - Los endpoints de cliente (`GET /api/orders` y `GET /api/orders/:id`) filtran siempre por `status = 'PAID'`, de modo que el cliente únicamente ve órdenes efectivamente pagadas.
- **Imágenes desacopladas (`image_key` → `imageUrl`):** La base de datos guarda únicamente `image_key`; el módulo `storage.ts` construye la `imageUrl` que se devuelve en las respuestas JSON (apuntando a `/uploads/...` en disco local y luego a MinIO/S3) para que el frontend nunca dependa de dónde se almacena el archivo.
- **Tests automatizados incrementales por etapa (`Vitest + Supertest`):** Cada etapa incluye pruebas unitarias y de integración de API contra una base de datos aislada (`ecommerce_test`) y una carpeta temporal de uploads, evitando regresiones sin tocar los datos locales. Siguiendo el criterio acordado con el cliente, los tests cubren el camino feliz y las reglas críticas de la letra (roles, validaciones básicas de imagen, precios en BD, aislamiento de órdenes y webhook idempotente), sin sobre-invertir en casos borde.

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
| `POST` | `/api/checkout` | `CUSTOMER` | Valida carrito y productos activos en BD, crea `Order` (`PENDING`) + `OrderItem`s congelados, abre sesión en Stripe (`metadata.orderId`) y devuelve `{ url, orderId }`. |
| `POST` | `/api/checkout/cancel` | `CUSTOMER` | Elimina la orden `PENDING` propia asociada a la sesión cancelada sin modificar el carrito. |
| `POST` | `/api/webhooks/stripe` | Stripe (firma) | Recibe body crudo (`express.raw`), verifica firma, pasa la `Order` de `PENDING` a `PAID` y vacía el carrito del usuario en una transacción idempotente (o elimina la `PENDING` si expira/falla). |
| `GET` | `/api/orders` | `CUSTOMER` | Lista solo las órdenes propias con `status = 'PAID'` (más recientes primero). |
| `GET` | `/api/orders/:id` | `CUSTOMER` | Detalle de una orden propia con `status = 'PAID'` y sus `order_items`. |

## Hoja de ruta por etapas

**Plazo de entrega:** miércoles 9/12 a las 23:59. Cada etapa termina con el build en verde, sus tests automatizados pasando (`npm test`) y un commit propio.

| # | Etapa | Objetivo (qué puede hacer el usuario al terminar) | Backend | Frontend | Estado |
|---|---|---|---|---|---|
| 1 | **Base + Auth** | Registrarse, iniciar y cerrar sesión; el sitio queda bloqueado sin sesión. | Postgres en Docker, Prisma (5 tablas), seed `ADMIN`, middleware de errores, `/api/auth/*`, setup Vitest/Supertest + `auth.test.ts` | `LoginPage`, guardas de sesión/rol en `App.tsx` | ✅ Hecha (`93f419b` + tests `90c0c4d`) · [etapa-1](etapas/etapa-1.md) |
| 2 | **Admin de productos** | El admin crea, edita, activa y archiva productos con imagen. | `storage.ts` (disco local, valida tipo, tamaño y firma), `/api/admin/products`, `unit.test.ts` + `adminProducts.test.ts` | `AdminProductsPage` | ✅ Hecha (`95091a2` + tests `4fffbb4`) · [etapa-2](etapas/etapa-2.md) |
| 3 | **Catálogo cliente** | El cliente ve productos activos, busca por nombre y abre el detalle (el `ADMIN` también puede previsualizar el catálogo sin carrito). | `GET /api/products` (búsqueda sin tildes + paginación acotada), `GET /api/products/:id`, `products.test.ts`, `seedDemo.ts` | `CatalogPage`, `ProductDetailPage` | ✅ Hecha (`a5f86d7` + `96ab369`) · [etapa-3](etapas/etapa-3.md) |
| 4 | **Carrito en BD** | El cliente agrega, cambia cantidades, quita productos y ve subtotales y total. | `/api/cart/*` con precios y `active` leídos de la BD, `cart.test.ts` | `CartPage` | ✅ Hecha · [etapa-4](etapas/etapa-4.md) |
| 5 | **Stripe + Webhook + Órdenes** | El cliente paga en modo test y ve sus órdenes pagadas. | `POST /api/checkout`, `POST /api/checkout/cancel`, `POST /api/webhooks/stripe` (idempotente), `/api/orders/*`, `checkout.test.ts` | Botón pagar, `/checkout/success`, `/checkout/cancel`, `OrdersPage`, `OrderDetailPage` | ✅ Hecha · [etapa-5](etapas/etapa-5.md) |
| 6 | **Opcionales** | Proyecto listo para entregar y defender. | MinIO (S3), OpenAPI/Swagger (`/api/docs`) | Pulido responsive | ⏳ Siguiente |

> Las etapas **1 a 5 cubren todos los requisitos obligatorios** de la letra más los tests automatizados de cada módulo. La etapa 6 suma los opcionales finales y el README definitivo, así que si falta tiempo se puede recortar sin dejar el producto incompleto.

### Qué incluye la etapa 6, en orden

1. Cambiar `storage.ts` de disco local a **MinIO (S3)** agregándolo al `docker-compose.yml` (verificando que toda la suite `npm test` siga en verde).
2. **Documentación OpenAPI / Swagger UI** (`/api/docs`).
3. **README final** con pasos verificados desde cero, guía de ejecución y cómo correr los tests (`npm test`).

### Dónde se cubre cada opcional de la letra

| Opcional                   | Etapa                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------- |
| Almacenamiento tipo S3     | 2 (disco local detrás de `storage.ts`) → 6 (MinIO)                                  |
| Frontend responsive        | 1 en adelante (CSS responsive desde el inicio) + pulido final                       |
| Tests automatizados        | 1 en adelante (unitarios + integración de API con Vitest y Supertest en cada etapa) |
| Documentación de la API    | 6 (OpenAPI / Swagger)                                                               |
| Manejo avanzado de errores | 1 (formato de error uniforme) + 2 (errores de subida) + 5 (errores de pago)         |
| Webhooks de Stripe         | 5                                                                                   |
| Infraestructura            | 1 (Docker Compose con Postgres) → 6 (MinIO)                                         |
