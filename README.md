# E-commerce Full-Stack

Aplicación web de e-commerce con catálogo de productos, carrito de compras persistido en PostgreSQL, checkout con Stripe (Test Mode + Webhooks), historial de órdenes y panel de administración con almacenamiento de imágenes compatible con S3 (MinIO).

## Inicio rápido

```bash
cp backend/.env.example backend/.env
docker compose up --build -d
docker compose exec backend npm run db:seed:demo   # opcional: 30 productos de ejemplo
```

Abrir <http://localhost:5173> e ingresar con `admin` / `admin1234`. Para probar pagos con Stripe se requiere configuración adicional (ver [Guía de ejecución](#guía-de-ejecución)).

## Funcionalidades incluidas

- **Autenticación y roles:** registro público (`CUSTOMER`), login/logout con JWT en cookie `httpOnly` (`SameSite=Lax`) y contraseñas hasheadas con `bcrypt`. Todo el sitio requiere sesión iniciada.
- **Panel de administración (`ADMIN`):** creación, edición, activación y archivado lógico (`active = false`) de productos con filtro rápido por nombre.
- **Imágenes en S3 (MinIO):** validación de tipo (JPG, PNG, WebP), *magic bytes* y tamaño máximo (5 MB). PostgreSQL guarda solo `image_key`.
- **Catálogo y detalle:** solo productos activos, búsqueda parcial por nombre sin distinguir mayúsculas ni tildes (`name_search`), paginación y selector de tamaño de página.
- **Carrito persistido (`CUSTOMER`):** precios y estado `active` leídos siempre desde PostgreSQL, subtotales y total en USD (sin envío ni impuestos).
- **Checkout con Stripe y órdenes:** la orden `PENDING` pasa a `PAID` únicamente desde el webhook firmado (`POST /api/webhooks/stripe`); si el pago se cancela, falla o expira, se elimina y el carrito queda intacto. El cliente consulta sus órdenes `PAID`.
- **Documentación OpenAPI / Swagger UI:** especificación OpenAPI 3.0.3 en `/api/docs.json` e interfaz interactiva en `/api/docs`.
- **Tests automatizados:** unitarios e integración de API con Vitest + Supertest sobre base y bucket aislados.
- **Infraestructura y diseño responsive:** Docker Compose completo (PostgreSQL, MinIO, Backend y Frontend con Nginx) y frontend adaptable a escritorio y móvil.

## Stack técnico

| Capa                  | Tecnología                                                   |
| --------------------- | ------------------------------------------------------------ |
| **Backend**           | Node.js 22, Express, TypeScript, Prisma ORM                  |
| **Base de datos**     | PostgreSQL 16                                                |
| **Almacenamiento**    | MinIO (protocolo S3 vía `@aws-sdk/client-s3`)                |
| **Frontend**          | React 18, Vite, TypeScript, CSS responsive (Nginx en Docker) |
| **Pagos**             | Stripe Checkout Sessions + Webhooks (Test Mode, USD)         |
| **Documentación API** | OpenAPI 3.0.3 + Swagger UI (`swagger-ui-express`)            |
| **Tests**             | Vitest + Supertest                                           |
| **Infraestructura**   | Docker Compose                                               |

## Estructura principal

```text
challenge-cds-santurian/
├── docker-compose.yml       # PostgreSQL, MinIO, Backend y Frontend
├── docs/                    # DECISIONES.md y BD.md
├── backend/                 # API Express + Prisma + Swagger + Tests (Vitest)
│   ├── Dockerfile
│   ├── prisma/              # schema.prisma, migrations/, seed.ts, seedDemo.ts
│   ├── src/                 # index.ts, app.ts, routes/, middlewares/, lib/ (prisma, storage, stripe, text, openapi)
│   └── tests/               # Tests unitarios e integración
└── frontend/                # SPA React + Vite + Nginx
    ├── Dockerfile
    ├── nginx.conf           # Proxy /api -> backend + fallback SPA
    └── src/                 # api.ts, App.tsx, styles.css, pages/
```

## Documentación adicional

