/**
 * BISNER — Núcleo de IA real (compartido entre Vercel y el servidor local).
 * Proveedores soportados (API compatible con OpenAI):
 *   - Groq  (https://api.groq.com/openai/v1)  <- recomendado, gratis
 *   - OpenAI (https://api.openai.com/v1)
 *   - Cualquier otro vía AI_BASE_URL + AI_API_KEY
 * En el sandbox local también puede usar z-ai-web-dev-sdk si no hay key.
 */

const GROQ_BASE = 'https://api.groq.com/openai/v1';
const OPENAI_BASE = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
// Groq retiró llama-3.3-70b-versatile y otros en 2026; el modelo 'auto' y el
// re-intento inteligente eligen siempre uno que exista en la cuenta del usuario.
const PREFERRED_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];
const MODEL_GONE_RE = /does not exist|do not have access|model_not_found|decommissioned|no longer supported/i;

function pickBestModel(ids) {
  if (!Array.isArray(ids) || !ids.length) return null;
  const list = ids.map(String);
  for (const pref of PREFERRED_MODELS) {
    if (list.indexOf(pref) !== -1) return pref;
  }
  const bad = /whisper|tts|guard|embed|orpheus|safeguard|prompt-guard/i;
  const chatLike = list.find((m) => !bad.test(m));
  return chatLike || list[0];
}

/** Lista los modelos realmente disponibles para esta key (GET /models). */
async function listModels(base, key) {
  const r = await fetch(base.replace(/\/$/, '') + '/models', {
    headers: { Authorization: 'Bearer ' + key },
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((data.error && (data.error.message || data.error.type)) || ('HTTP ' + r.status));
    err.status = r.status;
    throw err;
  }
  return (data.data || []).map((m) => m && m.id).filter(Boolean);
}

async function resolveAutoModel(base, key, fallback) {
  try {
    const ids = await listModels(base, key);
    return pickBestModel(ids) || fallback || DEFAULT_MODEL;
  } catch (e) {
    return fallback || DEFAULT_MODEL;
  }
}

function setStatus(res, status) {
  if (typeof res.status === 'function') res.status(status); // Vercel / Express
  else res.statusCode = status; // Node puro (server.js)
}

/**
 * Distingue un rechazo real de Groq (key inválida) de un bloqueo de red:
 * Cloudflare de algunos datacenters responde 403 {"error":{"message":"Forbidden"}}
 * sin tipo ni código; Groq sí incluye type/code en sus errores de autenticación.
 */
function isAuthError(status, message) {
  if (status === 401) return true;
  if (status === 403) return /invalid|api key|unauthorized|banned|permission|denied|credentials|organization/i.test(String(message || ''));
  return false;
}

function jsonRes(res, status, obj) {
  setStatus(res, status);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

/**
 * Extrae el primer objeto JSON válido de un texto (tolera ```json fences,
 * texto antes/después y llaves dentro de strings).
 */
function extractJSON(text) {
  if (!text) return null;
  let t = String(text).trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch (e) { /* continue */ }
  const start = t.indexOf('{');
  if (start === -1) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const ch = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const cand = t.slice(start, i + 1);
          try { return JSON.parse(cand); } catch (e) { /* keep looking */ }
        }
      }
    }
  }
  return null;
}

/** Resuelve el proveedor según header de la app, variables de entorno o z-ai sdk. */
function resolveProvider(req) {
  const headerKey = req.headers['x-bisner-key'];
  const headerBase = req.headers['x-bisner-base'];
  if (headerKey) {
    return { kind: 'openai-compatible', key: String(headerKey), base: String(headerBase || GROQ_BASE), label: 'Groq (key de Ajustes)' };
  }
  if (process.env.GROQ_API_KEY) {
    return { kind: 'openai-compatible', key: process.env.GROQ_API_KEY, base: GROQ_BASE, label: 'Groq (env GROQ_API_KEY)' };
  }
  if (process.env.OPENAI_API_KEY) {
    return { kind: 'openai-compatible', key: process.env.OPENAI_API_KEY, base: OPENAI_BASE, label: 'OpenAI (env OPENAI_API_KEY)' };
  }
  if (process.env.AI_API_KEY) {
    return { kind: 'openai-compatible', key: process.env.AI_API_KEY, base: process.env.AI_BASE_URL || GROQ_BASE, model: process.env.AI_MODEL, label: 'Custom (env AI_API_KEY)' };
  }
  return null;
}

