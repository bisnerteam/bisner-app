/**
 * BISNER — Servidor local de desarrollo (sin dependencias externas).
 * Sirve la app en http://localhost:3000 y expone /api/ai.
 *
 * Uso:  npm start   (o: node server.js)
 * IA real en local:
 *   - Pega tu API key de Groq en Ajustes dentro de la app, o
 *   - exporta GROQ_API_KEY antes de arrancar.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleAIRequest, handleModelsRequest } = require('./api/_lib/ai-core');
const { handleBonuRequest } = require('./api/_lib/bonu-core');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const ZAI_ENABLED = true; // en el sandbox de desarrollo la IA funciona sin key

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res) {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(ROOT, path.normalize(urlPath).replace(/^(\.\.[\/\\])+/, ''));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); res.end('Prohibido'); return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA fallback: devolver index.html para rutas desconocidas (no assets)
      if (!path.extname(urlPath)) {
        const idx = path.join(ROOT, 'index.html');
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        fs.createReadStream(idx).pipe(res);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 No encontrado');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/api/ai' || urlPath.startsWith('/api/ai/')) {
    return handleAIRequest(req, res, { zaiEnabled: ZAI_ENABLED });
  }
  if (urlPath === '/api/models' || urlPath.startsWith('/api/models/')) {
    return handleModelsRequest(req, res);
  }
  if (urlPath === '/api/bonu' || urlPath.startsWith('/api/bonu/')) {
    return handleBonuRequest(req, res);
  }
  return serveStatic(req, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('BISNER corriendo en http://localhost:' + PORT);
  console.log('IA real: ' + (process.env.GROQ_API_KEY ? 'GROQ_API_KEY detectada' : (ZAI_ENABLED ? 'z-ai sdk de desarrollo' : 'sin configurar')));
});
