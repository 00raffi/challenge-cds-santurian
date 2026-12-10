import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatUsd, PaginatedProducts } from '../api';

const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

export function CatalogPage() {
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [data, setData] = useState<PaginatedProducts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  function goToPage(nextPage: number) {
    setPage(nextPage);
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }

  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 0;

  return (
    <div className="page-container page-container--catalog">
      <h1 className="sr-only">Catálogo de productos</h1>

      <search className="catalog-search-wrap">
        <form className="search-shell" onSubmit={handleSearchSubmit}>
          <input
            type="search"
            name="search"
            placeholder="Buscar productos..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Buscar productos por nombre"
            enterKeyHint="search"
            autoCorrect="off"
            spellCheck={false}
          />
          {(searchInput || appliedSearch) && (
            <button
              type="button"
              className="search-btn search-btn--clear"
              onClick={handleClearSearch}
              title="Limpiar búsqueda"
              aria-label="Limpiar búsqueda"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <line
                  x1="2.5"
                  y1="2.5"
                  x2="13.5"
                  y2="13.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
                <line
                  x1="13.5"
                  y1="2.5"
                  x2="2.5"
                  y2="13.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="square"
                />
              </svg>
            </button>
          )}
          <button
            type="submit"
            className="search-btn search-btn--submit"
            title="Buscar"
            aria-label="Buscar"
          >
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="2" />
              <line
                x1="12.8"
                y1="12.8"
                x2="17.5"
                y2="17.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </button>
        </form>
      </search>

      {error && (
        <div className="alert-red" role="alert" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="sharp-box">
          <p className="muted-text">Cargando productos...</p>
        </div>
      ) : error && !data ? null : items.length === 0 ? (
        <div className="sharp-box">
          <p className="muted-text">
            {appliedSearch
              ? `No se encontraron productos para "${appliedSearch}".`
              : 'Todavía no hay productos disponibles en el catálogo.'}
          </p>
        </div>
      ) : (
        <>
          <div className="product-grid">
            {items.map((product, index) => (
              <Link
                key={product.id}
                to={`/products/${product.id}`}
                className="product-card"
                title={`${product.name} — ${formatUsd(product.priceCents)}`}
              >
                <div className="product-card-media">
                  <img
                    className="product-card-img"
                    src={product.imageUrl}
                    alt={product.name}
                    width={400}
                    height={300}
                    loading={index >= 4 ? 'lazy' : undefined}
                    {...(index < 2 ? ({ fetchpriority: 'high' } as Record<string, string>) : {})}
                  />
                </div>
                <div className="product-card-footer">
                  <div className="product-card-name">{product.name}</div>
                  <div className="product-card-price">{formatUsd(product.priceCents)}</div>
                </div>
              </Link>
            ))}
          </div>

          <div className="catalog-footer-bar">
            <span className="muted-sm">
              {data!.total} {data!.total === 1 ? 'producto' : 'productos'}
            </span>

            {totalPages > 1 && (
              <nav className="catalog-pagination" aria-label="Paginación del catálogo">
                <button
                  type="button"
                  className="btn-plain"
                  disabled={page <= 1}
                  onClick={() => goToPage(Math.max(1, page - 1))}
                >
                  ← Anterior
                </button>
                <span className="muted-sm">
                  Página {page} de {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-plain"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                >
                  Siguiente →
                </button>
              </nav>
            )}

            <select
              className="sharp-select catalog-page-size"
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
          </div>
        </>
      )}
    </div>
  );
}
