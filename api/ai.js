/**
 * BISNER — Función serverless /api/ai para Vercel (Node.js runtime).
 * Relaya la conversación hacia Groq/OpenAI y devuelve {reply, actions}.
 *
 * Variables de entorno (opcional, en Vercel → Settings → Environment Variables):
 *   GROQ_API_KEY   -> IA gratis con Llama 3.3 (recomendado)
 *   OPENAI_API_KEY -> alternativa de pago
 * Si no hay variable de entorno, la app usa la API key guardada en Ajustes
 * (se envía por el header x-bisner-key).
 */
const { handleAIRequest } = require('./_lib/ai-core');

module.exports = async (req, res) => {
  return handleAIRequest(req, res, { zaiEnabled: false });
};

module.exports.config = { maxDuration: 60 };
