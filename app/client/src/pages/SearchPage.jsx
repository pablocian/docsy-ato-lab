import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function SearchPage() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api(`/api/search?q=${encodeURIComponent(q)}`);
      setResults(d.results);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <h1>Search</h1>
      <form className="inline-form" onSubmit={submit}>
        <input placeholder="Search documents…" value={q} onChange={(e) => setQ(e.target.value)} required />
        <button type="submit" disabled={busy}>{busy && <span className="spinner" />}Search</button>
      </form>
      {error && <div className="error">{error}</div>}
      {busy && <div className="loading"><span className="spinner" />Searching…</div>}
      {results && !busy && (
        <ul className="doc-list">
          {results.map((r) => (
            <li key={r.id}>
              <Link to={`/w/${r.workspace_id}/docs/${r.id}`}>{r.title}</Link>
              <p className="muted">{r.snippet}</p>
            </li>
          ))}
          {results.length === 0 && <li className="muted">No results.</li>}
        </ul>
      )}
    </div>
  );
}