/** Llamada a API compatible con OpenAI (chat/completions). */
async function callOpenAICompatible({ base, key, model, system, messages, maxTokens }) {
  const clean = messages.map((m) => ({ role: m.role, content: m.content }));
  const hasImages = messages.some((m) => m._images > 0);
  const body = {
    model: model || DEFAULT_MODEL,
    messages: [{ role: 'system', content: system }, ...clean],
    temperature: 0.7,
    max_tokens: maxTokens || 2048,
  };
  if (!hasImages) body.response_format = { type: 'json_object' }; // los modelos de visión responden texto libre
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 55000);
  try {
    const r = await fetch(base.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (data.error && (data.error.message || data.error.type)) || ('HTTP ' + r.status);
      const err = new Error(msg);
      err.status = r.status;
      throw err;
    }
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content) throw new Error('La IA devolvió una respuesta vacía');
    return String(content);
  } finally {
    clearTimeout(timer);
  }
}

const VISION_MODELS = ['meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct'];
const VISION_ERR_RE = /image|vision|multimodal|does not support|not support|unsupported|image_url|content part/i;

/** Llamada vía z-ai-web-dev-sdk (solo disponible en el sandbox de desarrollo). */
async function callZai({ system, messages }) {
  let mod = null;
  // 1) Resolución normal (si el paquete está instalado en el proyecto)
  try {
    mod = await import('z-ai-web-dev-sdk');
  } catch (e) {
    mod = null;
  }
  // 2) Fallback: instalación global de bun (entorno de desarrollo/sandbox)
  if (!mod) {
    try {
      const { pathToFileURL } = require('url');
      mod = await import(pathToFileURL('/home/z/.bun/install/global/node_modules/z-ai-web-dev-sdk/dist/index.js').href);
    } catch (e) {
      const err = new Error('SDK z-ai no disponible');
      err.code = 'NO_ZAI';
      throw err;
    }
  }
  const ZAI = mod.default || mod;
  const zai = await ZAI.create();
  // El SDK z-ai no acepta contenido multimodal: convierte a solo texto
  const textMessages = messages.map((m) => ({
    role: m.role,
    content: m._images > 0 ? (m._text + (m._text ? '\n' : '') + '[' + m._images + ' imagen(es) adjunta(s) que no puedo ver directamente]').slice(0, 6000) : (typeof m.content === 'string' ? m.content : m._text || ''),
  }));
  const zaiMessages = [{ role: 'assistant', content: system }, ...textMessages];
  const completion = await zai.chat.completions.create({
    messages: zaiMessages,
    thinking: { type: 'disabled' },
  });
  const content = completion && completion.choices && completion.choices[0] && completion.choices[0].message && completion.choices[0].message.content;
  if (!content) throw new Error('La IA devolvió una respuesta vacía');
  return String(content);
}

/** Normaliza la respuesta del modelo a {reply, actions[]} con una sola acción. */
function normalizeResult(obj) {
  if (!obj) return null;
  let actions = obj.actions || obj.action || [];
  if (!Array.isArray(actions)) actions = [actions];
  actions = actions
    .filter(Boolean)
    .map((a) => (typeof a === 'string' ? { tool: a, args: {} } : a))
    .filter((a) => a && a.tool)
    .map((a) => ({ tool: String(a.tool), args: a.args && typeof a.args === 'object' ? a.args : {} }));
  return {
    reply: typeof obj.reply === 'string' ? obj.reply : '',
    actions,
  };
}

