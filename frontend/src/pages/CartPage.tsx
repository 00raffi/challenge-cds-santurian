import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, Cart, formatUsd } from '../api';

interface CartPageProps {
  onCartChange: (totalItems: number) => void;
}

export function CartPage({ onCartChange }: CartPageProps) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .getCart()
      .then((res) => {
        if (!cancelled) {
          setCart(res);
          onCartChange(res.totalItems);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar el carrito');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [onCartChange]);

  async function handleUpdateQuantity(productId: number, quantity: number) {
    if (quantity < 1) return;
    setUpdatingId(productId);
    setError('');

    try {
      const updated = await api.updateCartItem(productId, quantity);
      setCart(updated);
      onCartChange(updated.totalItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la cantidad');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleRemove(productId: number) {
    setUpdatingId(productId);
    setError('');

    try {
      const updated = await api.removeCartItem(productId);
      setCart(updated);
      onCartChange(updated.totalItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar el producto');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCheckout() {
    setCheckingOut(true);
    setError('');

    try {
      const { url } = await api.createCheckout();
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar el pago');
      setCheckingOut(false);
    }
  }

  const items = cart?.items ?? [];

  return (
    <div className="stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>Mi Carrito</h2>
        <Link to="/" className="btn btn-secondary">
          ← Seguir comprando
        </Link>
      </div>

      {error && <div className="error">{error}</div>}

      {cart?.hasUnavailableItems && (
        <div className="warning">
          Hay productos no disponibles en tu carrito. Quitalos antes de avanzar al pago.
        </div>
      )}

      {loading ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Cargando carrito...
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="card stack">
          <p className="muted" style={{ margin: 0 }}>
            Tu carrito está vacío.
          </p>
          <div>
            <Link to="/" className="btn">
              Ir al catálogo
            </Link>
          </div>
        </div>
      ) : (
        <>
          <section className="card stack">
            {items.map((item) => {
              const busy = updatingId === item.productId;
              return (
                <div
                  key={item.productId}
                  className={`cart-row${item.active ? '' : ' cart-row-unavailable'}`}
                >
                  <img className="thumb" src={item.imageUrl} alt={item.name} />

                  <div className="product-row-info">
                    <div className="row">
                      {item.active ? (
                        <Link to={`/products/${item.productId}`} className="product-card-title">
                          {item.name}
                        </Link>
                      ) : (
                        <strong>{item.name}</strong>
                      )}
                      {!item.active && (
                        <span className="badge badge-archived">No disponible</span>
                      )}
                    </div>
                    <p className="muted" style={{ margin: '0.2rem 0 0' }}>
                      {item.active
                        ? `Precio unitario: ${formatUsd(item.unitPriceCents)}`
                        : 'Este producto ya no está disponible y no se suma al total.'}
                    </p>
                  </div>

                  <div className="qty-control" aria-label={`Cantidad de ${item.name}`}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy || !item.active || item.quantity <= 1}
                      onClick={() => handleUpdateQuantity(item.productId, item.quantity - 1)}
                      aria-label={`Disminuir cantidad de ${item.name}`}
                    >
                      −
                    </button>
                    <span className="qty-value">{item.quantity}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy || !item.active}
                      onClick={() => handleUpdateQuantity(item.productId, item.quantity + 1)}
                      aria-label={`Aumentar cantidad de ${item.name}`}
                    >
                      +
                    </button>
                  </div>

                  {item.active && (
                    <div className="cart-subtotal">
                      <span className="muted" style={{ fontSize: '0.8rem' }}>
                        Subtotal
                      </span>
                      <strong>{formatUsd(item.subtotalCents)}</strong>
                    </div>
                  )}

                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busy}
                    onClick={() => handleRemove(item.productId)}
                  >
                    Quitar
                  </button>
                </div>
              );
            })}
          </section>

          <section className="card cart-summary">
            <div>
              <p className="muted" style={{ margin: 0 }}>
                {cart!.totalItems} {cart!.totalItems === 1 ? 'unidad' : 'unidades'} · Sin impuestos
                ni envío
              </p>
              <p className="cart-total" style={{ margin: '0.25rem 0 0' }}>
                Total: {formatUsd(cart!.totalCents)}
              </p>
            </div>
            <button
              type="button"
              className="btn"
              disabled={checkingOut || updatingId !== null || cart!.hasUnavailableItems}
              onClick={handleCheckout}
            >
              {checkingOut ? 'Redirigiendo a Stripe...' : 'Pagar con Stripe'}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
