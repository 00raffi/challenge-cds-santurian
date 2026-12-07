import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatUsd, Product } from '../api';

export function ProductDetailPage() {
  const { id } = useParams();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
          </div>
        </article>
      )}
    </div>
  );
}
