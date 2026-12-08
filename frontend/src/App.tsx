import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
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
  const navigate = useNavigate();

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

  function handleAuthSuccess(loggedUser: User) {
    setUser(loggedUser);
    navigate(loggedUser.role === 'ADMIN' ? '/admin/products' : '/', { replace: true });
  }

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
    setCartCount(0);
  }

  if (loading) {
    return (
      <main className="container">
        <p className="muted">Cargando sesión...</p>
      </main>
    );
  }

  // Requisito: todo el sitio requiere iniciar sesión
  if (!user) {
    return <LoginPage onAuthSuccess={handleAuthSuccess} />;
  }

  const defaultRoute = user.role === 'ADMIN' ? '/admin/products' : '/';

  return (
    <>
      <header className="navbar">
        <Link to={defaultRoute} className="navbar-brand">
          Tienda CDS
        </Link>

        <nav className="navbar-links">
          {user.role === 'ADMIN' && <Link to="/admin/products">Panel Admin</Link>}
          <Link to="/">Catálogo</Link>
          {user.role === 'CUSTOMER' && (
            <>
              <Link to="/cart">Carrito{cartCount > 0 ? ` (${cartCount})` : ''}</Link>
              <Link to="/orders">Mis órdenes</Link>
            </>
          )}

          <span className="muted">
            {user.name} (@{user.username})
          </span>
          <span className="badge">{user.role}</span>
          <button type="button" className="btn btn-secondary" onClick={handleLogout}>
            Salir
          </button>
        </nav>
      </header>

      <main className="container">
        <Routes>
          <Route
            path="/"
            element={
              <CatalogPage canShop={user.role === 'CUSTOMER'} onCartChange={setCartCount} />
            }
          />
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
