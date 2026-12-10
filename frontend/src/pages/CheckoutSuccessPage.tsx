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
    <div className="page-container">
      {checking ? (
        <>
          <div className="page-header row-between">
            <h1 className="page-heading">CONFIRMANDO PAGO</h1>
          </div>
          <section className="sharp-box stack-md">
            <p className="checkout-body">
              Estamos esperando la confirmación de Stripe para registrar tu orden.
            </p>
          </section>
        </>
      ) : order ? (
        <>
          <div className="page-header row-between">
            <h1 className="page-heading">PAGO CONFIRMADO</h1>
          </div>
          <section className="sharp-box stack-md">
            <div>
              <p className="checkout-lead">
                Tu orden <strong>#{order.id}</strong> ya quedó registrada.
              </p>
              <p className="muted-text">
                Total abonado: <strong>{formatUsd(order.totalCents)}</strong> ({order.totalItems}{' '}
                {order.totalItems === 1 ? 'unidad' : 'unidades'}).
              </p>
            </div>

            <div className="row-between">
              <Link to="/" className="btn-plain">
                ← Seguir comprando
              </Link>
              <Link to={`/orders/${order.id}`} className="btn btn--primary">
                Ver detalle de la orden
              </Link>
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="page-header row-between">
            <h1 className="page-heading">PAGO EN PROCESO</h1>
          </div>
          <section className="sharp-box stack-md">
            <p className="checkout-body">
              Todavía no recibimos la confirmación del webhook de Stripe. Cuando se procese el
              pago, vas a ver tu orden en <strong>Mis órdenes</strong> y tu carrito se vaciará
              automáticamente.
            </p>
            <div className="row-between">
              <Link to="/cart" className="btn-plain">
                ← Volver al carrito
              </Link>
              <Link to="/orders" className="btn btn--primary">
                Ir a mis órdenes
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
