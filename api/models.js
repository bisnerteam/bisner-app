/**
 * BISNER — Función serverless /api/models para Vercel (Node.js runtime).
 * Devuelve la lista de modelos de IA que la key del usuario tiene disponibles.
 * Necesario porque Groq no permite llamar GET /models directo desde el navegador (CORS).
 *
 * La key llega por el header x-bisner-key (la que se pega en Ajustes)
 * o por la variable de entorno GROQ_API_KEY.
 */
const { handleModelsRequest } = require('./_lib/ai-core');

module.exports = async (req, res) => {
  return handleModelsRequest(req, res);
};
