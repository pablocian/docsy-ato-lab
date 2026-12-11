import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { renderMarkdown } from '../markdown.js';
import { api } from '../api.js';

export default function ShareViewPage() {
  const { token } = useParams();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/api/share/${token}`).then(setDoc).catch((e) => setError(e.message));
  }, [token]);

  if (error) return <div className="page"><div className="error">{error}</div></div>;
  if (!doc) return <div className="loading"><span className="spinner" />Loading shared doc…</div>;

  return (
    <div className="page narrow">
      <div className="muted">Shared via link · read-only</div>
      <h1>{doc.title}</h1>
      <div
        className="markdown"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(doc.markdown) }}
      />
    </div>
  );
}