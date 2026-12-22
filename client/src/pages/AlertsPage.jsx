import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

export default function AlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [statusFilter, setStatusFilter] = useState('active');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const query = statusFilter ? `?status=${statusFilter}&limit=50` : '?limit=50';
      const [listRes, sumRes] = await Promise.all([api.alerts.list(query), api.alerts.summary()]);
      setAlerts(listRes.alerts?.items || []);
      setSummary(sumRes);
    } catch (err) {
      setError(err.message);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Low-Stock Alerts</h1>
          <p className="muted">Automated alerts generated when inventory drops to or below minimum stock levels.</p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="filter-select">
          <option value="active">Active Alerts</option>
          <option value="resolved">Resolved Alerts</option>
          <option value="">All Alerts</option>
        </select>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {summary && (
        <div className="stats-grid">
          <div className="stat-card"><span className="stat-label">Total Alerts</span><strong className="stat-value">{summary.total}</strong></div>
          <div className="stat-card"><span className="stat-label">Active</span><strong className="stat-value">{summary.active}</strong></div>
          <div className="stat-card"><span className="stat-label">Critical Active</span><strong className="stat-value danger">{summary.criticalActive}</strong></div>
          <div className="stat-card"><span className="stat-label">Resolved</span><strong className="stat-value">{summary.resolved}</strong></div>
        </div>
      )}

      <section className="card">
        {alerts.length ? (
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Location</th>
                <th>Current Qty</th>
                <th>Min Level</th>
                <th>Severity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((al) => (
                <tr key={al._id}>
                  <td>{al.product?.name}</td>
                  <td>{al.product?.SKU}</td>
                  <td>{al.location?.name}</td>
                  <td>{al.currentQuantity}</td>
                  <td>{al.minimumStockLevel}</td>
                  <td><span className={`status-pill severity-${al.severity}`}>{al.severity}</span></td>
                  <td><span className={`status-pill status-${al.status}`}>{al.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No alerts match the selected filter.</p>
        )}
      </section>
    </div>
  );
}
