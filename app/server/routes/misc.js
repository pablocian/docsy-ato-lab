import express from 'express';

export const miscRouter = express.Router();

miscRouter.get('/go', (req, res) => {
  const to = String(req.query.to || '');
  if (!/^https?:\/\//i.test(to)) return res.status(400).send('Invalid target');
  res.redirect(302, to);
});

miscRouter.get('/embed', (req, res) => {
  const referer = req.get('referer') || '';
  const origin = `${req.protocol}://${req.get('host')}`;
  if (!referer.startsWith(origin + '/')) {
    return res.status(403).send('This endpoint can only be embedded by the application.');
  }
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Docsy embed</title></head>
<body>
<script>
(function () {
  var framed = window.parent !== window;
  var ref = document.referrer || '';
  if (!framed || ref.indexOf(location.origin + '/') !== 0) {
    document.body.textContent = 'This endpoint can only be embedded by the application.';
    return;
  }
  var html = new URLSearchParams(location.search).get('html') || '';
  document.write(html);
})();
</script>
</body>
</html>`);
});