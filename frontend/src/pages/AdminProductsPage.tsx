import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, formatUsd, Product } from '../api';

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Si `editingId` es null estamos creando; si tiene un número estamos editando ese producto
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceUsd, setPriceUsd] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadProducts() {
    try {
      const res = await api.adminListProducts();
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los productos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  function resetForm() {
    setEditingId(null);
    setName('');
    setDescription('');
    setPriceUsd('');
    setImageFile(null);
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function startEdit(product: Product) {
    setEditingId(product.id);
    setName(product.name);
    setDescription(product.description);
    setPriceUsd((product.priceCents / 100).toFixed(2));
    setImageFile(null);
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const parsedUsd = Number(priceUsd);
    const priceCents = Math.round(parsedUsd * 100);
    if (!Number.isFinite(parsedUsd) || priceCents <= 0) {
      setError('Ingresá un precio válido mayor a 0');
      return;
    }

    if (editingId === null && !imageFile) {
      setError('La imagen del producto es obligatoria');
      return;
    }

    const formData = new FormData();
    formData.append('name', name);
    formData.append('description', description);
    formData.append('priceCents', String(priceCents));
    if (imageFile) {
      formData.append('image', imageFile);
    }

    setSubmitting(true);
    try {
      if (editingId === null) {
        await api.adminCreateProduct(formData);
      } else {
        await api.adminUpdateProduct(editingId, formData);
      }
      resetForm();
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando el producto');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive(product: Product) {
    setError('');
    try {
      await api.adminArchiveProduct(product.id);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo archivar el producto');
    }
  }

  async function handlePublish(product: Product) {
    setError('');
    try {
      const formData = new FormData();
      formData.append('name', product.name);
      formData.append('description', product.description);
      formData.append('priceCents', String(product.priceCents));
      formData.append('active', 'true');
      await api.adminUpdateProduct(product.id, formData);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo publicar el producto');
    }
  }

  const isEditing = editingId !== null;
  const normalizedSearch = normalizeSearch(search);
  const filteredProducts = normalizedSearch
    ? products.filter((product) => normalizeSearch(product.name).includes(normalizedSearch))
    : products;

  return (
    <div className="page-container page-container--wide">
      <div className="page-header row-between">
        <h1 id="admin-product-form-heading" className="page-heading">
          {isEditing ? `EDITANDO PRODUCTO #${editingId}` : 'NUEVO PRODUCTO'}
        </h1>
        {isEditing && (
          <button type="button" className="btn-plain" onClick={resetForm}>
            Cancelar edición
          </button>
        )}
      </div>

      <section className="sharp-box sharp-box--form" style={{ marginBottom: 28 }}>
        <form onSubmit={handleSubmit} aria-labelledby="admin-product-form-heading">
          <div className="admin-form-grid">
            <div className="admin-form-col">
              <div>
                <label className="sharp-field-label" htmlFor="prod-name">
                  Nombre
                </label>
                <input
                  id="prod-name"
                  name="name"
                  type="text"
                  className="sharp-input"
                  placeholder="Ej. Auriculares Sony MDR-80"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={120}
                />
              </div>

              <div className="admin-field-grow">
                <label className="sharp-field-label" htmlFor="prod-desc">
                  Descripción
                </label>
                <textarea
                  id="prod-desc"
                  name="description"
                  rows={4}
                  className="sharp-textarea"
                  placeholder="Descripción del producto..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  maxLength={1000}
                />
              </div>
            </div>

            <div className="admin-form-col-right">
              <div className="admin-form-col">
                <div>
                  <label className="sharp-field-label" htmlFor="prod-price">
                    Precio (USD)
                  </label>
                  <input
                    id="prod-price"
                    name="priceUsd"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    className="sharp-input"
                    placeholder="30.00"
                    value={priceUsd}
                    onChange={(e) => setPriceUsd(e.target.value)}
                    required
                  />
                </div>

                <div className="file-field">
                  <label className="sharp-field-label" htmlFor="prod-image">
                    Imagen{isEditing ? ' (opcional)' : ''}
                  </label>
                  <div className="sharp-file-box">
                    <span className="sharp-file-name">
                      {imageFile ? imageFile.name : 'Seleccionar JPG, PNG o WebP...'}
                    </span>
                    <span className="sharp-file-action" aria-hidden="true">
                      Elegir
                    </span>
                    <input
                      ref={fileInputRef}
                      id="prod-image"
                      name="image"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sharp-file-input"
                      onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn--primary"
                disabled={submitting}
              >
                {submitting
                  ? 'Guardando...'
                  : isEditing
                    ? 'Guardar cambios'
                    : 'Crear producto'}
              </button>
            </div>
          </div>

          {error && (
            <div className="alert-red" role="alert" style={{ marginTop: 18 }}>
              {error}
            </div>
          )}
        </form>
      </section>

      <div className="page-header row-between">
        <h2 className="page-heading">
          TODOS LOS PRODUCTOS (
          {normalizedSearch ? `${filteredProducts.length} DE ${products.length}` : products.length})
        </h2>
      </div>

      <section className="sharp-box stack-md">
        {!loading && products.length > 0 && (
          <search>
            <form
              className="search-shell search-shell--full"
              onSubmit={(e) => e.preventDefault()}
            >
              <input
                type="search"
                name="adminSearch"
                placeholder="Filtrar productos..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Filtrar productos por nombre"
                enterKeyHint="search"
                autoCorrect="off"
                spellCheck={false}
              />
              {search && (
                <button
                  type="button"
                  className="search-btn search-btn--clear"
                  onClick={() => setSearch('')}
                  title="Limpiar filtro"
                  aria-label="Limpiar filtro"
                >
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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
                title="Filtrar"
                aria-label="Filtrar"
              >
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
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
        )}

        {loading ? (
          <p className="muted-text">Cargando productos...</p>
        ) : products.length === 0 ? (
          <p className="muted-text">Todavía no hay productos cargados.</p>
        ) : filteredProducts.length === 0 ? (
          <p className="muted-text">No se encontraron productos para &ldquo;{search.trim()}&rdquo;.</p>
        ) : (
          <div>
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                className={`list-row${product.active ? '' : ' unavailable'}`}
              >
                <img
                  className="thumb thumb--sm"
                  src={product.imageUrl}
                  alt={product.name}
                  width={72}
                  height={72}
                  loading="lazy"
                />

                <div className="list-row-info">
                  <div className="text-strong">{product.name}</div>
                  <p className="admin-row-desc">{product.description}</p>
                  <strong className="admin-row-price">{formatUsd(product.priceCents)}</strong>
                </div>

                <div className="row-actions admin-row-actions">
                  <button
                    type="button"
                    className="btn-plain"
                    onClick={() => startEdit(product)}
                    aria-label={`Editar ${product.name}`}
                  >
                    Editar
                  </button>
                  {product.active ? (
                    <button
                      type="button"
                      className="btn btn--danger"
                      onClick={() => handleArchive(product)}
                      aria-label={`Archivar ${product.name}`}
                    >
                      Archivar
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--publish"
                      onClick={() => handlePublish(product)}
                      aria-label={`Publicar ${product.name}`}
                    >
                      Publicar
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
