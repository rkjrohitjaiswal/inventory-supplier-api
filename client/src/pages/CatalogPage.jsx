import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function CatalogPage() {
  const { user } = useAuth();
  const canWrite = user.role === 'admin' || user.role === 'manager';
  const isAdmin = user.role === 'admin';

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [prodForm, setProdForm] = useState({ name: '', SKU: '', category: '', unit: 'unit', minimumStockLevel: 10 });
  const [supForm, setSupForm] = useState({ name: '', email: '', phone: '', address: '', contactPerson: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [pRes, sRes] = await Promise.all([api.products.list('?limit=50'), api.suppliers.list('?limit=50')]);
      setProducts(pRes.products?.items || []);
      setSuppliers(sRes.suppliers?.items || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createProduct = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.products.create({ ...prodForm, minimumStockLevel: Number(prodForm.minimumStockLevel) });
      setProdForm({ name: '', SKU: '', category: '', unit: 'unit', minimumStockLevel: 10 });
      setMessage('Product created.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const createSupplier = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.suppliers.create(supForm);
      setSupForm({ name: '', email: '', phone: '', address: '', contactPerson: '' });
      setMessage('Supplier created.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const deactivateProduct = async (id) => {
    setError('');
    try {
      await api.products.deactivate(id);
      setMessage('Product deactivated.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteSupplier = async (id) => {
    setError('');
    try {
      await api.suppliers.remove(id);
      setMessage('Supplier removed.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Products &amp; Suppliers</h1>
          <p className="muted">Catalog items and approved supply partners.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <section className="card">
        <h3>Products</h3>
        {canWrite && (
          <form onSubmit={createProduct} className="inline-form">
            <input placeholder="Product Name" value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} required />
            <input placeholder="SKU" value={prodForm.SKU} onChange={(e) => setProdForm({ ...prodForm, SKU: e.target.value })} required />
            <input placeholder="Category" value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} required />
            <input placeholder="Unit (e.g. kg)" value={prodForm.unit} onChange={(e) => setProdForm({ ...prodForm, unit: e.target.value })} required />
            <input type="number" min={0} placeholder="Min Stock" value={prodForm.minimumStockLevel} onChange={(e) => setProdForm({ ...prodForm, minimumStockLevel: e.target.value })} required />
            <button type="submit" className="btn btn-primary btn-sm">Add Product</button>
          </form>
        )}
        <table>
          <thead>
            <tr><th>Name</th><th>SKU</th><th>Category</th><th>Unit</th><th>Min Stock</th><th>Status</th>{isAdmin && <th>Actions</th>}</tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p._id}>
                <td>{p.name}</td>
                <td>{p.SKU}</td>
                <td>{p.category}</td>
                <td>{p.unit}</td>
                <td>{p.minimumStockLevel}</td>
                <td>{p.isActive ? 'Active' : 'Inactive'}</td>
                {isAdmin && (
                  <td>
                    {p.isActive && (
                      <button type="button" className="btn btn-danger btn-xs" onClick={() => deactivateProduct(p._id)}>Deactivate</button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h3>Suppliers</h3>
        {canWrite && (
          <form onSubmit={createSupplier} className="inline-form">
            <input placeholder="Supplier Name" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} required />
            <input type="email" placeholder="Email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} required />
            <input placeholder="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} required />
            <input placeholder="Address" value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} required />
            <button type="submit" className="btn btn-primary btn-sm">Add Supplier</button>
          </form>
        )}
        <table>
          <thead>
            <tr><th>Name</th><th>Email</th><th>Phone</th><th>Address</th>{isAdmin && <th>Actions</th>}</tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s._id}>
                <td>{s.name}</td>
                <td>{s.email}</td>
                <td>{s.phone}</td>
                <td>{s.address}</td>
                {isAdmin && (
                  <td>
                    <button type="button" className="btn btn-danger btn-xs" onClick={() => deleteSupplier(s._id)}>Delete</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
