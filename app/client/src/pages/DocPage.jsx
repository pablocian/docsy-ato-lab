import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { renderMarkdown } from '../markdown.js';
import { api } from '../api.js';

export default function DocPage() {
  const { id, docId } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  const [elevated, setElevated] = useState(false);
  const [password, setPassword] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: '', content: '' });
  const [comments, setComments] = useState([]);
  const [comment, setComment] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [busy, setBusy] = useState('');

  function load() {
    api(`/api/docs/${docId}`)
      .then((d) => {
        setDoc(d.doc);
        setDraft({ title: d.doc.title, content: d.doc.content });
        setError('');
      })
      .catch((e) => setError(e.message));
    api(`/api/docs/${docId}/comments`).then((d) => setComments(d.comments)).catch(() => {});
    api('/api/auth/me').then((d) => setElevated(d.elevated)).catch(() => {});
  }
  useEffect(load, [docId]);

  async function unlock(e) {
    e.preventDefault();
    setBusy('unlock');
    try {
      await api('/api/auth/confirm-password', { method: 'POST', body: { password } });
      setPassword('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function save() {
    setBusy('save');
    try {
      await api(`/api/docs/${docId}`, { method: 'PUT', body: draft });
      setEditing(false);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function addComment(e) {
    e.preventDefault();
    setBusy('comment');
    try {
      await api(`/api/docs/${docId}/comments`, { method: 'POST', body: { body: comment } });
      setComment('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function share() {
    setBusy('share');
    try {
      const d = await api(`/api/docs/${docId}/share`, { method: 'POST' });
      setShareUrl(`${window.location.origin}/share/${d.token}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function del() {
    setBusy('delete');
    try {
      await api(`/api/docs/${docId}`, { method: 'DELETE' });
      navigate(`/w/${id}`);
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  }

  if (error && !doc) {
    return (
      <div className="page narrow">
        <div className="error">{error}</div>
        {error.includes('locked') && (
          <form className="inline-form" onSubmit={unlock}>
            <input
              type="password"
              placeholder="Confirm your password to unlock"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="submit" disabled={busy === 'unlock'}>{busy === 'unlock' && <span className="spinner" />}Unlock</button>
          </form>
        )}
        <Link to={`/w/${id}`}>Back to workspace</Link>
      </div>
    );
  }
  if (!doc) return <div className="loading"><span className="spinner" />Loading document…</div>;

  return (
    <div className="page narrow">
      <div className="doc-toolbar">
        <Link to={`/w/${id}`}>← Workspace</Link>
        <span className="spacer" />
        <Link className="button" to={`/preview/workspaces/${id}/docs/${docId}`}>
          Open preview
        </Link>
        <a className="button" href={`/api/docs/${docId}/export`}>Export</a>
        {!doc.sensitive && (
          <>
            <button onClick={() => setEditing(!editing)}>{editing ? 'Cancel edit' : 'Edit'}</button>
            <button onClick={share} disabled={!!busy}>{busy === 'share' && <span className="spinner" />}Share link</button>
            <button className="danger" onClick={del} disabled={!!busy}>{busy === 'delete' && <span className="spinner" />}Delete</button>
          </>
        )}
      </div>
      {shareUrl && (
        <div className="success">
          Share URL: <code>{shareUrl}</code>
        </div>
      )}
      {doc.sensitive && <div className="notice">🔒 Locked document.</div>}

      {editing ? (
        <div className="editor">
          <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <textarea
            rows={18}
            value={draft.content}
            onChange={(e) => setDraft({ ...draft, content: e.target.value })}
          />
          <button onClick={save} disabled={busy === 'save'}>{busy === 'save' && <span className="spinner" />}Save</button>
          <h3>Live preview</h3>
          <div
            className="markdown"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(draft.content) }}
          />
        </div>
      ) : (
        <>
          <h1>{doc.title}</h1>
          <div
            className="markdown"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(doc.content) }}
          />
        </>
      )}

      <h2>Comments</h2>
      <ul className="comments">
        {comments.map((c) => (
          <li key={c.id}>
            <strong>{c.name}</strong> <span className="muted">{c.created_at}</span>
            <p>{c.body}</p>
          </li>
        ))}
        {comments.length === 0 && <li className="muted">No comments.</li>}
      </ul>
      <form className="inline-form" onSubmit={addComment}>
        <input placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} required />
        <button type="submit" disabled={busy === 'comment'}>{busy === 'comment' && <span className="spinner" />}Post</button>
      </form>
    </div>
  );
}