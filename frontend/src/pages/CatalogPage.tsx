import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatUsd, PaginatedProducts } from '../api';

const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

interface CatalogPageProps {
  canShop: boolean;
  onCartChange: (totalItems: number) => void;
}

export function CatalogPage({ canShop, onCartChange }: CatalogPageProps) {
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [data, setData] = useState<PaginatedProducts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addingId, setAddingId] = useState<number | null>(null);
  const [addedId, setAddedId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .listProducts({ search: appliedSearch, page, pageSize })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [appliedSearch, page, pageSize]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  }

  function handleClearSearch() {
    setSearchInput('');
    setAppliedSearch('');
    setPage(1);
  }

  async function handleAddToCart(productId: number) {
    setAddingId(productId);
    setError('');

    try {
      const cart = await api.addToCart(productId, 1);
      onCartChange(cart.totalItems);
      setAddedId(productId);
      setTimeout(() => {
        setAddedId((current) => (current === productId ? null : current));
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo agregar al carrito');
    } finally {
      setAddingId(null);
    }
  }

  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 0;

  return (
    <div className="stack">
      <section className="card">
        <div className="row-between" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0 }}>Catálogo de Productos</h2>
          <div className="row">
            {data && (
              <span className="muted">
                {data.total} {data.total === 1 ? 'producto' : 'productos'}
              </span>
            )}
            <label className="row" style={{ fontSize: '0.9rem' }}>
              <span className="muted">Mostrar</span>
              <select
                className="select"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Productos por página"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} por página
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <form className="search-bar" onSubmit={handleSearchSubmit}>
          <input
            type="search"
            placeholder="Buscar productos por nombre..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Buscar productos por nombre"
          />
          <button type="submit" className="btn">
            Buscar
          </button>
          {(appliedSearch || searchInput) && (
            <button type="button" className="btn btn-secondary" onClick={handleClearSearch}>
              Limpiar
            </button>
          )}
        </form>
      </section>

      {error && <div className="error">{error}</div>}

      {loading ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Cargando productos...
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            {appliedSearch
              ? `No se encontraron productos para "${appliedSearch}".`
              : 'Todavía no hay productos disponibles en el catálogo.'}
          </p>
        </div>
      ) : (
        <>
          <div className="product-grid">
            {items.map((product) => (
              <article key={product.id} className="product-card">
                <Link to={`/products/${product.id}`} className="product-card-media">
                  <img className="product-card-img" src={product.imageUrl} alt={product.name} />
                </Link>

                <div className="product-card-body">
                  <Link to={`/products/${product.id}`} className="product-card-title">
                    {product.name}
                  </Link>
                  <p className="product-card-desc muted">{product.description}</p>
                  <div className="product-card-footer">
                    <strong>{formatUsd(product.priceCents)}</strong>
                    <div className="row">
                      <Link to={`/products/${product.id}`} className="btn btn-secondary btn-sm">
                        Ver detalle
                      </Link>
                      {canShop && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={addingId === product.id}
                          onClick={() => handleAddToCart(product.id)}
                        >
                          {addingId === product.id
                            ? 'Agregando...'
                            : addedId === product.id
                              ? 'Agregado ✓'
                              : 'Agregar'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <nav className="pagination" aria-label="Paginación del catálogo">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </button>
              <span className="muted">
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Siguiente
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
