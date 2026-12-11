import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function SettingsPage({ user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [secondary, setSecondary] = useState('');
  const [removingId, setRemovingId] = useState(null);
  const [delPassword, setDelPassword] = useState('');
  const [primaryForm, setPrimaryForm] = useState({ email: '', password: '' });
  const [pwForm, setPwForm] = useState({ current: '', next: '' });
  const [busy, setBusy] = useState('');

  function load() {
    api('/api/account').then(setData).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function run(fn, ok, key) {
    setError('');
    setNotice('');
    setBusy(key);
    try {
      await fn();
      if (key === 'primary') setPrimaryForm({ email: '', password: '' });
      if (key === 'password') setPwForm({ current: '', next: '' });
      setNotice(ok);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  if (!data) return <div className="loading"><span className="spinner" />Loading settings…</div>;

  return (
    <div className="page narrow">
      <h1>Account settings</h1>
      {error && <div className="error">{error}</div>}
      {notice && <div className="success">{notice}</div>}

      <h2>Profile</h2>
      <p>
        {data.user.name} — <strong>{data.user.email}</strong> (primary)
      </p>

      <h2>Secondary emails</h2>
      <p className="muted">Add a second email for your account.</p>
      <ul className="doc-list">
        {data.secondaryEmails.map((e) => (
          <li key={e.id}>
            {e.email} <span className="badge">secondary</span>
            {removingId === e.id ? (
              <form
                className="inline-form"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  run(
                    async () => {
                      await api(`/api/account/emails/${e.id}`, { method: 'DELETE', body: { password: delPassword } });
                      setRemovingId(null);
                      setDelPassword('');
                    },
                    'Secondary email removed.',
                    'remove'
                  );
                }}
              >
                <input
                  type="password"
                  placeholder="Current password"
                  value={delPassword}
                  onChange={(ev) => setDelPassword(ev.target.value)}
                  required
                />
                <button type="submit" disabled={busy === 'remove'}>
                  {busy === 'remove' && <span className="spinner" />}Remove
                </button>
                <button
                  type="button"
                  className="linklike"
                  onClick={() => {
                    setRemovingId(null);
                    setDelPassword('');
                  }}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="linklike"
                onClick={() => {
                  setRemovingId(e.id);
                  setDelPassword('');
                }}
              >
                Remove
              </button>
            )}
          </li>
        ))}
        {data.secondaryEmails.length === 0 && <li className="muted">None.</li>}
      </ul>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => api('/api/account/emails', { method: 'POST', body: { email: secondary } }),
            'Secondary email added.',
            'secondary'
          );
          setSecondary('');
        }}
      >
        <input
          type="email"
          placeholder="Add secondary email"
          value={secondary}
          onChange={(e) => setSecondary(e.target.value)}
          required
        />
        <button type="submit" disabled={!!busy}>{busy === 'secondary' && <span className="spinner" />}Add</button>
      </form>

      <h2>Change primary email</h2>
      <form
        className="stacked-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => api('/api/account/email', { method: 'POST', body: primaryForm }),
            'Primary email updated.',
            'primary'
          );
        }}
      >
        <input
          type="email"
          placeholder="New primary email"
          value={primaryForm.email}
          onChange={(e) => setPrimaryForm({ ...primaryForm, email: e.target.value })}
          required
        />
        <input
          type="password"
          placeholder="Current password"
          value={primaryForm.password}
          onChange={(e) => setPrimaryForm({ ...primaryForm, password: e.target.value })}
          required
        />
        <button type="submit" disabled={!!busy}>{busy === 'primary' && <span className="spinner" />}Change primary email</button>
      </form>

      <h2>Change password</h2>
      <form
        className="stacked-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => api('/api/account/password', { method: 'POST', body: pwForm }),
            'Password updated.',
            'password'
          );
        }}
      >
        <input
          type="password"
          placeholder="Current password"
          value={pwForm.current}
          onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
          required
        />
        <input
          type="password"
          placeholder="New password"
          value={pwForm.next}
          onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
          required
        />
        <button type="submit" disabled={!!busy}>{busy === 'password' && <span className="spinner" />}Change password</button>
      </form>
    </div>
  );
}