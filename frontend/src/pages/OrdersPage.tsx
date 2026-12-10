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
    <div className="page-container">
      <div className="page-header row-between">
        <h1 className="page-heading">MIS ÓRDENES</h1>
      </div>

      <div className="stack-md">
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <section className="sharp-box">
            <p className="muted-text">Cargando órdenes...</p>
          </section>
        ) : error ? null : orders.length === 0 ? (
          <section className="sharp-box row-between">
            <p className="muted-text">Todavía no tenés órdenes pagadas.</p>
            <Link to="/" className="btn btn--primary">
              Explorar catálogo
            </Link>
          </section>
        ) : (
          <section className="stack-md">
            {orders.map((order) => (
              <article key={order.id} className="sharp-box stack-sm">
                <div className="row-between">
                  <div className="list-row-title-line">
                    <strong className="order-card-id">ORDEN #{order.id}</strong>
                    <span className="tag-paid">
                      {order.status === 'PAID' ? 'Pagada' : order.status}
                    </span>
                  </div>
                  <span className="muted-sm">{formatDateTime(order.createdAt)}</span>
                </div>

                <div className="row-between">
                  <p className="order-card-summary">
                    {order.totalItems} {order.totalItems === 1 ? 'unidad' : 'unidades'} ·{' '}
                    {order.items
                      .map((item) => `${item.productName} ×${item.quantity}`)
                      .join(', ')}
                  </p>

                  <div className="row-actions">
                    <strong className="order-card-total">{formatUsd(order.totalCents)}</strong>
                    <Link
                      to={`/orders/${order.id}`}
                      className="btn-plain"
                      aria-label={`Ver detalle de la orden #${order.id}`}
                    >
                      Ver detalle →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
