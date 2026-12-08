import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDateTime, formatUsd, Order } from '../api';

export function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .listOrders()
      .then((res) => {
        if (!cancelled) setOrders(res.orders);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudieron cargar las órdenes');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>Mis órdenes</h2>
        <Link to="/" className="btn btn-secondary">
          ← Ir al catálogo
        </Link>
      </div>

      {error && <div className="error">{error}</div>}

      {loading ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Cargando órdenes...
          </p>
        </div>
      ) : orders.length === 0 ? (
        <div className="card stack">
          <p className="muted" style={{ margin: 0 }}>
            Todavía no tenés órdenes pagadas.
          </p>
          <div>
            <Link to="/" className="btn">
              Explorar catálogo
            </Link>
          </div>
        </div>
      ) : (
        <section className="stack">
          {orders.map((order) => (
            <article key={order.id} className="card order-card">
              <div className="row-between">
                <div className="row">
                  <strong>Orden #{order.id}</strong>
                  <span className="badge badge-active">Pagada</span>
                </div>
                <span className="muted">{formatDateTime(order.createdAt)}</span>
              </div>

              <div className="row-between">
                <p className="muted" style={{ margin: 0 }}>
                  {order.totalItems} {order.totalItems === 1 ? 'unidad' : 'unidades'} ·{' '}
                  {order.items.map((item) => `${item.productName} ×${item.quantity}`).join(', ')}
                </p>

                <div className="row">
                  <strong>{formatUsd(order.totalCents)}</strong>
                  <Link to={`/orders/${order.id}`} className="btn btn-secondary btn-sm">
                    Ver detalle
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
