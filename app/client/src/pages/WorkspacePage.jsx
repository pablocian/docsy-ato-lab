import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';

export default function WorkspacePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('member');
  const [busy, setBusy] = useState('');

  function load() {
    api(`/api/workspaces/${id}`).then(setData).catch((e) => setError(e.message));
  }
  useEffect(load, [id]);

  async function createDoc(e) {
    e.preventDefault();
    setBusy('doc');
    try {
      const d = await api(`/api/workspaces/${id}/docs`, { method: 'POST', body: { title, content: '' } });
      setTitle('');
      window.location.href = `/w/${id}/docs/${d.id}`;
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  }

  async function addMember(e) {
    e.preventDefault();
    setBusy('member');
    try {
      await api(`/api/workspaces/${id}/members`, {
        method: 'POST',
        body: { email: memberEmail, role: memberRole },
      });
      setMemberEmail('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  if (error) return <div className="page"><div className="error">{error}</div></div>;
  if (!data) return <div className="loading"><span className="spinner" />Loading workspace…</div>;

  const canManage = data.role === 'owner' || data.role === 'admin';

  return (
    <div className="page">
      <h1>{data.workspace.name}</h1>
      <h2>Documents</h2>
      <ul className="doc-list">
        {data.docs.map((d) => (
          <li key={d.id}>
            <Link to={`/w/${id}/docs/${d.id}`}>{d.title}</Link>
            {d.sensitive ? <span className="badge">🔒 locked</span> : null}
          </li>
        ))}
        {data.docs.length === 0 && <li className="muted">No documents yet.</li>}
      </ul>
      <form className="inline-form" onSubmit={createDoc}>
        <input placeholder="New document title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <button type="submit" disabled={!!busy}>{busy === 'doc' && <span className="spinner" />}Create doc</button>
      </form>

      <h2>Members</h2>
      <ul className="doc-list">
        {data.members.map((m) => (
          <li key={m.id}>
            {m.name} <span className="muted">({m.email})</span> <span className="badge">{m.role}</span>
          </li>
        ))}
      </ul>
      {canManage && (
        <form className="inline-form" onSubmit={addMember}>
          <input
            type="email"
            placeholder="Add member by email"
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            required
          />
          <select value={memberRole} onChange={(e) => setMemberRole(e.target.value)}>
            <option value="member">member</option>
            <option value="admin">admin</option>
          </select>
          <button type="submit" disabled={!!busy}>{busy === 'member' && <span className="spinner" />}Add</button>
        </form>
      )}
    </div>
  );
}