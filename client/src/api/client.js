const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

const getToken = () => localStorage.getItem('token');

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload.data;
}

export const api = {
  auth: {
    login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
    me: () => request('/auth/me')
  },
  products: {
    list: (params = '') => request(`/products${params}`),
    create: (body) => request('/products', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deactivate: (id) => request(`/products/${id}`, { method: 'DELETE' })
  },
  suppliers: {
    list: (params = '') => request(`/suppliers${params}`),
    create: (body) => request('/suppliers', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/suppliers/${id}`, { method: 'DELETE' })
  },
  locations: {
    list: (params = '') => request(`/locations${params}`),
    create: (body) => request('/locations', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/locations/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/locations/${id}`, { method: 'DELETE' })
  },
  inventory: {
    list: (params = '') => request(`/inventory${params}`),
    summary: () => request('/inventory/summary'),
    lowStock: (params = '') => request(`/inventory/low-stock${params}`),
    create: (body) => request('/inventory', { method: 'POST', body: JSON.stringify(body) }),
    updateQuantity: (id, body) => request(`/inventory/${id}/quantity`, { method: 'PATCH', body: JSON.stringify(body) })
  },
  purchaseOrders: {
    list: (params = '') => request(`/purchase-orders${params}`),
    create: (body) => request('/purchase-orders', { method: 'POST', body: JSON.stringify(body) }),
    submit: (id) => request(`/purchase-orders/${id}/submit`, { method: 'PATCH' }),
    approve: (id) => request(`/purchase-orders/${id}/approve`, { method: 'PATCH' }),
    ship: (id) => request(`/purchase-orders/${id}/ship`, { method: 'PATCH' }),
    receive: (id) => request(`/purchase-orders/${id}/receive`, { method: 'PATCH' }),
    cancel: (id, reason) => request(`/purchase-orders/${id}/cancel`, { method: 'PATCH', body: JSON.stringify({ reason }) })
  },
  alerts: {
    list: (params = '') => request(`/alerts${params}`),
    summary: () => request('/alerts/summary')
  },
  users: {
    list: (params = '') => request(`/users${params}`),
    create: (body) => request('/users', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  }
};
