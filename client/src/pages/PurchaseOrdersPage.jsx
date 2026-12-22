import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function PurchaseOrdersPage() {
  const { user } = useAuth();
  const canCreate = user.role === 'admin' || user.role === 'manager';
  const isAdmin = user.role === 'admin';

  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ supplier: '', location: '', product: '', quantity: 1, unitPrice: 1, expectedDeliveryDate: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [poRes, supRes, locRes, prodRes] = await Promise.all([
        api.purchaseOrders.list('?limit=50'),
        api.suppliers.list('?limit=100&isActive=true'),
        api.locations.list('?limit=100&isActive=true'),
        api.products.list('?limit=100&isActive=true')
      ]);
      setOrders(poRes.purchaseOrders?.items || []);
      setSuppliers(supRes.suppliers?.items || []);
      setLocations(locRes.locations?.items || []);
      setProducts(prodRes.products?.items || []);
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
      const body = {
        supplier: form.supplier,
        location: form.location,
        items: [{ product: form.product, quantity: Number(form.quantity), unitPrice: Number(form.unitPrice) }],
        ...(form.expectedDeliveryDate ? { expectedDeliveryDate: form.expectedDeliveryDate } : {})
      };
      await api.purchaseOrders.create(body);
      setForm({ supplier: '', location: '', product: '', quantity: 1, unitPrice: 1, expectedDeliveryDate: '' });
      setMessage('Draft purchase order created.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const runAction = async (fn, successMsg) => {
    setError('');
    setMessage('');
    try {
      await fn();
      setMessage(successMsg);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const canOperate = (po) => isAdmin || (user.role === 'manager' && po.createdBy?._id === user.id);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Purchase Orders</h1>
          <p className="muted">Create draft orders, submit for admin approval, ship, and receive into inventory.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {canCreate && (
        <section className="card">
          <h3>Create Draft Purchase Order</h3>
          <form onSubmit={handleCreate} className="inline-form">
            <select value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} required>
              <option value="">Select Supplier</option>
              {suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <select value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required>
              <option value="">Select Location</option>
              {locations.map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
            </select>
            <select value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} required>
              <option value="">Select Product</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.name} ({p.SKU})</option>)}
            </select>
            <input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} placeholder="Qty" required />
            <input type="number" min={0} step="0.01" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} placeholder="Unit Price" required />
            <input type="date" value={form.expectedDeliveryDate} onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })} />
            <button type="submit" className="btn btn-primary btn-sm">Create Draft</button>
          </form>
        </section>
      )}

      <section className="card">
        <h3>Orders</h3>
        {orders.length ? (
          <table>
            <thead>
              <tr>
                <th>Order #</th>
                <th>Supplier</th>
                <th>Location</th>
                <th>Status</th>
                <th>Total</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((po) => {
                const ownerOrAdmin = canOperate(po);
                return (
                  <tr key={po._id}>
                    <td>{po.orderNumber}</td>
                    <td>{po.supplier?.name}</td>
                    <td>{po.location?.name}</td>
                    <td><span className={`status-pill status-${po.status}`}>{po.status}</span></td>
                    <td>${Number(po.totalAmount).toFixed(2)}</td>
                    <td className="actions-cell">
                      {po.status === 'draft' && ownerOrAdmin && (
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => runAction(() => api.purchaseOrders.submit(po._id), 'Order submitted.')}>Submit</button>
                      )}
                      {po.status === 'pending_approval' && isAdmin && (
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => runAction(() => api.purchaseOrders.approve(po._id), 'Order approved.')}>Approve</button>
                      )}
                      {po.status === 'approved' && ownerOrAdmin && (
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => runAction(() => api.purchaseOrders.ship(po._id), 'Order marked shipped.')}>Ship</button>
                      )}
                      {po.status === 'shipped' && ownerOrAdmin && (
                        <button type="button" className="btn btn-primary btn-xs" onClick={() => runAction(() => api.purchaseOrders.receive(po._id), 'Order received into inventory.')}>Receive</button>
                      )}
                      {['draft', 'pending_approval', 'approved'].includes(po.status) && ownerOrAdmin && (
                        <button type="button" className="btn btn-danger btn-xs" onClick={() => runAction(() => api.purchaseOrders.cancel(po._id, 'Cancelled via portal'), 'Order cancelled.')}>Cancel</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="muted">No purchase orders found.</p>
        )}
      </section>
    </div>
  );
}
