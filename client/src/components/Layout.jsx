import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ROLE_HOME, useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { label: 'Dashboard', path: (role) => ROLE_HOME[role], roles: ['admin', 'manager', 'staff'] },
  { label: 'Inventory', path: () => '/inventory', roles: ['admin', 'manager', 'staff'] },
  { label: 'Products & Suppliers', path: () => '/catalog', roles: ['admin', 'manager', 'staff'] },
  { label: 'Locations', path: () => '/locations', roles: ['admin', 'manager', 'staff'] },
  { label: 'Purchase Orders', path: () => '/purchase-orders', roles: ['admin', 'manager', 'staff'] },
  { label: 'Low-Stock Alerts', path: () => '/alerts', roles: ['admin', 'manager', 'staff'] },
  { label: 'User Management', path: () => '/users', roles: ['admin'] }
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const visibleLinks = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <h2>Inventory API</h2>
          <span className={`role-badge role-${user.role}`}>{user.role.toUpperCase()}</span>
        </div>
        <nav className="sidebar-nav">
          {visibleLinks.map((item) => (
            <NavLink
              key={item.label}
              to={item.path(user.role)}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-meta">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </aside>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
