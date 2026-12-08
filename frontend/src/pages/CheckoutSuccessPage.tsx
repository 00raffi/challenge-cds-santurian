import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api, formatUsd, Order } from '../api';

interface CheckoutSuccessPageProps {
  onCartChange: (totalItems: number) => void;
}

const MAX_ATTEMPTS = 6;
const POLL_INTERVAL_MS = 800;

export function CheckoutSuccessPage({ onCartChange }: CheckoutSuccessPageProps) {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id')?.trim() || '';
  const [order, setOrder] = useState<Order | null>(null);
  const [checking, setChecking] = useState(Boolean(sessionId));
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function refreshCart() {
      try {
        const cart = await api.getCart();
        if (!cancelled) onCartChange(cart.totalItems);
      } catch {
        // Ignoramos errores silenciosos al refrescar contador
      }
    }

    if (!sessionId) {
      return;
    }

    async function pollOrder() {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        if (cancelled) return;

        try {
          const res = await api.listOrders(sessionId);
          if (res.orders.length > 0) {
            if (!cancelled) {
              setOrder(res.orders[0]);
              setChecking(false);
            }
            await refreshCart();
            return;
          }

          if (!res.pending) {
            if (!cancelled) {
              setNotFound(true);
              setChecking(false);
            }
            return;
          }
        } catch {
          // Reintentamos brevemente por si el webhook aún está llegando
        }

        if (attempt < MAX_ATTEMPTS - 1) {
          await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        }
      }

      if (!cancelled) {
        setChecking(false);
        await refreshCart();
      }
    }

    pollOrder();

    return () => {
      cancelled = true;
    };
  }, [sessionId, onCartChange]);

  if (!sessionId || notFound) {
    return <Navigate to="/orders" replace />;
  }

  return (
    <div className="card stack">
      {checking ? (
        <>
          <h2 style={{ margin: 0 }}>Confirmando tu pago...</h2>
          <p className="muted" style={{ margin: 0 }}>
            Estamos esperando la confirmación de Stripe para registrar tu orden.
          </p>
        </>
      ) : order ? (
        <>
          <div className="success">
            ¡Pago confirmado! Tu orden #{order.id} ya quedó registrada.
          </div>
          <p style={{ margin: 0 }}>
            Total abonado: <strong>{formatUsd(order.totalCents)}</strong> ({order.totalItems}{' '}
            {order.totalItems === 1 ? 'unidad' : 'unidades'}).
          </p>
          <div className="row">
            <Link to={`/orders/${order.id}`} className="btn">
              Ver detalle de la orden
            </Link>
            <Link to="/orders" className="btn btn-secondary">
              Ver mis órdenes
            </Link>
            <Link to="/" className="btn btn-secondary">
              Seguir comprando
            </Link>
          </div>
        </>
      ) : (
        <>
          <h2 style={{ margin: 0 }}>Pago recibido</h2>
          <p className="muted" style={{ margin: 0 }}>
            Todavía no recibimos la confirmación del webhook de Stripe. Cuando se procese el pago,
            vas a ver tu orden en <strong>Mis órdenes</strong> y tu carrito se vaciará
            automáticamente.
          </p>
          <div className="row">
            <Link to="/orders" className="btn">
              Ir a mis órdenes
            </Link>
            <Link to="/cart" className="btn btn-secondary">
              Volver al carrito
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
