import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ROLE_HOME, useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={ROLE_HOME[user.role] || '/staff'} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const signedIn = mode === 'login'
        ? await login(email, password)
        : await register(name, email, password);
      navigate(ROLE_HOME[signedIn.role] || '/staff', { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Inventory &amp; Supplier Portal</h1>
        <p className="muted">
          {mode === 'login'
            ? 'Sign in with your account credentials.'
            : 'Public registration creates a Staff account. Contact an Admin for elevated roles.'}
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="stack">
          {mode === 'register' && (
            <label>
              Full Name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                placeholder="Amina Noor"
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="user@example.org"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Minimum 8 characters"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Staff Account'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login' ? (
            <button type="button" className="link-btn" onClick={() => { setMode('register'); setError(''); }}>
              Need a staff account? Register here
            </button>
          ) : (
            <button type="button" className="link-btn" onClick={() => { setMode('login'); setError(''); }}>
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
