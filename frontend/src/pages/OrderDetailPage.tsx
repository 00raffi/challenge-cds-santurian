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
        if (!cancelled) {
          setOrder(res.order);
          document.title = `Orden #${res.order.id} | TIENDA`;
        }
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
    <div className="page-container">
      <div className="page-header row-between">
        <Link to="/orders" className="btn-plain">
          ← Volver a mis órdenes
        </Link>
      </div>

      {loading ? (
        <section className="sharp-box">
          <p className="muted-text">Cargando detalle de la orden...</p>
        </section>
      ) : error || !order ? (
        <div className="alert-red" role="alert">
          {error || 'Orden no encontrada'}
        </div>
      ) : (
        <section className="sharp-box">
          <div className="order-detail-header row-between">
            <div className="list-row-title-line">
              <h1 className="page-heading">ORDEN #{order.id}</h1>
              <span className="tag-paid">
                {order.status === 'PAID' ? 'Pagada' : order.status}
              </span>
            </div>
            <span className="muted-sm">{formatDateTime(order.createdAt)}</span>
          </div>

          <div>
            {order.items.map((item) => (
              <div key={item.id} className="order-detail-item">
                <div>
                  <div className="text-strong">{item.productName}</div>
                  <div className="list-row-sub">
                    {formatUsd(item.unitPriceCents)} × {item.quantity}
                  </div>
                </div>
                <strong className="text-strong">{formatUsd(item.subtotalCents)}</strong>
              </div>
            ))}
          </div>

          <div className="order-detail-total row-between">
            <span className="muted-sm">
              {order.totalItems} {order.totalItems === 1 ? 'unidad' : 'unidades'} · Total pagado
            </span>
            <span className="text-total" style={{ margin: 0 }}>
              {formatUsd(order.totalCents)}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
