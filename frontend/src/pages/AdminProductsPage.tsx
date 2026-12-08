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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const normalizedSearch = normalizeSearch(search);
  const filteredProducts = normalizedSearch
    ? products.filter((product) => normalizeSearch(product.name).includes(normalizedSearch))
    : products;

  return (
    <div className="stack">
      <section className="card">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>
            {editingId === null ? 'Nuevo producto' : `Editando producto #${editingId}`}
          </h2>
          {editingId !== null && (
            <button type="button" className="btn btn-secondary" onClick={resetForm}>
              Cancelar edición
            </button>
          )}
        </div>

        <form className="form" style={{ marginTop: '1rem' }} onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="prod-name">Nombre</label>
            <input
              id="prod-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={120}
            />
          </div>

          <div className="field">
            <label htmlFor="prod-desc">Descripción</label>
            <textarea
              id="prod-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              maxLength={1000}
            />
          </div>

          <div className="field">
            <label htmlFor="prod-price">Precio (USD)</label>
            <input
              id="prod-price"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="15.00"
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="prod-image">
              Imagen (JPG, PNG o WebP, máx. 5 MB){editingId !== null && ' — opcional al editar'}
            </label>
            <input
              ref={fileInputRef}
              id="prod-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
              required={editingId === null}
            />
          </div>

          {error && <div className="error">{error}</div>}

          <div>
            <button type="submit" className="btn" disabled={submitting}>
              {submitting
                ? 'Guardando...'
                : editingId === null
                  ? 'Crear producto'
                  : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="row-between" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0 }}>
            Todos los productos (
            {normalizedSearch ? `${filteredProducts.length} de ${products.length}` : products.length}
            )
          </h2>
        </div>

        {!loading && products.length > 0 && (
          <div className="search-bar" style={{ marginBottom: '1rem' }}>
            <input
              type="search"
              placeholder="Filtrar productos por nombre..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Filtrar productos por nombre"
            />
            {search && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSearch('')}
              >
                Limpiar
              </button>
            )}
          </div>
        )}

        {loading ? (
          <p className="muted">Cargando productos...</p>
        ) : products.length === 0 ? (
          <p className="muted">Todavía no hay productos cargados.</p>
        ) : filteredProducts.length === 0 ? (
          <p className="muted">No se encontraron productos para &ldquo;{search.trim()}&rdquo;.</p>
        ) : (
          <div className="stack">
            {filteredProducts.map((product) => (
              <article key={product.id} className="product-row">
                <img className="thumb" src={product.imageUrl} alt={product.name} />
                <div className="product-row-info">
                  <div className="row">
                    <strong>{product.name}</strong>
                    <span
                      className={
                        product.active ? 'badge badge-active' : 'badge badge-archived'
                      }
                    >
                      {product.active ? 'ACTIVO' : 'ARCHIVADO'}
                    </span>
                  </div>
                  <p className="muted" style={{ margin: '0.25rem 0' }}>
                    {product.description}
                  </p>
                  <strong>{formatUsd(product.priceCents)}</strong>
                </div>

                <div className="row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => startEdit(product)}
                  >
                    Editar
                  </button>
                  {product.active ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleArchive(product)}
                    >
                      Archivar
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-success"
                      onClick={() => handlePublish(product)}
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
