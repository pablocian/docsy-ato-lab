import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';

export default function VerifyPage() {
  const [params] = useSearchParams();
  const [state, setState] = useState('working');

  useEffect(() => {
    api('/api/auth/verify', { method: 'POST', body: { token: params.get('token') } })
      .then(() => setState('ok'))
      .catch(() => setState('bad'));
  }, []);

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>Email verification</h2>
        {state === 'working' && <p><span className="spinner" />Verifying…</p>}
        {state === 'ok' && (
          <div className="success">
            Email verified — your account is active. <Link to="/login">Log in</Link>
          </div>
        )}
        {state === 'bad' && (
          <div className="error">
            Invalid or expired verification link. <Link to="/login">Request a new one</Link>
          </div>
        )}
      </div>
    </div>
  );
}