- [`docs/DECISIONES.md`](docs/DECISIONES.md): decisiones de diseño, arquitectura, mapa de pantallas, proceso y uso de IA.
- [`docs/BD.md`](docs/BD.md): diagrama entidad-relación de la base de datos.

## Requisitos

- **Docker** con **Docker Compose** (suficiente para levantar toda la app con un comando).
- **Node.js 20.11 o superior** (probado con 22) y npm — solo necesario para desarrollo local sin contenedores o para correr `npm test`.
- **Cuenta de Stripe (Test Mode) y [Stripe CLI](https://docs.stripe.com/stripe-cli):** necesarios para probar el flujo completo de checkout y webhooks.

## Guía de ejecución

### 1. Configuración inicial

Desde la raíz del repositorio:

1. Crear el archivo de variables de entorno del backend:
   ```bash
   cp backend/.env.example backend/.env
   ```
2. En una terminal dejar corriendo el túnel de Stripe CLI para reenviar webhooks a `localhost:4000` (el comando imprime un `whsec_...`):
   ```bash
   stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired,checkout.session.async_payment_failed --forward-to localhost:4000/api/webhooks/stripe
   ```
3. Editar `backend/.env` y completar:
   - `STRIPE_SECRET_KEY`: la clave de prueba (`sk_test_...` o `rk_test_...`) obtenida desde el dashboard de Stripe (Test Mode).
   - `STRIPE_WEBHOOK_SECRET`: el `whsec_...` que imprimió `stripe listen` en el paso anterior.

> **Nota:** si se quiere levantar la app para probar catálogo, panel admin, Swagger o tests sin realizar pagos, se pueden saltear los pasos 2 y 3.

### 2. Levantar la aplicación

#### Opción A — Con Docker (recomendada)

Desde la raíz del repositorio:

```bash
# Construir y levantar los 4 servicios (PostgreSQL, MinIO, Backend y Frontend)
docker compose up --build -d
```

Al arrancar, el contenedor `backend` ejecuta automáticamente las migraciones de Prisma (`prisma migrate deploy`), crea el usuario `ADMIN` inicial (`npm run db:seed`) y levanta Express.

```bash
# (Opcional) Cargar 30 productos de ejemplo con sus imágenes en MinIO
docker compose exec backend npm run db:seed:demo
```

#### Servicios disponibles

| Servicio                  | URL                                   | Notas                                                 |
| ------------------------- | ------------------------------------- | ----------------------------------------------------- |
| **Frontend (Tienda)**     | <http://localhost:5173>               | Servido por Nginx con proxy `/api` hacia el backend   |
| **Backend (Health)**      | <http://localhost:4000/api/health>    | Devuelve `{"ok":true}`                                |
| **Swagger UI (API Docs)** | <http://localhost:4000/api/docs>      | También accesible en <http://localhost:5173/api/docs> |
| **OpenAPI JSON**          | <http://localhost:4000/api/docs.json> | Contrato OpenAPI 3.0.3 crudo                          |
| **Consola MinIO**         | <http://localhost:9001>               | Usuario `minioadmin` / contraseña `minioadmin123` (solo desarrollo local) |

#### Cómo detener la aplicación

```bash
docker compose down      # Detiene y elimina contenedores conservando la BD y las fotos en MinIO
docker compose down -v   # Detiene todo y BORRA los volúmenes (resetea BD y MinIO desde cero)
```

> **Nota:** si se levantó con `docker compose up` sin `-d`, presionar `Ctrl+C` en esa terminal y luego ejecutar `docker compose down` para limpiar los contenedores. Si se edita `backend/.env` después de levantar Docker, aplicar el cambio con `docker compose up -d --force-recreate backend`.

#### Opción B — Modo desarrollo local (recarga en vivo)

Se puede correr `backend` y `frontend` con recarga automática en la máquina local:

```bash
# Levantar solo PostgreSQL y MinIO en Docker
docker compose up -d postgres minio
```

En una terminal (**Backend**, puerto `4000`):

```bash
cd backend
npm install
npm run db:migrate    # aplica migraciones
npm run db:seed       # crea el usuario ADMIN
npm run db:seed:demo  # (opcional) carga 30 productos demo en BD y MinIO
npm run dev
```

En otra terminal (**Frontend**, puerto `5173`):

```bash
cd frontend
npm install
npm run dev
```

Abrir <http://localhost:5173>. Vite reenvía `/api` al backend y las imágenes se cargan directamente desde MinIO (`http://localhost:9000/products/...`).

## Usuarios y datos de prueba

| Rol        | Usuario       | Contraseña          | Cómo se obtiene                                                                                                                    |
| ---------- | ------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `ADMIN`    | `admin`       | `admin1234`         | Creado por `db:seed` (configurable vía `ADMIN_*` en `backend/.env`). Accede a `/admin/products` y puede previsualizar el catálogo. |
| `CUSTOMER` | a elección    | mínimo 8 caracteres | Se registra desde la pantalla de login. El registro público siempre crea `CUSTOMER`.                                               |

> Las credenciales de `admin` y de MinIO son valores por defecto para uso exclusivo en entorno local.

**Pago de prueba en Stripe:** usar la tarjeta estándar `4242 4242 4242 4242` con cualquier fecha futura y CVC. Al completar el pago, el webhook pasa la orden de `PENDING` a `PAID` y vacía el carrito; si se cancela en Stripe, se elimina la orden `PENDING` y el carrito queda intacto.

## Documentación de la API (Swagger UI)

Con el backend corriendo, abrir <http://localhost:4000/api/docs>:
- Los endpoints están agrupados por módulo (`Health`, `Auth`, `Products`, `Admin Products`, `Cart`, `Checkout`, `Orders`).
- Para probar rutas protegidas con **"Try it out"**: ejecutar primero `POST /api/auth/login` con `admin` / `admin1234` (o un cliente); el navegador guarda la cookie `httpOnly` `token` y la envía automáticamente en los siguientes requests.

## Tests automatizados

Requieren **PostgreSQL** y **MinIO** levantados (`docker compose up -d postgres minio` o el stack completo) y dependencias instaladas en `backend/`:

```bash
cd backend
npm test
```

- Ejecuta **7 suites / 31 tests** (`unit`, `auth`, `adminProducts`, `products`, `cart`, `checkout` y `docs`).
- Usa automáticamente una base separada (`ecommerce_test`) y un bucket separado (`products-test`), limpiando los archivos temporales de prueba sin tocar los datos reales de `ecommerce` ni del bucket `products`.

## Comandos útiles

| Comando | Dónde | Qué hace |
|---|---|---|
| `docker compose ps` | raíz | Muestra el estado de los contenedores. |
| `docker compose logs -f backend` | raíz | Sigue los logs del backend en tiempo real. |
| `npm test` | `backend/` | Corre la suite completa de tests (Vitest + Supertest). |
| `npm run build` | `backend/` o `frontend/` | Compila TypeScript a `dist/` en backend; valida tipos y genera el bundle `dist/` en frontend. |

## Problemas comunes

- **`bind: address already in use` en puerto `4000` o `5173`:** hay un `npm run dev` corriendo en alguna terminal local al mismo tiempo que Docker. Cerrar los `npm run dev` locales o ejecutar `docker compose stop backend frontend` para trabajar en modo dev.
- **`Can't reach database server` o `STORAGE_ERROR`:** PostgreSQL o MinIO no están levantados. Verificar con `docker compose ps`.
- **Error de CORS o sesión que no persiste:** abrir el frontend en `http://localhost:5173` (no en `127.0.0.1`), ya que `FRONTEND_URL` está configurado para `http://localhost:5173`.
- **El pago en Stripe vuelve a `/checkout/success` pero la orden no aparece:** falta ejecutar `stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired,checkout.session.async_payment_failed --forward-to localhost:4000/api/webhooks/stripe` o el `STRIPE_WEBHOOK_SECRET` en `backend/.env` no coincide con el que muestra `stripe listen`.
- **`import.meta.dirname` indefinido al correr `npm test` en modo local:** la versión de Node.js instalada es anterior a 20.11.
