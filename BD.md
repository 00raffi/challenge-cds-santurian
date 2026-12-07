# Yo
## Tablas y parámetros

users              id, email, password_hash, name, role
products           id, name, name_search, description, price_cents, image_key, active
cart_items         id, user_id, product_id, quantity   (único user+product)
checkout_sessions  id, user_id, stripe_session_id, snapshot (JSON)
orders             id, user_id, stripe_session_id (único), stripe_payment_intent_id, status (PAID), total_cents, currency, created_at
order_items        id, order_id, product_id, product_name, unit_price_cents, quantity


# Gemini

## Detalle técnico para PostgreSQL + Prisma (5 tablas)

Esquema simplificado a **5 tablas** sin JSONB: `users` usa `username` + `name` (sin email) y `orders` maneja el ciclo `PENDING` → `PAID` reemplazando la tabla `checkout_sessions`.

### Diagrama Entidad-Relación completo

```mermaid
erDiagram
  users {
    serial id PK
    text username UK "único, minúsculas"
    text name
    text password_hash
    user_role role "CUSTOMER | ADMIN"
    timestamptz created_at
  }

  products {
    serial id PK
    text name
    text name_search "minúsculas sin tildes"
    text description
    int price_cents "centavos USD (> 0)"
    text image_key
    boolean active "false = archivado"
    timestamptz created_at
    timestamptz updated_at
  }

  cart_items {
    serial id PK
    int user_id FK "UNIQUE con product_id"
    int product_id FK "UNIQUE con user_id"
    int quantity ">= 1"
  }

  orders {
    serial id PK
    int user_id FK
    text stripe_session_id UK "nullable hasta crear sesión"
    text stripe_payment_intent_id "nullable"
    order_status status "PENDING | PAID"
    int total_cents "centavos USD"
    text currency "usd"
    timestamptz created_at
  }

  order_items {
    serial id PK
    int order_id FK
    int product_id FK
    text product_name "congelado al pagar"
    int unit_price_cents "congelado al pagar"
    int quantity
  }

  users ||--o{ cart_items : "tiene"
  products ||--o{ cart_items : "aparece en"
  users ||--o{ orders : "genera"
  orders ||--|{ order_items : "contiene"
  products ||--o{ order_items : "referenciado en"
```

### Convenciones generales
- **IDs:** enteros autoincrementales (`SERIAL` / `Int @id @default(autoincrement())`).
- **Dinero:** enteros en centavos (`INTEGER`, ej. `1500` = `$15.00 USD`) para evitar errores de decimales y coincidir con Stripe.
- **Borrado lógico de productos:** `DELETE` archiva poniendo `active = false`, preservando la integridad de `order_items` históricos.
- **Visibilidad de órdenes:** el cliente solo consulta órdenes con `status = 'PAID'`. Las órdenes `PENDING` actúan como borrador interno con precios congelados hasta que el webhook confirma el pago.

### Definición columna por columna

#### 1. `users`
| Columna | Tipo PostgreSQL | Restricciones | Notas |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | |
| `username` | `TEXT` | `UNIQUE NOT NULL` | Nickname único para login, normalizado en minúsculas. |
| `name` | `TEXT` | `NOT NULL` | Nombre visible del usuario. |
| `password_hash` | `TEXT` | `NOT NULL` | Hash generado con `bcrypt`. |
| `role` | `UserRole` (ENUM) | `NOT NULL DEFAULT 'CUSTOMER'` | Valores: `'CUSTOMER'`, `'ADMIN'`. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### 2. `products`
| Columna | Tipo PostgreSQL | Restricciones | Notas |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | |
| `name` | `TEXT` | `NOT NULL` | Nombre original visible al usuario. |
| `name_search` | `TEXT` | `NOT NULL` | `name` en minúsculas y sin tildes para búsqueda parcial. |
| `description` | `TEXT` | `NOT NULL` | |
| `price_cents` | `INTEGER` | `NOT NULL` | Precio actual en centavos USD (`> 0`, validado en la API). |
| `image_key` | `TEXT` | `NOT NULL` | Clave del archivo en `storage` (disco local o bucket MinIO/S3). |
| `active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | `false` = archivado (oculto en catálogo y bloqueado para compra). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Actualizado automáticamente por Prisma. |

- **Índice:** `(active, name_search)` para acelerar listado de activos y búsqueda por nombre.

#### 3. `cart_items`
| Columna | Tipo PostgreSQL | Restricciones | Notas |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | |
| `user_id` | `INTEGER` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | |
| `product_id` | `INTEGER` | `NOT NULL REFERENCES products(id)` | |
| `quantity` | `INTEGER` | `NOT NULL` | Cantidad de unidades (`>= 1`, validado en la API). |

- **Restricción única:** `UNIQUE (user_id, product_id)` — un solo renglón por producto dentro del carrito de un usuario.

#### 4. `orders`
| Columna | Tipo PostgreSQL | Restricciones | Notas |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Se envía a Stripe en `metadata.orderId`. |
| `user_id` | `INTEGER` | `NOT NULL REFERENCES users(id)` | Índice en `(user_id, status, created_at DESC)` para listar "Mis órdenes" pagadas. |
| `stripe_session_id` | `TEXT` | `UNIQUE` | Se guarda al crear la sesión en Stripe; garantiza **idempotencia** en el webhook. |
| `stripe_payment_intent_id` | `TEXT` | `NULL` | Se completa al recibir el webhook de pago confirmado. |
| `status` | `OrderStatus` (ENUM) | `NOT NULL DEFAULT 'PENDING'` | Valores: `'PENDING'` (borrador interno), `'PAID'` (confirmada por webhook y visible al cliente). |
| `total_cents` | `INTEGER` | `NOT NULL` | Suma de `unit_price_cents * quantity` congelada al iniciar checkout. |
| `currency` | `TEXT` | `NOT NULL DEFAULT 'usd'` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

#### 5. `order_items`
| Columna | Tipo PostgreSQL | Restricciones | Notas |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | |
| `order_id` | `INTEGER` | `NOT NULL REFERENCES orders(id) ON DELETE CASCADE` | |
| `product_id` | `INTEGER` | `NOT NULL REFERENCES products(id)` | Referencia al producto original. |
| `product_name` | `TEXT` | `NOT NULL` | Nombre congelado al iniciar checkout. |
| `unit_price_cents` | `INTEGER` | `NOT NULL` | Precio unitario congelado al iniciar checkout. |
| `quantity` | `INTEGER` | `NOT NULL` | |
