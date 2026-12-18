/**
 * BISNER ↔ bonü.com — Conector real del catálogo.
 *
 * Lee los productos PUBLICADOS de bonü.com (proyecto Firestore 'bonumktp',
 * colección 'productos') vía la API REST de Firestore — exactamente los
 * mismos datos que lee la tienda pública de bonü.com. Solo lectura.
 *
 * Respeta la cuota del dueño: pageSize razonable, sin lecturas repetidas
 * (el frontend cachea 4h en localStorage, igual que la propia tienda BONU).
 */
const BONU_PROJECT = 'bonumktp';
const BONU_KEY = process.env.BONU_FIREBASE_KEY || 'AIzaSyDtD_yOJgAJ5LvsIU-0zB5gEBiVJWsq7bE';
const BASE = 'https://firestore.googleapis.com/v1/projects/' + BONU_PROJECT + '/databases/(default)/documents';
const COLLECTION = 'productos';

function setStatus(res, status) {
  if (typeof res.status === 'function') res.status(status);
  else res.statusCode = status;
}
function jsonRes(res, status, obj) {
  setStatus(res, status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(obj));
}

function flatten(v) {
  if (v === null || v === undefined) return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.timestampValue !== undefined) return v.timestampValue;
  if (v.nullValue !== undefined) return null;
  if (v.arrayValue) return (v.arrayValue.values || []).map(flatten).filter(function (x) { return x !== null && x !== ''; });
  if (v.mapValue) {
    var out = {};
    var f = (v.mapValue.fields || {});
    Object.keys(f).forEach(function (k) { out[k] = flatten(f[k]); });
    return out;
  }
  return null;
}

function mapDoc(doc) {
  var f = (doc.fields || {});
  function g(k) { return flatten(f[k]); }
  var p = {
    id: String(doc.name || '').split('/').pop(),
    nombre: g('nombre') || '',
    descripcion: g('descripcion') || '',
    precioFinal: typeof g('precioFinal') === 'number' ? g('precioFinal') : parseFloat(g('precioFinal')) || 0,
    precioOriginal: typeof g('precioOriginal') === 'number' ? g('precioOriginal') : parseFloat(g('precioOriginal')) || 0,
    descuento: g('descuento') || '',
    categoria: g('categoria') || 'General',
    imagenes: Array.isArray(g('imagenes')) ? g('imagenes').filter(function (u) { return typeof u === 'string' && /^https?:/.test(u); }) : [],
    stock: g('stock') || '',
    sku: g('sku') || '',
    regalo: g('regalo') === true,
    envioGratis: g('envioGratis') === true,
    pctBonuGift: g('pctBonuGift') || '',
    cashbackPromo: g('cashbackPromo') || '',
    rating: g('rating') || '',
    proveedor: g('proveedor') || 'Bonü',
    tipo: g('tipo') || '',
    pendienteAprobacion: g('pendienteAprobacion') === true,
    fechaAgregado: g('fechaAgregado') || '',
  };
  return p;
}

async function fetchBonuProducts(max) {
  max = Math.max(1, Math.min(1000, max || 250));
  var docs = [], pageToken = null, guard = 0;
  do {
    var url = BASE + '/' + COLLECTION + '?key=' + encodeURIComponent(BONU_KEY) +
      '&pageSize=150&orderBy=fechaAgregado%20desc' +
      (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    var r = await fetch(url);
    if (!r.ok) {
      var t = '';
      try { t = await r.text(); } catch (e) {}
      var err;
      if (r.status === 429 || /RESOURCE_EXHAUSTED|Quota/i.test(t)) {
        err = new Error('La cuota diaria de Firebase de bonü.com se agotó por ahora (error 429). Espera unas horas o usa el catálogo que ya tienes guardado en la app.');
      } else {
        err = new Error('Firestore HTTP ' + r.status + (t ? ' — ' + t.slice(0, 160) : ''));
      }
      err.status = 502;
      throw err;
    }
    var j = await r.json();
    docs = docs.concat(j.documents || []);
    pageToken = j.nextPageToken || null;
    guard++;
  } while (pageToken && docs.length < max && guard < 8);

  var products = docs.map(mapDoc)
    .filter(function (p) { return p.nombre && !p.pendienteAprobacion; })
    .map(function (p) { delete p.pendienteAprobacion; return p; });
  return products.slice(0, max);
}

async function handleBonuRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.end(); return;
  }
  var q = {};
  try {
    var qs = (req.url || '').split('?')[1] || '';
    qs.split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
  } catch (e) {}
  var max = parseInt(q.max, 10) || 150;

  try {
    var products = await fetchBonuProducts(max);
    var cats = {};
    products.forEach(function (p) { if (p.categoria) cats[p.categoria] = (cats[p.categoria] || 0) + 1; });
    jsonRes(res, 200, {
      ok: true,
      source: 'bonü.com (Global Marketplace Enterprise)',
      storeUrl: 'https://xn--bon-joa.com',
      count: products.length,
      categories: Object.keys(cats).sort().map(function (c) { return { name: c, n: cats[c] }; }),
      fetchedAt: new Date().toISOString(),
      products: products
    });
  } catch (e) {
    jsonRes(res, 502, {
      ok: false,
      error: 'No se pudo leer el catálogo de bonü.com: ' + (e.message || 'error'),
      hint: 'Si el error persiste, revisa la conexión del servidor o usa "Actualizar" más tarde.'
    });
  }
}

module.exports = { handleBonuRequest, fetchBonuProducts, mapDoc };
