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
    <div className="page-container">
      <div className="page-header row-between">
        <h1 className="page-heading">MI CARRITO</h1>
      </div>

      <div className="stack-md">
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}

        {cart?.hasUnavailableItems && (
          <div className="alert-red" role="alert">
            Hay productos no disponibles en tu carrito. Quitalos antes de avanzar al pago.
          </div>
        )}

        {loading ? (
          <section className="sharp-box">
            <p className="muted-text">Cargando carrito...</p>
          </section>
        ) : error && !cart ? null : items.length === 0 ? (
          <section className="sharp-box row-between">
            <p className="muted-text">Tu carrito está vacío.</p>
            <Link to="/" className="btn btn--primary">
              Ir al catálogo
            </Link>
          </section>
        ) : (
          <>
            <section className="sharp-box">
              {items.map((item) => {
                const busy = updatingId === item.productId;
                return (
                  <div
                    key={item.productId}
                    className={`list-row${item.active ? '' : ' unavailable'}`}
                  >
                    <img
                      className="thumb"
                      src={item.imageUrl}
                      alt={item.name}
                      width={80}
                      height={80}
                      loading="lazy"
                    />

                    <div className="list-row-info">
                      <div className="list-row-title-line">
                        {item.active ? (
                          <Link
                            to={`/products/${item.productId}`}
                            className="list-row-name-link"
                          >
                            {item.name}
                          </Link>
                        ) : (
                          <span className="text-strong">{item.name}</span>
                        )}
                        {!item.active && <span className="tag-unavailable">No disponible</span>}
                      </div>
                      <p className="list-row-sub">
                        {item.active
                          ? `Precio unitario: ${formatUsd(item.unitPriceCents)}`
                          : 'Este producto ya no está disponible y no se suma al total.'}
                      </p>
                    </div>

                    <div className="qty-stepper" role="group" aria-label={`Cantidad de ${item.name}`}>
                      <button
                        type="button"
                        disabled={busy || !item.active || item.quantity <= 1}
                        onClick={() => handleUpdateQuantity(item.productId, item.quantity - 1)}
                        aria-label={`Disminuir cantidad de ${item.name}`}
                      >
                        −
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        disabled={busy || !item.active || item.quantity >= 99}
                        onClick={() => handleUpdateQuantity(item.productId, item.quantity + 1)}
                        aria-label={`Aumentar cantidad de ${item.name}`}
                      >
                        +
                      </button>
                    </div>

                    <div className="cart-subtotal">
                      {item.active ? (
                        <>
                          <div className="cart-subtotal-label">Subtotal</div>
                          <div className="text-strong">{formatUsd(item.subtotalCents)}</div>
                        </>
                      ) : (
                        <div className="cart-subtotal-label">—</div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn--danger"
                      disabled={busy}
                      onClick={() => handleRemove(item.productId)}
                      aria-label={`Quitar ${item.name} del carrito`}
                    >
                      Quitar
                    </button>
                  </div>
                );
              })}
            </section>

            <section className="sharp-box row-between">
              <div>
                <p className="muted-sm">
                  {cart!.totalItems} {cart!.totalItems === 1 ? 'unidad' : 'unidades'} · Sin
                  impuestos ni envío
                </p>
                <p className="text-total">TOTAL: {formatUsd(cart!.totalCents)}</p>
              </div>
              <button
                type="button"
                className="btn btn--primary"
                disabled={checkingOut || updatingId !== null || cart!.hasUnavailableItems}
                onClick={handleCheckout}
                title={
                  cart!.hasUnavailableItems
                    ? 'Quitá los productos no disponibles para continuar'
                    : 'Continuar al pago con Stripe'
                }
              >
                {checkingOut ? 'Redirigiendo a Stripe...' : 'Pagar con Stripe'}
              </button>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
