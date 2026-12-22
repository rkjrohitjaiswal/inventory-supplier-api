import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function InventoryPage() {
  const { user } = useAuth();
  const canEdit = user.role === 'admin' || user.role === 'manager';

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [form, setForm] = useState({ product: '', location: '', quantity: 0 });
  const [deltaById, setDeltaById] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [invRes, sumRes, prodRes, locRes] = await Promise.all([
        api.inventory.list('?limit=50'),
        api.inventory.summary(),
        api.products.list('?limit=100&isActive=true'),
        api.locations.list('?limit=100&isActive=true')
      ]);
      setItems(invRes.inventory?.items || []);
      setSummary(sumRes);
      setProducts(prodRes.products?.items || []);
      setLocations(locRes.locations?.items || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.inventory.create({ ...form, quantity: Number(form.quantity) });
      setForm({ product: '', location: '', quantity: 0 });
      setMessage('Inventory record created.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAdjust = async (id, operation) => {
    setError('');
    setMessage('');
    const qty = Number(deltaById[id] || 1);
    try {
      await api.inventory.updateQuantity(id, { operation, quantity: qty });
      setMessage(`Stock ${operation === 'add' ? 'added' : 'removed'} successfully.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Inventory Overview</h1>
          <p className="muted">Track stock levels across locations and perform atomic quantity updates.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {summary && (
        <div className="stats-grid">
          <div className="stat-card"><span className="stat-label">Total Quantity</span><strong className="stat-value">{summary.totalQuantity}</strong></div>
          <div className="stat-card"><span className="stat-label">Total Records</span><strong className="stat-value">{summary.totalRecords}</strong></div>
          <div className="stat-card"><span className="stat-label">Products</span><strong className="stat-value">{summary.totalProducts}</strong></div>
          <div className="stat-card"><span className="stat-label">Low-Stock Items</span><strong className="stat-value danger">{summary.lowStockProductCount}</strong></div>
        </div>
      )}

      {canEdit && (
        <section className="card">
          <h3>Create Inventory Record</h3>
          <form onSubmit={handleCreate} className="inline-form">
            <select value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} required>
              <option value="">Select Product</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.SKU})</option>)}
            </select>
            <select value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required>
              <option value="">Select Location</option>
              {locations.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
            </select>
            <input
              type="number"
              min={0}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              placeholder="Initial Qty"
              required
            />
            <button type="submit" className="btn btn-primary btn-sm">Add Record</button>
          </form>
        </section>
      )}

      <section className="card">
        <h3>Stock Records</h3>
        {items.length ? (
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Location</th>
                <th>Quantity</th>
                <th>Min Level</th>
                {canEdit && <th>Adjust Stock</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row._id}>
                  <td>{row.product?.name}</td>
                  <td>{row.product?.SKU}</td>
                  <td>{row.location?.name}</td>
                  <td><strong>{row.quantity}</strong> {row.product?.unit}</td>
                  <td>{row.product?.minimumStockLevel}</td>
                  {canEdit && (
                    <td className="actions-cell">
                      <input
                        type="number"
                        min={1}
                        className="qty-input"
                        value={deltaById[row._id] ?? 1}
                        onChange={(e) => setDeltaById({ ...deltaById, [row._id]: e.target.value })}
                      />
                      <button type="button" className="btn btn-primary btn-xs" onClick={() => handleAdjust(row._id, 'add')}>+ Add</button>
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => handleAdjust(row._id, 'remove')}>- Remove</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No inventory records available.</p>
        )}
      </section>
    </div>
  );
}
