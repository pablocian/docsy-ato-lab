import sanitizeHtml from 'sanitize-html';

export function stripHtml(input) {
  return sanitizeHtml(String(input ?? ''), {
    allowedTags: [],
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
  });
}