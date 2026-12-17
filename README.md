# BISNER v8 — Copiloto Ejecutivo con IA REAL + PWA (app instalable)

App web lista para **GitHub + Vercel + Firebase**, con IA de verdad (vía Groq, gratis) y **instalable como app en tu celular** (PWA): ícono propio, pantalla completa, se abre sin escribir la dirección.

La IA ahora sí piensa: entiende lo que le pides en español natural, conversa contigo, y ejecuta acciones reales en la app (crear campañas, facturas, videos, estrategias, autopiloto, etc.).

---

## 0. Instala BISNER en tu celular (PWA — 1 minuto)

**Requisito:** la app ya debe estar publicada en una URL https (Vercel o Firebase, secciones 3 y 4). Si solo la abres con `localhost` en tu laptop, no se puede instalar en el celular.

**Pasos una vez publicada, por ejemplo en `https://bisner-tuusuario.vercel.app`:**

1. Abre esa dirección en el navegador de tu celular.
2. Entra a **Ajustes (engrane)** → baja a la sección **"App en tu celular (PWA)"**.
   - **Android (Chrome):** toca **"Instalar app en este dispositivo"** (o menú ⋮ → "Instalar aplicación").
   - **iPhone (Safari):** toca el botón **Compartir** (el cuadrado con la flecha hacia arriba) → **"Agregar a pantalla de inicio"** → **Agregar**.
3. Listo: aparece el ícono **B** en tu pantalla de inicio. Ábrelo y BISNER corre a pantalla completa como una app normal.

**Importante sobre tus datos:** BISNER es una app personal sin cuentas. La API key y tus datos se guardan **por dispositivo** (en el navegador de cada aparato). Esto significa:
- En tu celular tendrás que **pegar tu API key de Groq una sola vez** (Ajustes → pegar → Probar conexión → Guardar).
- Para pasar tus clientes/facturas de la laptop al celular: **Ajustes → Exportar respaldo** (descarga un archivo .json) → mándatelo por WhatsApp o correo → en el celular **Ajustes → Importar respaldo**.

En la laptop también puedes instalarla: en Chrome/Edge aparece un ícono de instalación ⊕ junto a la barra de direcciones.

---

## 1. Conecta tu IA (5 minutos, gratis)

1. Entra a **https://console.groq.com** y crea una cuenta (sin tarjeta).
2. Ve a **API Keys** → **Create API Key** → cópiala (empieza con `gsk_...`).
3. Abre BISNER → ícono de **engrane (Ajustes)** en la parte superior → pega tu key → deja el modelo en **Auto** → **Probar conexión** → **Guardar**.

Listo. El badge superior cambia a **"IA Real"**.

También puedes configurarla como variable de entorno `GROQ_API_KEY` en Vercel (recomendado para producción).

---

## 2. Subir a GitHub

**Opción A — Desde la web (más fácil):**
1. Entra a https://github.com/new
2. Nombre del repo: `bisner` → **Create repository**
3. Clic en **"uploading an existing file"** y arrastra TODOS los archivos de esta carpeta (index.html, api/, server.js, logo, etc.)
4. **Commit changes**

**Opción B — Con git instalado:**
```bash
git init
git add .
git commit -m "BISNER v7 con IA real"
git remote add origin https://github.com/TU-USUARIO/bisner.git
git push -u origin main
```

---

## 3. Desplegar en Vercel (recomendado)

1. Entra a https://vercel.com → **Add New → Project**
2. Importa tu repo de GitHub `bisner`
3. Framework Preset: **Other** (no toques nada más)
4. (Opcional) En **Environment Variables** agrega:
   - `GROQ_API_KEY` = tu key de Groq
5. **Deploy** → en 1 minuto tienes `https://bisner-tuusuario.vercel.app`

En Vercel la IA funciona con la variable de entorno O con la key pegada en Ajustes.

---

## 4. Desplegar en Firebase Hosting

1. Instala las herramientas: `npm install -g firebase-tools`
2. Entra: `firebase login`
3. Dentro de esta carpeta: `firebase use --add` (elige tu proyecto de Firebase)
4. Publica: `firebase deploy --only hosting`
5. Obtienes `https://TU-PROYECTO.web.app`

En Firebase (solo hosting estático) la IA se conecta con la **key pegada en Ajustes** (se guarda en tu navegador).

---

## 5. Estructura del proyecto

| Archivo | Qué es |
|---|---|
| `index.html` | La app completa (interfaz + lógica) |
| `manifest.webmanifest` | Define la app instalable (PWA): nombre, íconos, colores |
| `sw.js` | Service worker: cachea la app para que abra rápido y sin conexión |
| `icons/` | Íconos de la app (celular, laptop, favoritos) |
| `api/ai.js` | Función serverless de IA (para Vercel) |
| `api/models.js` | Proxy de /models de Groq (lista modelos de tu cuenta) |
| `api/_lib/ai-core.js` | Núcleo compartido de IA |
| `server.js` | Servidor local de desarrollo (`npm start`) |
| `logo-bisner.png` | Logotipo |
| `firebase.json` | Configuración de Firebase Hosting |

## 6. Problemas frecuentes

- **"NO_AI_CONFIGURED"**: no has conectado tu API key. Ve a Ajustes (engrane) o define `GROQ_API_KEY` en Vercel.
- **"API key inválida"**: la key está mal copiada o revocada. Genera una nueva en console.groq.com.
- **Llegaste al límite de Groq**: son ~14,400 respuestas/día y 30/minuto en el plan gratis; espera unos minutos e intenta de nuevo.
- **Error de modelo ("does not exist")**: Groq retiró varios modelos en 2026. La app ya lo resuelve sola: la opción **Auto** de Ajustes pregunta a Groq qué modelos tiene tu cuenta y usa el mejor. No tienes que hacer nada.
- **Datos demo**: bórralos en Ajustes → "Borrar datos demo". Exporta un respaldo antes si quieres conservarlos.
- **No aparece "Instalar app" en el celular**: solo funciona con la app publicada en https (Vercel/Firebase). En iPhone la instalación es manual: Compartir → "Agregar a pantalla de inicio".
- **Mis datos no aparecen en el otro dispositivo**: los datos son por dispositivo. Exporta el respaldo en uno e impórtalo en el otro.

## 7. Nota sobre publicación automática

BISNER genera todo el contenido (textos, guiones, calendarios) y tú lo publicas en segundos con los botones de copiar. La publicación 100% automática en Instagram/Facebook/TikTok requiere cuentas Business + aprobación de Meta/TikTok (2-4 semanas de trámite); cuando la tengas, las guías de la pestaña Integraciones te dicen exactamente qué permisos pedir.
