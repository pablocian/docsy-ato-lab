import React, { useEffect, useState } from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';

export default function Layout({ user, onLogout }) {
  const [workspaces, setWorkspaces] = useState([]);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api('/api/workspaces').then((d) => setWorkspaces(d.workspaces)).catch(() => {});
  }, []);

  async function logout() {
    setLoggingOut(true);
    await api('/api/auth/logout', { method: 'POST' });
    onLogout();
    navigate('/login');
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">📄 Docsy</div>
        <nav>
          <Link to="/search">🔍 Search</Link>
          <Link to="/trash">🗑 Trash</Link>
          <Link to="/settings">⚙ Settings</Link>
        </nav>
        <div className="sidebar-section">Workspaces</div>
        <nav>
          {workspaces.map((w) => (
            <Link key={w.id} to={`/w/${w.id}`}>
              {w.name}
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-chip">
            {user.name}
            {user.is_admin ? <span className="badge">admin</span> : null}
          </div>
          <button className="linklike" onClick={logout} disabled={loggingOut}>
            {loggingOut && <span className="spinner" />}Log out
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}