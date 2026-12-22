import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function LocationsPage() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';

  const [locations, setLocations] = useState([]);
  const [form, setForm] = useState({ name: '', address: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.locations.list('?limit=50');
      setLocations(res.locations?.items || []);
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
      await api.locations.create(form);
      setForm({ name: '', address: '' });
      setMessage('Location created.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await api.locations.remove(id);
      setMessage('Location removed.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Locations</h1>
          <p className="muted">Warehouses and distribution centers.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {isAdmin && (
        <section className="card">
          <h3>Add Location (Admin Only)</h3>
          <form onSubmit={handleCreate} className="inline-form">
            <input placeholder="Location Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
            <button type="submit" className="btn btn-primary btn-sm">Create Location</button>
          </form>
        </section>
      )}

      <section className="card">
        <table>
          <thead>
            <tr><th>Name</th><th>Address</th><th>Status</th>{isAdmin && <th>Actions</th>}</tr>
          </thead>
          <tbody>
            {locations.map((l) => (
              <tr key={l._id}>
                <td>{l.name}</td>
                <td>{l.address}</td>
                <td>{l.isActive ? 'Active' : 'Inactive'}</td>
                {isAdmin && (
                  <td>
                    <button type="button" className="btn btn-danger btn-xs" onClick={() => handleDelete(l._id)}>Delete</button>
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
