/**
 * BISNER — Función serverless /api/bonu para Vercel (Node.js runtime).
 * Conecta con el catálogo público de bonü.com (Firestore 'bonumktp')
 * y devuelve los productos reales: nombre, precio, descuento, imágenes.
 */
const { handleBonuRequest } = require('./_lib/bonu-core');

module.exports = async (req, res) => {
  return handleBonuRequest(req, res);
};
