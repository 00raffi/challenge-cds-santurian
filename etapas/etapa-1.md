# Yo

# Gemini

## Etapa 1 — Base del proyecto, PostgreSQL (Prisma) y Autenticación

| | |
|---|---|
| **Objetivo** | Que un usuario pueda registrarse, iniciar y cerrar sesión, con la base de datos lista y el sitio bloqueado sin sesión. |
| **Estado** | ✅ Completa (commit `93f419b` + tests `90c0c4d`) |
| **Depende de** | Nada (es la base). |
| **Habilita** | Etapa 2: el panel admin necesita sesión y rol `ADMIN`. |
| **Requisitos de la letra que cubre** | Registro, login, logout, roles `CUSTOMER`/`ADMIN`, base de datos persistente. |

### Qué se implementó

1. **Infraestructura local y repositorio:**
   - `docker-compose.yml`: levanta PostgreSQL 16 en `localhost:5432` con volumen persistente `postgres_data` y `healthcheck`.
   - `.gitignore`: excluye `node_modules/`, `dist/`, `.env`, `backend/uploads/` y archivos temporales.
2. **Base de datos (`backend/prisma/`):**
   - `schema.prisma`: define las 5 tablas acordadas (`users`, `products`, `cart_items`, `orders`, `order_items`), los enums `UserRole` (`CUSTOMER`, `ADMIN`) y `OrderStatus` (`PENDING`, `PAID`), claves foráneas, unicidad e índices.
   - `migrations/20261205005731_init/migration.sql`: migración inicial generada y aplicada en PostgreSQL.
   - `seed.ts`: script idempotente (`upsert`) que crea el primer usuario `ADMIN` usando variables de `.env` (`admin` / `admin1234` por defecto) con contraseña hasheada con `bcryptjs`.
3. **Backend base y autenticación (`backend/src/`):**
   - `lib/prisma.ts`: instancia única de `PrismaClient`.
   - `middlewares/error.ts`: clase `AppError`, manejador `404` y middleware global de errores con respuesta uniforme `{ error: { code, message } }`.
   - `middlewares/auth.ts`: firma y borra la cookie `httpOnly` (`SameSite=Lax`) con JWT (`userId`), middleware `requireAuth` (valida cookie y carga el usuario desde PostgreSQL en `req.user`) y `requireRole` (protege rutas por rol).
   - `routes/auth.ts`:
     - `POST /api/auth/register`: registra siempre con rol `CUSTOMER`, valida `username` único en minúsculas, `name` y `password` ≥ 8 caracteres.
     - `POST /api/auth/login`: valida credenciales contra `bcrypt` y setea cookie `httpOnly`.
     - `POST /api/auth/logout`: borra la cookie de sesión.
     - `GET /api/auth/me`: devuelve el usuario autenticado actual.
   - `app.ts` e `index.ts`: Express configurado con `cors({ credentials: true })`, `cookie-parser`, `express.json()`, `/api/health`, `/api/auth` y middlewares de error.
4. **Frontend mínimo (`frontend/src/`):**
   - React + Vite + TypeScript con proxy `/api` y `/uploads` hacia el backend (`vite.config.ts`).
   - `api.ts`: helper único `apiFetch` enviando `credentials: 'include'`.
   - `pages/LoginPage.tsx`: pantalla simple para iniciar sesión o registrarse.
   - `App.tsx` y `styles.css`: layout responsive mínimo, bloqueo total del sitio sin sesión y vistas iniciales separadas para `ADMIN` y `CUSTOMER`.
5. **Tests automatizados (`backend/tests/` — Vitest + Supertest):**
   - Configuración base (`vitest.config.ts`, `globalSetup.ts` con base aislada `ecommerce_test`, `helpers.ts`).
   - `auth.test.ts` (5 tests): registro como `CUSTOMER` + cookie `httpOnly`, validación básica (password < 8 chars y `username` duplicado), login válido/inválido, `GET /api/auth/me` (`200` y `401`) y `logout`.

### Estado en que queda el proyecto

- **Base de datos:** PostgreSQL levantado, 5 tablas creadas con la migración inicial y primer usuario `ADMIN` cargado por seed.
- **Autenticación:** flujo completo verificado contra PostgreSQL (`401` sin cookie, login `ADMIN` con cookie `HttpOnly` + `SameSite=Lax`, `/me`, `logout`, rechazo de password < 8 y de `username` duplicado, registro `CUSTOMER` normalizando `username`).
- **Tests automatizados (`npm test`):** `auth.test.ts` (5 tests) pasando contra `ecommerce_test`.
- **Compilación:** `backend` (`tsc`) y `frontend` (`tsc --noEmit && vite build`) compilan sin errores ni advertencias.
- **Pendiente para la Etapa 2:** gestión CRUD de productos por parte del `ADMIN` y subida/validación de imágenes desacoplada en `storage.ts`.
