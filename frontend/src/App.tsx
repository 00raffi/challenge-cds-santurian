import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { api, User } from './api';
import { LoginPage } from './pages/LoginPage';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Al cargar la aplicación preguntamos al backend si existe una cookie de sesión activa
  useEffect(() => {
    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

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
    return <LoginPage onAuthSuccess={setUser} />;
  }

  const defaultRoute = user.role === 'ADMIN' ? '/admin/products' : '/';

  return (
    <BrowserRouter>
      <header className="navbar">
        <Link to={defaultRoute} className="navbar-brand">
          Tienda CDS
        </Link>

        <nav className="navbar-links">
          {user.role === 'ADMIN' ? (
            <Link to="/admin/products">Panel Admin</Link>
          ) : (
            <Link to="/">Catálogo</Link>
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
          {user.role === 'ADMIN' ? (
            <>
              <Route
                path="/admin/products"
                element={
                  <div className="card">
                    <h2>Panel de Administración</h2>
                    <p className="muted">
                      Sesión iniciada como administrador. En la Etapa 2 acá va el CRUD de productos.
                    </p>
                  </div>
                }
              />
              <Route path="*" element={<Navigate to="/admin/products" replace />} />
            </>
          ) : (
            <>
              <Route
                path="/"
                element={
                  <div className="card">
                    <h2>Catálogo de Productos</h2>
                    <p className="muted">
                      Sesión iniciada como cliente. En las próximas etapas sumamos catálogo, carrito
                      y pagos con Stripe.
                    </p>
                  </div>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </>
          )}
        </Routes>
      </main>
    </BrowserRouter>
  );
}
