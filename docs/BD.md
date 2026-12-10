# Diagrama Entidad-Relación

```mermaid
erDiagram
  users {
    serial id PK
    text username UK "único, minúsculas"
    text name
    text password_hash
    UserRole role "CUSTOMER | ADMIN"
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
  
  orders {
    serial id PK
    int user_id FK
    text stripe_session_id UK "nullable hasta crear sesión"
    text stripe_payment_intent_id "nullable"
    OrderStatus status "PENDING | PAID"
    int total_cents "centavos USD"
    text currency "usd"
    timestamptz created_at
  }

  cart_items {
    serial id PK
    int user_id FK "UNIQUE con product_id"
    int product_id FK "UNIQUE con user_id"
    int quantity ">= 1"
  }

  order_items {
    serial id PK
    int order_id FK
    int product_id FK
    text product_name "congelado al iniciar checkout"
    int unit_price_cents "congelado al iniciar checkout"
    int quantity
  }

  users ||--o{ orders : "genera"
  users ||--o{ cart_items : "tiene"
  products ||--o{ cart_items : "aparece en"
  orders ||--|{ order_items : "contiene"
  products ||--o{ order_items : "referenciado en"
```