/**
 * Manejador principal de /api/ai. `zaiEnabled` solo en sandbox.
 */
async function handleAIRequest(req, res, { zaiEnabled = false } = {}) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-bisner-key, x-bisner-base');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    setStatus(res, 204);
    return res.end();
  }
  if (req.method !== 'POST') {
    return jsonRes(res, 405, { ok: false, error: 'Método no permitido. Usa POST.' });
  }

  let body = {};
  try {
    body = typeof req.body === 'object' && req.body ? req.body : JSON.parse(await readBody(req));
  } catch (e) {
    return jsonRes(res, 400, { ok: false, error: 'Cuerpo JSON inválido.' });
  }

  const system = (body.system && String(body.system).slice(0, 12000)) || null;
  // Mensajes: acepta contenido string (texto) O array (multimodal con imágenes)
  let rawMsgs = Array.isArray(body.messages) ? body.messages : [];
  let messages = [];
  rawMsgs.forEach((m) => {
    if (!m || !['user', 'assistant'].includes(m.role)) return;
    if (typeof m.content === 'string') {
      messages.push({ role: m.role, content: String(m.content).slice(0, 6000), _images: 0, _text: String(m.content).slice(0, 6000) });
    } else if (Array.isArray(m.content)) {
      let text = '', images = 0;
      m.content.forEach((p) => {
        if (p && p.type === 'text' && typeof p.text === 'string') text += (text ? '\n' : '') + p.text;
        else if (p && p.type === 'image_url' && p.image_url && typeof p.image_url.url === 'string') images++;
      });
      messages.push({ role: m.role, content: m.content, _images: images, _text: text.slice(0, 6000) });
    }
  });
  messages = messages.slice(-12);
  const last = messages[messages.length - 1];
  if (!last || last.role !== 'user' || (last._images === 0 && !last._text && typeof last.content !== 'string')) {
    return jsonRes(res, 400, { ok: false, error: 'Falta el mensaje del usuario.' });
  }
  const totalImages = messages.reduce((n, m) => n + (m._images || 0), 0);

  const provider = resolveProvider(req);
  if (!provider && zaiEnabled) {
    try {
      const text = await callZai({ system: system || DEFAULT_SYSTEM, messages });
      const parsed = normalizeResult(extractJSON(text));
      if (!parsed) return jsonRes(res, 200, { ok: true, reply: text, actions: [], provider: 'z-ai', raw: true });
      return jsonRes(res, 200, { ok: true, ...parsed, provider: 'z-ai' });
    } catch (err) {
      if (err.code !== 'NO_ZAI') {
        return jsonRes(res, 502, { ok: false, error: 'IA no disponible: ' + err.message });
      }
      return jsonRes(res, 400, {
        ok: false,
        error: 'NO_AI_CONFIGURED',
        hint: 'Conecta tu IA: crea una API key gratis en console.groq.com y pégala en Ajustes (ícono de engrane) o define GROQ_API_KEY.',
      });
    }
  }
  if (!provider) {
    return jsonRes(res, 400, {
      ok: false,
      error: 'NO_AI_CONFIGURED',
      hint: 'Conecta tu IA: crea una API key gratis en console.groq.com y pégala en Ajustes (ícono de engrane), o define GROQ_API_KEY como variable de entorno en Vercel.',
    });
  }

  let model = body.model || provider.model || DEFAULT_MODEL;
  if (model === 'auto') model = await resolveAutoModel(provider.base, provider.key, DEFAULT_MODEL);
  try {
    let text;
    try {
      text = await callOpenAICompatible({
        base: provider.base,
        key: provider.key,
        model,
        system: system || DEFAULT_SYSTEM,
        messages,
        maxTokens: body.max_tokens || 2048,
      });
    } catch (err) {
      // Con imágenes: si el modelo no ve imágenes, probar los de visión (Llama-4)
      if (totalImages > 0 && VISION_ERR_RE.test(err.message || '')) {
        let visionOk = null;
        for (const vm of VISION_MODELS) {
          try {
            text = await callOpenAICompatible({
              base: provider.base,
              key: provider.key,
              model: vm,
              system: system || DEFAULT_SYSTEM,
              messages,
              maxTokens: body.max_tokens || 2048,
            });
            visionOk = vm;
            break;
          } catch (e2) {
            if (VISION_ERR_RE.test(e2.message || '') || MODEL_GONE_RE.test(e2.message || '')) continue;
            throw e2;
          }
        }
        if (!visionOk) {
          return jsonRes(res, 422, { ok: false, error: 'Tu cuenta no tiene modelos que vean imágenes (Llama-4 Scout/Maverick). Envía el contenido como archivo .txt o pégalo como texto.' });
        }
        model = visionOk;
      }
      // El modelo pedido ya no existe en esta cuenta -> buscar uno disponible y reintentar 1 vez.
      else if (MODEL_GONE_RE.test(err.message || '')) {
        model = await resolveAutoModel(provider.base, provider.key, DEFAULT_MODEL);
        text = await callOpenAICompatible({
          base: provider.base,
          key: provider.key,
          model,
          system: system || DEFAULT_SYSTEM,
          messages,
          maxTokens: body.max_tokens || 2048,
        });
      } else {
        throw err;
      }
    }
    const parsed = normalizeResult(extractJSON(text));
    if (!parsed) {
      return jsonRes(res, 200, { ok: true, reply: text, actions: [], provider: provider.label, raw: true, model_used: model });
    }
    return jsonRes(res, 200, { ok: true, ...parsed, provider: provider.label, model_used: model });
  } catch (err) {
    const isAuth = isAuthError(err.status, err.message);
    const status = isAuth ? 401 : 502;
    let msg = isAuth
      ? 'API key inválida o sin permisos. Revisa tu key en Ajustes.'
      : 'La IA no respondió: ' + err.message;
    if (!isAuth && MODEL_GONE_RE.test(err.message || '')) {
      msg = 'El modelo seleccionado ya no está disponible en tu cuenta. Abre Ajustes y elige el modelo "Auto" para que la app detecte uno válido.';
    }
    return jsonRes(res, status, { ok: false, error: msg });
  }
}

