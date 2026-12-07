import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api, User } from './api';
import { AdminProductsPage } from './pages/AdminProductsPage';
import { CatalogPage } from './pages/CatalogPage';
import { LoginPage } from './pages/LoginPage';
import { ProductDetailPage } from './pages/ProductDetailPage';

function AppShell() {
  const [user, setUser] = useState<User | null>(null);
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

  function handleAuthSuccess(loggedUser: User) {
    setUser(loggedUser);
    navigate(loggedUser.role === 'ADMIN' ? '/admin/products' : '/', { replace: true });
  }

  async function handleLogout() {
    await api.logout().catch(() => {});
    setUser(null);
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
          <Route path="/" element={<CatalogPage />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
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
