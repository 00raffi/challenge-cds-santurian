import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { api, User } from './api';
import { AdminProductsPage } from './pages/AdminProductsPage';
import { CartPage } from './pages/CartPage';
import { CatalogPage } from './pages/CatalogPage';
import { CheckoutCancelPage } from './pages/CheckoutCancelPage';
import { CheckoutSuccessPage } from './pages/CheckoutSuccessPage';
import { LoginPage } from './pages/LoginPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductDetailPage } from './pages/ProductDetailPage';

function AppShell() {
  const [user, setUser] = useState<User | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Al cargar la aplicación preguntamos al backend si existe una cookie de sesión activa
  useEffect(() => {
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Cargamos el contador del carrito solo para usuarios CUSTOMER
  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER') {
      setCartCount(0);
      return;
    }

    let cancelled = false;
    api
      .getCart()
      .then((res) => {
        if (!cancelled) setCartCount(res.totalItems);
      })
      .catch(() => {
        if (!cancelled) setCartCount(0);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Cerramos el menú lateral al cambiar de ruta
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Si no hay sesión activa, normalizamos la barra de direcciones a `/`
  useEffect(() => {
    if (!loading && !user && (location.pathname !== '/' || location.search !== '' || location.hash !== '')) {
      navigate('/', { replace: true });
    }
  }, [loading, user, location.pathname, location.search, location.hash, navigate]);

  // Actualizamos el título de la pestaña según la ruta actual (WCAG 2.4.2)
  useEffect(() => {
    if (loading) {
      document.title = 'TIENDA';
      return;
    }
    if (!user) {
      document.title = 'Iniciar sesión | TIENDA';
      return;
    }

    const path = location.pathname;
    if (path === '/') document.title = 'Catálogo | TIENDA';
    else if (path.startsWith('/products/')) document.title = 'Producto | TIENDA';
    else if (path === '/cart') document.title = 'Mi carrito | TIENDA';
    else if (path === '/orders') document.title = 'Mis órdenes | TIENDA';
    else if (path.startsWith('/orders/')) document.title = 'Detalle de orden | TIENDA';
    else if (path.startsWith('/checkout')) document.title = 'Checkout | TIENDA';
    else if (path.startsWith('/admin')) document.title = 'Panel Admin | TIENDA';
    else document.title = 'TIENDA';
  }, [loading, user, location.pathname]);

  // Cerramos el menú lateral con Escape
  useEffect(() => {
    if (!sidebarOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSidebarOpen(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  function handleAuthSuccess(loggedUser: User) {
    setUser(loggedUser);
    setSidebarOpen(false);
    navigate(loggedUser.role === 'ADMIN' ? '/admin/products' : '/', { replace: true });
  }

  async function handleLogout() {
    setSidebarOpen(false);
    await api.logout().catch(() => {});
    setUser(null);
    setCartCount(0);
    navigate('/', { replace: true });
  }

  if (loading) {
    return (
      <main className="app-main">
        <div className="page-container">
          <p className="muted-text">Cargando sesión...</p>
        </div>
      </main>
    );
  }

  // Requisito: todo el sitio requiere iniciar sesión
  if (!user) {
    return <LoginPage onAuthSuccess={handleAuthSuccess} />;
  }

  const defaultRoute = user.role === 'ADMIN' ? '/admin/products' : '/';
  const isCatalogActive =
    location.pathname === '/' || location.pathname.startsWith('/products/');
  const isOrdersActive =
    location.pathname.startsWith('/orders') || location.pathname.startsWith('/checkout');
  const isAdminActive = location.pathname.startsWith('/admin');

  return (
    <>
      <header className="store-navbar">
        <button
          type="button"
          className="nav-icon-btn nav-menu-btn"
          onClick={() => setSidebarOpen((open) => !open)}
          aria-label={sidebarOpen ? 'Cerrar menú lateral' : 'Abrir menú lateral'}
          aria-expanded={sidebarOpen}
          aria-controls="sidebar-drawer"
        >
          <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
            <line
              x1="1"
              y1="2.5"
              x2="25"
              y2="2.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
            <line
              x1="1"
              y1="9"
              x2="25"
              y2="9"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
            <line
              x1="1"
              y1="15.5"
              x2="25"
              y2="15.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
          </svg>
        </button>

        <Link to="/" className="store-title" title="Ir al inicio">
          TIENDA
        </Link>

        <div className="navbar-right">
          {user.role === 'CUSTOMER' && (
            <Link
              to="/cart"
              className="nav-icon-btn nav-cart-btn"
              title="Ir a Mi Carrito"
              aria-label={
                cartCount > 0 ? `Ir a Mi Carrito (${cartCount} ítems)` : 'Ir a Mi Carrito'
              }
            >
              <svg width="22" height="20" viewBox="0 0 24 22" fill="none" aria-hidden="true">
                <path
                  d="M1.5 2.5H5L7.6 14.5H19.5L22 6H6.2"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                  strokeLinejoin="miter"
                />
                <circle cx="9.2" cy="19" r="1.6" fill="currentColor" />
                <circle cx="18.2" cy="19" r="1.6" fill="currentColor" />
              </svg>
              {cartCount > 0 && <span className="nav-cart-count">{cartCount}</span>}
            </Link>
          )}

          <button
            type="button"
            className="btn-salir"
            onClick={handleLogout}
            title="Cerrar sesión"
          >
            <span className="salir-text">SALIR</span>
          </button>
        </div>
      </header>

      <div
        className={`sidebar-backdrop${sidebarOpen ? ' open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside
        id="sidebar-drawer"
        className={`sidebar-drawer${sidebarOpen ? ' open' : ''}`}
        aria-label="Menú lateral"
        aria-hidden={!sidebarOpen}
      >
        <nav className="sidebar-nav" aria-label="Navegación principal">
          {user.role === 'ADMIN' ? (
            <>
              <Link
                to="/admin/products"
                className={`sidebar-item${isAdminActive ? ' active' : ''}`}
                aria-current={isAdminActive ? 'page' : undefined}
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => setSidebarOpen(false)}
              >
                <span className="sidebar-label">Panel Admin</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                to="/"
                className={`sidebar-item${isCatalogActive ? ' active' : ''}`}
                aria-current={isCatalogActive ? 'page' : undefined}
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => setSidebarOpen(false)}
              >
                <span className="sidebar-label">Catálogo</span>
                <span aria-hidden="true">→</span>
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/"
                className={`sidebar-item${isCatalogActive ? ' active' : ''}`}
                aria-current={isCatalogActive ? 'page' : undefined}
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => setSidebarOpen(false)}
              >
                <span className="sidebar-label">Catálogo</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                to="/orders"
                className={`sidebar-item${isOrdersActive ? ' active' : ''}`}
                aria-current={isOrdersActive ? 'page' : undefined}
                tabIndex={sidebarOpen ? 0 : -1}
                onClick={() => setSidebarOpen(false)}
              >
                <span className="sidebar-label">Mis órdenes</span>
                <span aria-hidden="true">→</span>
              </Link>
            </>
          )}
        </nav>

        <div className="sidebar-session">
          <div className="sidebar-session-label">Sesión activa</div>
          <div className="sidebar-session-name">{user.name}</div>
          <div className="muted-xs">
            @{user.username} · {user.role}
          </div>
        </div>
      </aside>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route
            path="/products/:id"
            element={
              <ProductDetailPage canShop={user.role === 'CUSTOMER'} onCartChange={setCartCount} />
            }
          />
          {user.role === 'CUSTOMER' && (
            <>
              <Route path="/cart" element={<CartPage onCartChange={setCartCount} />} />
              <Route
                path="/checkout/success"
                element={<CheckoutSuccessPage onCartChange={setCartCount} />}
              />
              <Route path="/checkout/cancel" element={<CheckoutCancelPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/:id" element={<OrderDetailPage />} />
            </>
          )}
          {user.role === 'ADMIN' && (
            <Route path="/admin/products" element={<AdminProductsPage />} />
          )}
          <Route path="*" element={<Navigate to={defaultRoute} replace />} />
        </Routes>
      </main>
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