/**
 * Manejador de /api/models: lista los modelos disponibles para la key del usuario.
 * Necesario porque Groq NO permite CORS en GET /models desde el navegador.
 */
async function handleModelsRequest(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-bisner-key, x-bisner-base');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    setStatus(res, 204);
    return res.end();
  }
  const key = req.headers['x-bisner-key'] || process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY || process.env.AI_API_KEY;
  if (!key) {
    return jsonRes(res, 400, { ok: false, error: 'NO_AI_CONFIGURED', hint: 'Pega tu API key de Groq en Ajustes (ícono de engrane).' });
  }
  const base = req.headers['x-bisner-base'] || (process.env.OPENAI_API_KEY === key ? OPENAI_BASE : GROQ_BASE);
  try {
    const ids = await listModels(String(base), String(key));
    return jsonRes(res, 200, { ok: true, models: ids });
  } catch (err) {
    const isAuth = isAuthError(err.status, err.message);
    return jsonRes(res, isAuth ? 401 : 502, {
      ok: false,
      error: isAuth ? 'API key inválida o sin permisos. Revisa tu key en Ajustes.' : 'No se pudo listar modelos: ' + err.message,
    });
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 4500000) { reject(new Error('Body too large')); req.destroy(); }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const DEFAULT_SYSTEM = 'Eres BISNER, un copiloto ejecutivo. Responde SIEMPRE en JSON válido.';

module.exports = { handleAIRequest, handleModelsRequest, extractJSON, normalizeResult, DEFAULT_SYSTEM, DEFAULT_MODEL, pickBestModel };
