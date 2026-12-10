import { useEffect } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';

export function CheckoutCancelPage() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id')?.trim() || '';

  useEffect(() => {
    if (!sessionId) return;
    api.cancelCheckout(sessionId).catch(() => {});
  }, [sessionId]);

  if (!sessionId) {
    return <Navigate to="/cart" replace />;
  }

  return (
    <div className="page-container">
      <div className="page-header row-between">
        <h1 className="page-heading">CHECKOUT</h1>
      </div>

      <section className="sharp-box stack-md">
        <div className="checkout-cancel-banner" role="status">
          Pago cancelado. No se realizó ningún cobro y tu carrito sigue intacto.
        </div>

        <div className="row-between">
          <Link to="/" className="btn-plain">
            ← Ir al catálogo
          </Link>
          <Link to="/cart" className="btn btn--primary">
            Volver al carrito
          </Link>
        </div>
      </section>
    </div>
  );
}
