import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function TrashPage() {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  function load() {
    api('/api/trash')
      .then((d) => setDocs(d.docs))
      .catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function restore(id) {
    setError('');
    setBusyId(id);
    try {
      await api(`/api/docs/${id}/restore`, { method: 'POST' });
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!docs) return <div className="loading"><span className="spinner" />Loading trash…</div>;

  return (
    <div className="page">
      <h1>Trash</h1>
      {error && <div className="error">{error}</div>}
      <ul className="doc-list">
        {docs.map((d) => (
          <li key={d.id}>
            {d.title} <span className="muted">deleted {d.updated_at}</span>
            <button onClick={() => restore(d.id)} disabled={busyId !== null}>
              {busyId === d.id && <span className="spinner" />}Restore
            </button>
          </li>
        ))}
        {docs.length === 0 && <li className="muted">Trash is empty.</li>}
      </ul>
    </div>
  );
}