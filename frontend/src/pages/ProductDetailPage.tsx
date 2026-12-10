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
        if (!cancelled) {
          setProduct(res.product);
          document.title = `${res.product.name} | TIENDA`;
        }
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
    <div className="page-container page-container--wide">
      <div className="page-header row-between">
        <Link to="/" className="btn-plain">
          ← Volver al catálogo
        </Link>
      </div>

      {loading ? (
        <div className="sharp-box">
          <p className="muted-text">Cargando producto...</p>
        </div>
      ) : error || !product ? (
        <div className="sharp-box row-between">
          <p className="muted-text">{error || 'Producto no encontrado'}</p>
          <Link to="/" className="btn btn--primary">
            Ir al catálogo
          </Link>
        </div>
      ) : (
        <article className="product-detail-box">
          <div className="product-detail-media">
            <img
              className="product-detail-img"
              src={product.imageUrl}
              alt={product.name}
              width={800}
              height={600}
              {...({ fetchpriority: 'high' } as Record<string, string>)}
            />
          </div>

          <div className="product-detail-info">
            <div className="stack-sm">
              <h1 className="detail-title">{product.name}</h1>
              <p className="product-detail-price">{formatUsd(product.priceCents)}</p>
              <p className="product-detail-desc">{product.description}</p>
            </div>

            {canShop && (
              <div className="stack-sm" style={{ paddingTop: 8 }}>
                <div className="product-detail-buy-row">
                  <div className="qty-stepper qty-stepper--lg" role="group" aria-label="Cantidad">
                    <button
                      type="button"
                      disabled={adding || quantity <= 1}
                      onClick={() => {
                        setQuantity((q) => Math.max(1, q - 1));
                        setAddedToCart(false);
                      }}
                      aria-label="Disminuir cantidad"
                    >
                      −
                    </button>
                    <span>{quantity}</span>
                    <button
                      type="button"
                      disabled={adding || quantity >= 99}
                      onClick={() => {
                        setQuantity((q) => Math.min(99, q + 1));
                        setAddedToCart(false);
                      }}
                      aria-label="Aumentar cantidad"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={adding}
                    onClick={handleAddToCart}
                  >
                    {adding ? 'Agregando...' : 'Agregar al carrito'}
                  </button>
                </div>

                {cartError && (
                  <div className="alert-red" role="alert">
                    {cartError}
                  </div>
                )}

                {addedToCart && (
                  <div className="detail-added-bar row-between" role="status">
                    <span>Producto agregado al carrito.</span>
                    <Link to="/cart" className="btn-plain">
                      Ver carrito →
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
