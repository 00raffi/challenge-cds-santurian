# Yo
## Guía de ejecución



# Gemini


## Cómo ejecutar el proyecto localmente

> Estado actual: etapas 1 a 5 completas (login/registro, panel admin de productos, catálogo con búsqueda/detalle, carrito en BD, Stripe Checkout con webhook idempotente y órdenes). En la Etapa 6 se suman los opcionales (MinIO/S3, Swagger y README definitivo).

### Requisitos

- **Node.js 20.11 o superior** (probado con 22) y npm.
- **Docker** (o Podman) con Docker Compose, para levantar PostgreSQL.

### 1. Base de datos

Desde la raíz del repo:

```bash
docker compose up -d
```

Levanta PostgreSQL 16 en `localhost:5432` (usuario `cds`, contraseña `cds_password`, base `ecommerce`) con un volumen persistente. Para verificar que está lista: `docker compose ps` debe mostrarlo como `healthy`.

### 2. Backend (puerto 4000)

```bash
cd backend
cp .env.example .env
npm install
npm run db:migrate   # crea las tablas
npm run db:seed      # crea el usuario ADMIN
npm run db:seed:demo # (opcional) carga 30 productos de ejemplo
npm run dev
```

- Las variables de `.env.example` ya funcionan con el `docker-compose.yml`. Cambiá `JWT_SECRET` si lo vas a exponer fuera de tu máquina.
- Para probar pagos reales en modo test, configurá `STRIPE_SECRET_KEY` (`sk_test_...` o `rk_test_...`) y `STRIPE_WEBHOOK_SECRET` (`whsec_...`) en `backend/.env`, y ejecutá en otra terminal:
  ```bash
  stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired,checkout.session.async_payment_failed --forward-to localhost:4000/api/webhooks/stripe
  ```
- Para comprobar que responde: <http://localhost:4000/api/health> debe devolver `{"ok":true}`.
- Las imágenes subidas se guardan en `backend/uploads/` (se crea sola, no se versiona).

### 3. Frontend (puerto 5173)

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Abrí <http://localhost:5173>. Vite reenvía `/api` y `/uploads` al backend, así que no hace falta configurar nada más.

### 4. Usuarios para probar

| Rol | Usuario | Contraseña | Cómo se obtiene |
|---|---|---|---|
| `ADMIN` | `admin` | `admin1234` | Lo crea `npm run db:seed` (valores de `ADMIN_*` en `backend/.env`). Entra al panel en `/admin/products`. |
| `CUSTOMER` | el que quieras | mínimo 8 caracteres | Se registra desde la pantalla de login. El registro público siempre crea `CUSTOMER`. |

### Comandos útiles

| Comando | Dónde | Qué hace |
|---|---|---|
| `npm test` | `backend/` | Corre los tests (Vitest + Supertest). Necesita PostgreSQL levantado; crea y migra sola la base aislada `ecommerce_test`, sin tocar tus datos. |
| `npm run db:seed:demo` | `backend/` | Carga productos de ejemplo. Se puede correr más de una vez (no duplica). |
| `npm run build` | `backend/` o `frontend/` | Compila TypeScript (y en el frontend genera `dist/`). |
| `npm run start` | `backend/` | Corre el backend compilado (`dist/`). |
| `docker compose down` | raíz | Detiene PostgreSQL conservando los datos. |
| `docker compose down -v` | raíz | Detiene PostgreSQL **y borra los datos** (después repetí migrate y seed). |

### Problemas comunes

- **`Can't reach database server`:** PostgreSQL no está levantado o el puerto 5432 está ocupado. Revisá `docker compose ps`.
- **Error de CORS o cookie que no se guarda:** abrí el frontend en `http://localhost:5173` (no en `127.0.0.1`), porque `FRONTEND_URL` del backend es ese origen.
- **`import.meta.dirname` indefinido:** tu Node es anterior a 20.11.
