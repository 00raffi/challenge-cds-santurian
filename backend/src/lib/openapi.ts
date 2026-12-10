import type { JsonObject } from 'swagger-ui-express';

const errorRef = { $ref: '#/components/schemas/ErrorResponse' };

function jsonResponse(description: string, schema: JsonObject) {
  return {
    description,
    content: {
      'application/json': { schema },
    },
  };
}

function errorResponse(description: string) {
  return jsonResponse(description, errorRef);
}

/**
 * Especificación OpenAPI 3.0.3 de la API REST.
 * Se expone en JSON crudo (`GET /api/docs.json`) y en interfaz interactiva (`GET /api/docs`).
 */
export const openApiSpec: JsonObject = {
  openapi: '3.0.3',
  info: {
    title: 'CDS E-commerce API',
    version: '1.0.0',
    description:
      'API REST de catálogo de productos, panel de administración con imágenes en MinIO/S3, carrito persistido en PostgreSQL, checkout con Stripe (Test Mode + Webhook idempotente) y consulta de órdenes.\n\n' +
      'Para probar endpoints protegidos desde Swagger UI: ejecutá `POST /api/auth/login` (por ejemplo con el admin `admin` / `admin1234` o un cliente registrado) y el navegador enviará automáticamente la cookie `httpOnly` `token` en las peticiones siguientes.',
  },
  // URL relativa: funciona tanto en http://localhost:4000/api/docs como detrás del proxy /api
  servers: [{ url: '/' }],
  tags: [
    { name: 'Health', description: 'Verificación de estado del servicio' },
    { name: 'Auth', description: 'Registro, inicio y cierre de sesión con cookie httpOnly' },
    { name: 'Products', description: 'Catálogo público de productos activos (requiere sesión)' },
    { name: 'Admin Products', description: 'CRUD de productos e imágenes (solo rol ADMIN)' },
    { name: 'Cart', description: 'Carrito de compras en BD con precios actualizados (solo rol CUSTOMER)' },
    { name: 'Checkout', description: 'Stripe Checkout Sessions y webhook firmado (Test Mode, USD)' },
    { name: 'Orders', description: 'Historial y detalle de órdenes pagadas propias (solo rol CUSTOMER)' },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'token',
        description: 'Cookie httpOnly con JWT generada por `/api/auth/login` o `/api/auth/register`.',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Descripción legible del error' },
            },
          },
        },
      },
      User: {
        type: 'object',
        required: ['id', 'username', 'name', 'role'],
        properties: {
          id: { type: 'integer', example: 1 },
          username: { type: 'string', example: 'admin' },
          name: { type: 'string', example: 'Administrador' },
          role: { type: 'string', enum: ['CUSTOMER', 'ADMIN'], example: 'CUSTOMER' },
        },
      },
      Product: {
        type: 'object',
        required: ['id', 'name', 'description', 'priceCents', 'imageUrl', 'active', 'createdAt', 'updatedAt'],
        properties: {
          id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Café Térmico de Acero' },
          description: { type: 'string', example: 'Vaso térmico de doble pared de 450 ml.' },
          priceCents: { type: 'integer', example: 2490, description: 'Precio unitario en centavos USD' },
          imageUrl: { type: 'string', example: 'http://localhost:9000/products/550e8400-e29b-41d4-a716-446655440000.png' },
          active: { type: 'boolean', example: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      PaginatedProducts: {
        type: 'object',
        required: ['items', 'page', 'pageSize', 'total', 'totalPages'],
        properties: {
          items: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
          page: { type: 'integer', example: 1 },
          pageSize: { type: 'integer', example: 12 },
          total: { type: 'integer', example: 28 },
          totalPages: { type: 'integer', example: 3 },
        },
      },
      CartItem: {
        type: 'object',
        required: ['productId', 'name', 'imageUrl', 'unitPriceCents', 'quantity', 'subtotalCents', 'active'],
        properties: {
          productId: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Café Térmico de Acero' },
          imageUrl: { type: 'string', example: 'http://localhost:9000/products/ejemplo.png' },
          unitPriceCents: { type: 'integer', example: 2490 },
          quantity: { type: 'integer', example: 2 },
          subtotalCents: { type: 'integer', example: 4980 },
          active: { type: 'boolean', example: true },
        },
      },
      Cart: {
        type: 'object',
        required: ['items', 'totalItems', 'totalCents', 'currency', 'hasUnavailableItems'],
        properties: {
          items: { type: 'array', items: { $ref: '#/components/schemas/CartItem' } },
          totalItems: { type: 'integer', example: 2 },
          totalCents: { type: 'integer', example: 4980 },
          currency: { type: 'string', enum: ['usd'], example: 'usd' },
          hasUnavailableItems: { type: 'boolean', example: false },
        },
      },
      OrderItem: {
        type: 'object',
        required: ['id', 'productId', 'productName', 'unitPriceCents', 'quantity', 'subtotalCents'],
        properties: {
          id: { type: 'integer', example: 10 },
          productId: { type: 'integer', example: 1 },
          productName: { type: 'string', example: 'Café Térmico de Acero' },
          unitPriceCents: { type: 'integer', example: 2490 },
          quantity: { type: 'integer', example: 2 },
          subtotalCents: { type: 'integer', example: 4980 },
        },
      },
      Order: {
        type: 'object',
        required: ['id', 'status', 'totalCents', 'currency', 'totalItems', 'createdAt', 'items'],
        properties: {
          id: { type: 'integer', example: 5 },
          status: { type: 'string', enum: ['PAID'], example: 'PAID' },
          totalCents: { type: 'integer', example: 4980 },
          currency: { type: 'string', example: 'usd' },
          totalItems: { type: 'integer', example: 2 },
          createdAt: { type: 'string', format: 'date-time' },
          items: { type: 'array', items: { $ref: '#/components/schemas/OrderItem' } },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Estado del servidor',
        responses: {
          '200': jsonResponse('Backend operativo', {
            type: 'object',
            required: ['ok'],
            properties: { ok: { type: 'boolean', example: true } },
          }),
        },
      },
    },

    // --- Auth ---
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Registrar un cliente (rol CUSTOMER)',
        description: 'Crea un usuario con rol `CUSTOMER` y setea la cookie `httpOnly` `token`.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'name', 'password'],
                properties: {
                  username: {
                    type: 'string',
                    minLength: 3,
                    maxLength: 30,
                    pattern: '^[a-z0-9._-]{3,30}$',
                    example: 'cliente1',
                  },
                  name: { type: 'string', minLength: 2, maxLength: 80, example: 'Ana Pérez' },
                  password: { type: 'string', minLength: 8, example: 'password123' },
                },
              },
            },
          },
        },
        responses: {
          '201': jsonResponse('Usuario registrado', {
            type: 'object',
            required: ['user'],
            properties: { user: { $ref: '#/components/schemas/User' } },
          }),
          '400': errorResponse('Datos inválidos (`VALIDATION_ERROR`)'),
          '409': errorResponse('Nombre de usuario ya en uso (`USERNAME_TAKEN`)'),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Iniciar sesión',
        description: 'Valida `username` y `password` y setea la cookie `httpOnly` `token`.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'password'],
                properties: {
                  username: { type: 'string', example: 'admin' },
                  password: { type: 'string', example: 'admin1234' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Sesión iniciada', {
            type: 'object',
            required: ['user'],
            properties: { user: { $ref: '#/components/schemas/User' } },
          }),
          '400': errorResponse('Faltan credenciales (`VALIDATION_ERROR`)'),
          '401': errorResponse('Usuario o contraseña incorrectos (`INVALID_CREDENTIALS`)'),
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Cerrar sesión',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': jsonResponse('Cookie de sesión eliminada', {
            type: 'object',
            required: ['ok'],
            properties: { ok: { type: 'boolean', example: true } },
          }),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Obtener usuario autenticado actual',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': jsonResponse('Usuario actual', {
            type: 'object',
            required: ['user'],
            properties: { user: { $ref: '#/components/schemas/User' } },
          }),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
        },
      },
    },

    // --- Products (Catálogo) ---
    '/api/products': {
      get: {
        tags: ['Products'],
        summary: 'Listar catálogo de productos activos (paginado)',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'search',
            in: 'query',
            description: 'Búsqueda parcial por nombre (sin distinguir mayúsculas ni tildes)',
            schema: { type: 'string', example: 'cafe' },
          },
          {
            name: 'page',
            in: 'query',
            description: 'Número de página (>= 1)',
            schema: { type: 'integer', default: 1, minimum: 1 },
          },
          {
            name: 'pageSize',
            in: 'query',
            description: 'Cantidad por página (1 a 50)',
            schema: { type: 'integer', default: 12, minimum: 1, maximum: 50 },
          },
        ],
        responses: {
          '200': jsonResponse('Listado paginado de productos activos', {
            $ref: '#/components/schemas/PaginatedProducts',
          }),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
        },
      },
    },
    '/api/products/{id}': {
      get: {
        tags: ['Products'],
        summary: 'Detalle de un producto activo',
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        ],
        responses: {
          '200': jsonResponse('Detalle del producto', {
            type: 'object',
            required: ['product'],
            properties: { product: { $ref: '#/components/schemas/Product' } },
          }),
          '400': errorResponse('ID inválido (`VALIDATION_ERROR`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '404': errorResponse('Producto inexistente o archivado (`PRODUCT_NOT_FOUND`)'),
        },
      },
    },

    // --- Admin Products ---
    '/api/admin/products': {
      get: {
        tags: ['Admin Products'],
        summary: 'Listar todos los productos (activos y archivados)',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': jsonResponse('Listado completo para administración', {
            type: 'object',
            required: ['products'],
            properties: {
              products: { type: 'array', items: { $ref: '#/components/schemas/Product' } },
            },
          }),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol ADMIN (`FORBIDDEN`)'),
        },
      },
      post: {
        tags: ['Admin Products'],
        summary: 'Crear producto con imagen obligatoria',
        description: 'Recibe `multipart/form-data`. Acepta JPG, PNG o WebP de hasta 5 MB (validando magic bytes) y sube el archivo a MinIO/S3.',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['name', 'description', 'priceCents', 'image'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 120, example: 'Café Térmico' },
                  description: { type: 'string', minLength: 1, maxLength: 1000, example: 'Vaso térmico 450 ml' },
                  priceCents: { type: 'integer', minimum: 1, example: 2490 },
                  image: { type: 'string', format: 'binary', description: 'Imagen JPG, PNG o WebP (<= 5 MB)' },
                },
              },
            },
          },
        },
        responses: {
          '201': jsonResponse('Producto creado', {
            type: 'object',
            required: ['product'],
            properties: { product: { $ref: '#/components/schemas/Product' } },
          }),
          '400': errorResponse(
            'Validación, tipo o tamaño de imagen inválido (`VALIDATION_ERROR`, `INVALID_IMAGE_TYPE`, `INVALID_IMAGE`, `IMAGE_TOO_LARGE`, `UPLOAD_ERROR`)',
          ),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol ADMIN (`FORBIDDEN`)'),
          '502': errorResponse('Error almacenando imagen en S3/MinIO (`STORAGE_ERROR`)'),
        },
      },
    },
    '/api/admin/products/{id}': {
      put: {
        tags: ['Admin Products'],
        summary: 'Editar producto y/o reemplazar imagen',
        description: 'Recibe `multipart/form-data`. Si se envía una imagen nueva, reemplaza la anterior y la borra de MinIO/S3.',
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        ],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['name', 'description', 'priceCents'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 120 },
                  description: { type: 'string', minLength: 1, maxLength: 1000 },
                  priceCents: { type: 'integer', minimum: 1 },
                  active: { type: 'boolean', description: 'Permite archivar o reactivar el producto' },
                  image: { type: 'string', format: 'binary', description: 'Opcional: reemplaza la imagen actual' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Producto actualizado', {
            type: 'object',
            required: ['product'],
            properties: { product: { $ref: '#/components/schemas/Product' } },
          }),
          '400': errorResponse(
            'Datos o imagen inválidos (`VALIDATION_ERROR`, `INVALID_IMAGE_TYPE`, `INVALID_IMAGE`, `IMAGE_TOO_LARGE`, `UPLOAD_ERROR`)',
          ),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol ADMIN (`FORBIDDEN`)'),
          '404': errorResponse('Producto no encontrado (`PRODUCT_NOT_FOUND`)'),
          '502': errorResponse('Error almacenando imagen en S3/MinIO (`STORAGE_ERROR`)'),
        },
      },
      delete: {
        tags: ['Admin Products'],
        summary: 'Archivar producto (borrado lógico)',
        description: 'Marca `active = false` para ocultarlo del catálogo sin romper órdenes históricas.',
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        ],
        responses: {
          '200': jsonResponse('Producto archivado', {
            type: 'object',
            required: ['product'],
            properties: { product: { $ref: '#/components/schemas/Product' } },
          }),
          '400': errorResponse('ID inválido (`VALIDATION_ERROR`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol ADMIN (`FORBIDDEN`)'),
          '404': errorResponse('Producto no encontrado (`PRODUCT_NOT_FOUND`)'),
        },
      },
    },

    // --- Cart ---
    '/api/cart': {
      get: {
        tags: ['Cart'],
        summary: 'Ver carrito actual (precios y disponibilidad desde BD)',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': jsonResponse('Carrito del cliente', { $ref: '#/components/schemas/Cart' }),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
        },
      },
    },
    '/api/cart/items': {
      post: {
        tags: ['Cart'],
        summary: 'Agregar producto activo al carrito',
        description: 'Si el producto ya existe en el carrito, suma la cantidad indicada.',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['productId'],
                properties: {
                  productId: { type: 'integer', minimum: 1, example: 1 },
                  quantity: { type: 'integer', minimum: 1, maximum: 99, default: 1, example: 1 },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Carrito actualizado', { $ref: '#/components/schemas/Cart' }),
          '400': errorResponse('Datos inválidos o producto archivado (`VALIDATION_ERROR`, `PRODUCT_UNAVAILABLE`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
          '404': errorResponse('Producto no encontrado (`PRODUCT_NOT_FOUND`)'),
        },
      },
    },
    '/api/cart/items/{productId}': {
      patch: {
        tags: ['Cart'],
        summary: 'Modificar cantidad de un producto del carrito',
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: 'productId', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['quantity'],
                properties: {
                  quantity: { type: 'integer', minimum: 1, maximum: 99, example: 3 },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Carrito actualizado', { $ref: '#/components/schemas/Cart' }),
          '400': errorResponse('Cantidad inválida o producto archivado'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
          '404': errorResponse('El producto no está en el carrito (`CART_ITEM_NOT_FOUND`)'),
        },
      },
      delete: {
        tags: ['Cart'],
        summary: 'Quitar un producto del carrito',
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: 'productId', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        ],
        responses: {
          '200': jsonResponse('Carrito actualizado', { $ref: '#/components/schemas/Cart' }),
          '400': errorResponse('ID inválido (`VALIDATION_ERROR`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
          '404': errorResponse('El producto no está en el carrito (`CART_ITEM_NOT_FOUND`)'),
        },
      },
    },

    // --- Checkout & Webhook ---
    '/api/checkout': {
      post: {
        tags: ['Checkout'],
        summary: 'Iniciar pago con Stripe Checkout',
        description:
          'Valida carrito no vacío y productos activos en BD, crea una orden `PENDING` congelando nombres y precios, abre una Stripe Checkout Session en USD y devuelve la URL segura de pago.',
        security: [{ cookieAuth: [] }],
        responses: {
          '201': jsonResponse('Sesión de pago creada', {
            type: 'object',
            required: ['url', 'orderId'],
            properties: {
              url: { type: 'string', example: 'https://checkout.stripe.com/c/pay/cs_test_...' },
              orderId: { type: 'integer', example: 5 },
            },
          }),
          '400': errorResponse('Carrito vacío o con productos no disponibles (`EMPTY_CART`, `PRODUCT_UNAVAILABLE`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
          '500': errorResponse('Stripe no configurado en el servidor (`STRIPE_NOT_CONFIGURED`)'),
          '502': errorResponse('Error iniciando sesión con Stripe (`PAYMENT_PROVIDER_ERROR`)'),
        },
      },
    },
    '/api/checkout/cancel': {
      post: {
        tags: ['Checkout'],
        summary: 'Limpiar orden PENDING al cancelar en Stripe',
        description: 'Elimina la orden `PENDING` propia asociada a la sesión cancelada, dejando el carrito intacto.',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['sessionId'],
                properties: {
                  sessionId: { type: 'string', example: 'cs_test_a1b2c3' },
                },
              },
            },
          },
        },
        responses: {
          '200': jsonResponse('Cancelación procesada', {
            type: 'object',
            required: ['ok'],
            properties: { ok: { type: 'boolean', example: true } },
          }),
          '400': errorResponse('Falta `sessionId` (`VALIDATION_ERROR`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
        },
      },
    },
    '/api/webhooks/stripe': {
      post: {
        tags: ['Checkout'],
        summary: 'Webhook firmado de Stripe',
        description:
          'Recibe el body crudo (`application/json`) y valida la cabecera `stripe-signature`. Ante pago confirmado pasa la orden de `PENDING` a `PAID` y vacía el carrito en una transacción idempotente; ante expiración o fallo elimina la orden `PENDING`.',
        parameters: [
          {
            name: 'stripe-signature',
            in: 'header',
            required: true,
            description: 'Firma criptográfica enviada por Stripe',
            schema: { type: 'string' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', description: 'Evento JSON crudo enviado por Stripe' },
            },
          },
        },
        responses: {
          '200': jsonResponse('Evento recibido y procesado', {
            type: 'object',
            required: ['received'],
            properties: { received: { type: 'boolean', example: true } },
          }),
          '400': errorResponse('Firma inválida o faltante (`INVALID_WEBHOOK_SIGNATURE`)'),
          '500': errorResponse('Stripe no configurado en el servidor (`STRIPE_NOT_CONFIGURED`)'),
        },
      },
    },

    // --- Orders ---
    '/api/orders': {
      get: {
        tags: ['Orders'],
        summary: 'Listar órdenes pagadas propias (PAID)',
        security: [{ cookieAuth: [] }],
        parameters: [
          {
            name: 'sessionId',
            in: 'query',
            description: 'Opcional: filtra por Stripe Session ID (usado por `/checkout/success` para aguardar al webhook)',
            schema: { type: 'string', example: 'cs_test_a1b2c3' },
          },
        ],
        responses: {
          '200': jsonResponse('Historial de órdenes pagadas', {
            type: 'object',
            required: ['orders'],
            properties: {
              orders: { type: 'array', items: { $ref: '#/components/schemas/Order' } },
              pending: {
                type: 'boolean',
                description: 'Presente solo cuando se consulta con `sessionId`: indica si existe una sesión propia todavía en estado `PENDING`',
              },
            },
          }),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
        },
      },
    },
    '/api/orders/{id}': {
      get: {
        tags: ['Orders'],
        summary: 'Detalle de una orden pagada propia',
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        ],
        responses: {
          '200': jsonResponse('Detalle de la orden con precios congelados', {
            type: 'object',
            required: ['order'],
            properties: { order: { $ref: '#/components/schemas/Order' } },
          }),
          '400': errorResponse('ID inválido (`VALIDATION_ERROR`)'),
          '401': errorResponse('No autenticado (`UNAUTHORIZED`)'),
          '403': errorResponse('Requiere rol CUSTOMER (`FORBIDDEN`)'),
          '404': errorResponse('Orden inexistente, ajena o todavía PENDING (`ORDER_NOT_FOUND`)'),
        },
      },
    },
  },
};
