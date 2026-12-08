import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';

export function CheckoutCancelPage() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id')?.trim() || '';

  useEffect(() => {
    if (!sessionId) return;
    api.cancelCheckout(sessionId).catch(() => {});
  }, [sessionId]);

  return (
    <div className="card stack">
      <div className="warning">
        Pago cancelado. No se realizó ningún cobro y tu carrito sigue intacto.
      </div>
      <div className="row">
        <Link to="/cart" className="btn">
          Volver al carrito
        </Link>
        <Link to="/" className="btn btn-secondary">
          Ir al catálogo
        </Link>
      </div>
    </div>
  );
}
