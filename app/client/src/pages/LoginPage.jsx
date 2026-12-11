import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export default function LoginPage({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingVerify, setPendingVerify] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [busy, setBusy] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy('submit');
    try {
      if (mode === 'register') {
        await api('/api/auth/register', { method: 'POST', body: form });
        setPendingVerify(true);
      } else {
        const d = await api('/api/auth/login', { method: 'POST', body: form });
        onLogin(d.user);
      }
    } catch (err) {
      if (err.message === 'Email not verified') {
        setNeedsVerification(true);
        setError('Your email is not verified yet. Check your inbox for the verification link.');
      } else {
        setError(err.message);
      }
    } finally {
      setBusy('');
    }
  }

  async function resend() {
    setError('');
    setNotice('');
    setBusy('resend');
    try {
      const d = await api('/api/auth/resend-verification', { method: 'POST', body: { email: form.email } });
      setNotice(d.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  if (pendingVerify) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand big">📄 Docsy</div>
          <h2>Check your inbox</h2>
          <p className="muted">
            We sent a verification link to <strong>{form.email}</strong>.
          </p>
          {notice && <div className="success">{notice}</div>}
          {error && <div className="error">{error}</div>}
          <button onClick={resend} disabled={!!busy}>
            {busy === 'resend' && <span className="spinner" />}Resend verification email
          </button>
          <div className="auth-links">
            <button
              className="linklike"
              onClick={() => {
                setPendingVerify(false);
                setMode('login');
              }}
            >
              Back to login
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand big">📄 Docsy</div>
        <p className="muted">Your team's knowledge, in one place.</p>
        <h2>{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
        <form onSubmit={submit}>
          {mode === 'register' && (
            <input placeholder="Full name" value={form.name} onChange={set('name')} required />
          )}
          <input type="email" placeholder="Email" value={form.email} onChange={set('email')} required />
          <input
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={set('password')}
            required
          />
          {error && <div className="error">{error}</div>}
          {notice && <div className="success">{notice}</div>}
          <button type="submit" disabled={!!busy}>
            {busy === 'submit' && <span className="spinner" />}
            {mode === 'login' ? 'Log in' : 'Register'}
          </button>
        </form>
        {needsVerification && (
          <button className="linklike" onClick={resend} disabled={!!busy}>
            {busy === 'resend' && <span className="spinner" />}Resend verification email
          </button>
        )}
        <div className="auth-links">
          <button className="linklike" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Need an account? Register' : 'Have an account? Log in'}
          </button>
          <Link to="/forgot">Forgot password?</Link>
        </div>
      </div>
    </div>
  );
}