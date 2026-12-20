/**
 * Rutas HTTP del plugin. Se registran en el servidor web que DSH ya tiene
 * abierto: no hay que levantar ningún servidor aparte.
 *
 * Este módulo no importa nada de DSH, así que se puede probar aislado.
 */
import { normalizeMimeType, transcribeWithGroq } from './groq.js';

export const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // Límite del plan gratuito de Groq
export const MODELS = ['whisper-large-v3-turbo', 'whisper-large-v3'];
export const MAX_PROMPT_CHARS = 500;

export function writeJson(res, status, payload) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

export async function readBody(req, limit) {
  const limitLabel =
    limit >= 1024 * 1024 ? `${Math.round(limit / (1024 * 1024))} MB` : `${Math.round(limit / 1024)} KB`;
  const declared = Number.parseInt(String(req.headers?.['content-length'] || ''), 10);
  if (Number.isFinite(declared) && declared > limit) {
    const error = new Error(`El cuerpo supera el máximo de ${limitLabel}.`);
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const error = new Error(`El cuerpo supera el máximo de ${limitLabel}.`);
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * ¿La petición viene del propio DSH? El cliente llama a la ruta desde la
 * misma origin; una web de terceros abierta en el navegador tendría otro
 * Origin y otro Sec-Fetch-Site.
 */
export function isTrustedRequest(req) {
  const remote = String(req.socket?.remoteAddress || req.connection?.remoteAddress || '');
  const loopback =
    remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1' || remote === '';
  const origin = String(req.headers?.origin || '');
  const host = String(req.headers?.host || '');

  if (origin) {
    try {
      const parsed = new URL(origin);
      if (!host || parsed.host !== host) return false;
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    } catch {
      return false;
    }
  }

  const site = String(req.headers?.['sec-fetch-site'] || '');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (!loopback && !origin) return false;
  return true;
}

/**
 * @param {object} options
 * @param {() => {language?:string, model?:string, prompt?:string, apiKeyEnv?:string, apiBase?:string}} options.getConfig
 * @param {() => Promise<string>} options.resolveKey
 * @param {typeof fetch} [options.fetchImpl]
 */
export function createRouteHandlers({ getConfig, resolveKey, fetchImpl = fetch }) {
  async function health(req, res) {
    if (req.method !== 'GET') {
      writeJson(res, 405, { ok: false, error: 'Usa GET.' });
      return;
    }
    if (!isTrustedRequest(req)) {
      writeJson(res, 403, { ok: false, error: 'Origen no permitido.' });
      return;
    }
    const cfg = getConfig() || {};
    let hasKey = false;
    try {
      hasKey = Boolean(await resolveKey());
    } catch {
      hasKey = false;
    }
    writeJson(res, 200, {
      ok: true,
      hasKey,
      model: cfg.model || 'whisper-large-v3-turbo',
      language: cfg.language || 'auto',
    });
  }

  async function transcribe(req, res) {
    if (req.method !== 'POST') {
      writeJson(res, 405, { ok: false, error: 'Usa POST con el audio en el cuerpo.' });
      return;
    }
    if (!isTrustedRequest(req)) {
      writeJson(res, 403, { ok: false, error: 'Origen no permitido.' });
      return;
    }

    const cfg = getConfig() || {};
    let apiKey = '';
    try {
      apiKey = await resolveKey();
    } catch {
      apiKey = '';
    }
    if (!apiKey) {
      writeJson(res, 500, {
        ok: false,
        code: 'missing_key',
        error:
          'Falta GROQ_API_KEY. Ábrela en Plugins → Dictado con AltGr → Configurar y guarda tu clave de Groq.',
      });
      return;
    }

    const mimeType = normalizeMimeType(req.headers?.['content-type']);
    if (!mimeType.startsWith('audio/')) {
      writeJson(res, 415, {
        ok: false,
        error: `Content-Type debe ser audio/* (recibido: ${mimeType || 'vacío'}).`,
      });
      return;
    }

    let audio;
    try {
      audio = await readBody(req, MAX_AUDIO_BYTES);
    } catch (error) {
      writeJson(res, error.statusCode || 400, { ok: false, error: error.message });
      return;
    }
    if (audio.length === 0) {
      writeJson(res, 400, { ok: false, error: 'No se recibió audio.' });
      return;
    }

    let requested = String(cfg.language || '');
    let model = cfg.model || 'whisper-large-v3-turbo';
    let prompt = cfg.prompt || '';
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.searchParams.has('language')) requested = String(url.searchParams.get('language') || '');
      if (url.searchParams.has('model')) {
        const requestedModel = String(url.searchParams.get('model') || '').trim();
        if (requestedModel) model = requestedModel;
      }
      if (url.searchParams.has('prompt')) prompt = String(url.searchParams.get('prompt') || '');
    } catch {
      /* usa los valores de config */
    }
    const language = /^[a-z]{2,3}$/i.test(requested.trim()) ? requested.trim().toLowerCase() : '';
    if (!MODELS.includes(model)) {
      writeJson(res, 400, {
        ok: false,
        code: 'unsupported_model',
        error: 'Modelo no soportado. Usa whisper-large-v3-turbo o whisper-large-v3.',
      });
      return;
    }
    prompt = prompt.trim();
    if (prompt.length > MAX_PROMPT_CHARS) {
      writeJson(res, 400, {
        ok: false,
        code: 'prompt_too_long',
        error: `El prompt supera el máximo de ${MAX_PROMPT_CHARS} caracteres.`,
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const result = await transcribeWithGroq({
        audio,
        mimeType,
        language,
        model,
        apiKey,
        apiBase: cfg.apiBase || 'https://api.groq.com/openai/v1',
        prompt,
        fetchImpl,
      });
      writeJson(res, 200, {
        ok: true,
        text: result.text,
        model: result.model,
        language: language || 'auto',
        promptChars: prompt.length,
        elapsedMs: result.elapsedMs,
        totalMs: Date.now() - startedAt,
        requestId: result.requestId,
      });
    } catch (error) {
      let message = error?.message || 'Error desconocido al transcribir.';
      if (error?.status === 401) message += ' Revisa GROQ_API_KEY en las credenciales de DSH.';
      if (error?.status === 429) message += ' Se alcanzó el límite de Groq; espera un momento.';
      const status = [400, 401, 413, 429].includes(error?.status) ? error.status : 502;
      writeJson(res, status, {
        ok: false,
        code: error?.code || 'transcription_error',
        error: message,
      });
    }
  }

  return { health, transcribe };
}
