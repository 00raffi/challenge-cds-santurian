import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDateTime, formatUsd, Order } from '../api';

export function OrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const orderId = Number(id);
    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      setError('ID de orden inválido');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .getOrder(orderId)
      .then((res) => {
        if (!cancelled) setOrder(res.order);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar la orden');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <div className="stack">
      <div className="row-between">
        <Link to="/orders" className="btn btn-secondary">
          ← Volver a mis órdenes
        </Link>
      </div>

      {loading ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Cargando detalle de la orden...
          </p>
        </div>
      ) : error || !order ? (
        <div className="error">{error || 'Orden no encontrada'}</div>
      ) : (
        <section className="card stack">
          <div className="row-between">
            <div className="row">
              <h2 style={{ margin: 0 }}>Orden #{order.id}</h2>
              <span className="badge badge-active">Pagada</span>
            </div>
            <span className="muted">{formatDateTime(order.createdAt)}</span>
          </div>

          <div className="stack">
            {order.items.map((item) => (
              <div key={item.id} className="order-item-row">
                <div>
                  <strong>{item.productName}</strong>
                  <p className="muted" style={{ margin: '0.15rem 0 0' }}>
                    {formatUsd(item.unitPriceCents)} × {item.quantity}
                  </p>
                </div>
                <strong>{formatUsd(item.subtotalCents)}</strong>
              </div>
            ))}
          </div>

          <div className="order-detail-total">
            <span className="muted">
              {order.totalItems} {order.totalItems === 1 ? 'unidad' : 'unidades'} · Total pagado
            </span>
            <span className="cart-total">{formatUsd(order.totalCents)}</span>
          </div>
        </section>
      )}
    </div>
  );
}
