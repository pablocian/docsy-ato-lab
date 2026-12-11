import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.use({
  walkTokens(token) {
    if (token.type === 'link' && /^https?:\/\//i.test(token.href)) {
      token.href = `/go?to=${encodeURIComponent(token.href)}`;
    }
  },
});

export function parseMarkdown(md) {
  return marked.parse(md);
}

export function renderMarkdown(md) {
  return DOMPurify.sanitize(marked.parse(md));
}