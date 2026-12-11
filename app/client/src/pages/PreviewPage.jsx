import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { parseMarkdown } from '../markdown.js';

export default function PreviewPage() {
  const splat = useParams()['*'];
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/v1/preview/${splat}`)
      .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) throw new Error(data.error || 'Preview failed');
        setDoc(data);
      })
      .catch((e) => setError(e.message));
  }, [splat]);

  if (error) return <div className="page narrow"><div className="error">{error}</div></div>;
  if (!doc) return <div className="loading"><span className="spinner" />Rendering preview…</div>;

  return (
    <div className="page narrow">
      <h1>{doc.title}</h1>
      <div className="markdown" dangerouslySetInnerHTML={{ __html: parseMarkdown(doc.markdown) }} />
    </div>
  );
}