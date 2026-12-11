import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function WorkspacesPage() {
  const [workspaces, setWorkspaces] = useState(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function load() {
    api('/api/workspaces')
      .then((d) => setWorkspaces(d.workspaces))
      .catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function create(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/api/workspaces', { method: 'POST', body: { name } });
      setName('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!workspaces) return <div className="loading"><span className="spinner" />Loading workspaces…</div>;

  return (
    <div className="page">
      <h1>Workspaces</h1>
      {error && <div className="error">{error}</div>}
      <div className="card-grid">
        {workspaces.map((w) => (
          <Link key={w.id} to={`/w/${w.id}`} className="card">
            <div className="card-title">{w.name}</div>
            <div className="muted">Your role: {w.role}</div>
          </Link>
        ))}
      </div>
      <form className="inline-form" onSubmit={create}>
        <input placeholder="New workspace name" value={name} onChange={(e) => setName(e.target.value)} required />
        <button type="submit" disabled={busy}>{busy && <span className="spinner" />}Create workspace</button>
      </form>
    </div>
  );
}