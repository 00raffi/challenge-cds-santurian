import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatUsd, Product } from '../api';

interface ProductDetailPageProps {
  canShop: boolean;
  onCartChange: (totalItems: number) => void;
}

export function ProductDetailPage({ canShop, onCartChange }: ProductDetailPageProps) {
  const { id } = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [cartError, setCartError] = useState('');
  const [addedToCart, setAddedToCart] = useState(false);

  useEffect(() => {
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      setProduct(null);
      setError('Producto no encontrado');
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setQuantity(1);
    setCartError('');
    setAddedToCart(false);

    api
      .getProduct(productId)
      .then((res) => {
        if (!cancelled) setProduct(res.product);
      })
      .catch((err) => {
        if (!cancelled) {
          setProduct(null);
          setError(err instanceof Error ? err.message : 'No se pudo cargar el producto');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleAddToCart() {
    if (!product) return;
    setAdding(true);
    setCartError('');
    setAddedToCart(false);

    try {
      const cart = await api.addToCart(product.id, quantity);
      onCartChange(cart.totalItems);
      setAddedToCart(true);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'No se pudo agregar al carrito');
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="stack">
      <div>
        <Link to="/" className="btn btn-secondary">
          ← Volver al catálogo
        </Link>
      </div>

      {loading ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Cargando producto...
          </p>
        </div>
      ) : error || !product ? (
        <div className="card stack">
          <div className="error">{error || 'Producto no encontrado'}</div>
          <div>
            <Link to="/" className="btn">
              Ir al catálogo
            </Link>
          </div>
        </div>
      ) : (
        <article className="card product-detail">
          <div className="product-detail-media">
            <img className="product-detail-img" src={product.imageUrl} alt={product.name} />
          </div>

          <div className="product-detail-info">
            <h2 style={{ margin: 0 }}>{product.name}</h2>
            <p className="product-detail-price">{formatUsd(product.priceCents)}</p>
            <p className="product-detail-desc">{product.description}</p>

            {canShop && (
              <div className="stack" style={{ marginTop: '0.5rem' }}>
                <div className="row">
                  <div className="qty-control" aria-label="Cantidad">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={adding || quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Disminuir cantidad"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      className="qty-input"
                      value={quantity}
                      disabled={adding}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setQuantity(Number.isInteger(val) && val >= 1 ? val : 1);
                      }}
                      aria-label="Cantidad a agregar"
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={adding}
                      onClick={() => setQuantity((q) => q + 1)}
                      aria-label="Aumentar cantidad"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    disabled={adding}
                    onClick={handleAddToCart}
                  >
                    {adding ? 'Agregando...' : 'Agregar al carrito'}
                  </button>
                </div>

                {cartError && <div className="error">{cartError}</div>}

                {addedToCart && (
                  <div className="success row-between">
                    <span>Producto agregado al carrito.</span>
                    <Link to="/cart" className="btn btn-secondary btn-sm">
                      Ver carrito
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
