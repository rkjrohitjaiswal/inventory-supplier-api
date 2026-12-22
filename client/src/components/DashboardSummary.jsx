import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';

export default function DashboardSummary({ title, subtitle, actions = [] }) {
  const [invSummary, setInvSummary] = useState(null);
  const [alertSummary, setAlertSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.inventory.summary(),
      api.alerts.summary(),
      api.purchaseOrders.list('?limit=5')
    ])
      .then(([inv, al, po]) => {
        if (!active) return;
        setInvSummary(inv);
        setAlertSummary(al);
        setOrders(po.purchaseOrders?.items || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="muted">{subtitle}</p>
        </div>
        <div className="actions-row">
          {actions.map((action) => (
            <Link key={action.to} to={action.to} className="btn btn-primary btn-sm">
              {action.label}
            </Link>
          ))}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Total Units in Stock</span>
          <strong className="stat-value">{invSummary ? invSummary.totalQuantity : '—'}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Tracked Products</span>
          <strong className="stat-value">{invSummary ? invSummary.totalProducts : '—'}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Active Low-Stock Alerts</span>
          <strong className="stat-value">{alertSummary ? alertSummary.active : '—'}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Critical Alerts (0 Stock)</span>
          <strong className="stat-value danger">{alertSummary ? alertSummary.criticalActive : '—'}</strong>
        </div>
      </div>

      <div className="two-col">
        <section className="card">
          <h3>Stock Summary by Location</h3>
          {invSummary?.byLocation?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Location</th>
                  <th>Products</th>
                  <th>Total Qty</th>
                </tr>
              </thead>
              <tbody>
                {invSummary.byLocation.map((loc) => (
                  <tr key={loc.locationId}>
                    <td>{loc.locationName}</td>
                    <td>{loc.totalProducts}</td>
                    <td>{loc.totalQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">No location inventory records yet.</p>
          )}
        </section>

        <section className="card">
          <h3>Recent Purchase Orders</h3>
          {orders.length ? (
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Status</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po) => (
                  <tr key={po._id}>
                    <td>{po.orderNumber}</td>
                    <td><span className={`status-pill status-${po.status}`}>{po.status}</span></td>
                    <td>${Number(po.totalAmount).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">No purchase orders found.</p>
          )}
        </section>
      </div>
    </div>
  );
}
