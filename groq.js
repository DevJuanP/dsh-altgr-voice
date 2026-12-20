/**
 * Cliente mínimo de Groq Speech-to-Text (API compatible con OpenAI).
 * Corre solo en el Host de DSH: la API key nunca se envía al navegador.
 */

const MIME_EXTENSIONS = new Map([
  ['audio/webm', 'webm'],
  ['video/webm', 'webm'],
  ['audio/ogg', 'ogg'],
  ['audio/opus', 'ogg'],
  ['audio/mp4', 'mp4'],
  ['audio/m4a', 'm4a'],
  ['audio/x-m4a', 'm4a'],
  ['audio/mpeg', 'mp3'],
  ['audio/mp3', 'mp3'],
  ['audio/wav', 'wav'],
  ['audio/x-wav', 'wav'],
  ['audio/wave', 'wav'],
  ['audio/flac', 'flac'],
  ['audio/x-flac', 'flac'],
  ['audio/aac', 'aac'],
  ['audio/mpga', 'mpga'],
]);

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class GroqError extends Error {
  constructor(message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'GroqError';
    this.status = options.status;
    this.code = options.code || null;
    this.requestId = options.requestId || null;
  }
}

export function normalizeMimeType(mimeType) {
  return String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
}

export function filenameForMime(mimeType) {
  const ext = MIME_EXTENSIONS.get(normalizeMimeType(mimeType)) || 'bin';
  return `audio.${ext}`;
}

/**
 * @param {object} input
 * @param {Buffer|Uint8Array} input.audio
 * @param {string} input.mimeType
 * @param {string} [input.filename]
 * @param {string} [input.language]  Código ISO (es, en...); vacío = autodetectar
 * @param {string} input.model
 * @param {string} input.apiKey
 * @param {string} [input.apiBase]
 * @param {string} [input.prompt]
 * @param {number} [input.timeoutMs]
 * @param {typeof fetch} [input.fetchImpl]
 */
export async function transcribeWithGroq({
  audio,
  mimeType,
  filename,
  language = '',
  model,
  apiKey,
  apiBase = 'https://api.groq.com/openai/v1',
  prompt = '',
  timeoutMs = 120_000,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    throw new GroqError(
      'Falta GROQ_API_KEY en las credenciales de DSH. Añádela en Ajustes o en .credentials.yaml y vuelve a intentarlo.',
      { code: 'missing_key' },
    );
  }
  if (!audio || audio.length === 0) {
    throw new GroqError('El audio está vacío.', { code: 'empty_audio' });
  }

  const normalizedMime = normalizeMimeType(mimeType) || 'application/octet-stream';
  const form = new FormData();
  form.append('file', new Blob([audio], { type: normalizedMime }), filename || filenameForMime(normalizedMime));
  form.append('model', model);
  form.append('response_format', 'json');
  form.append('temperature', '0');
  if (language) form.append('language', language);
  if (prompt) form.append('prompt', prompt);

  const url = `${String(apiBase).replace(/\/+$/, '')}/audio/transcriptions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = clock();

  let response;
  let raw;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: controller.signal,
    });
    // El timeout cubre también la descarga del cuerpo: si Groq envía las
    // cabeceras y se cuelga leyendo el audio, no puede quedar "Transcribiendo…"
    // para siempre.
    raw = await response.text();
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      throw new GroqError(`Groq tardó más de ${Math.round(timeoutMs / 1000)} s en responder.`, {
        code: 'timeout',
        cause: error,
      });
    }
    throw new GroqError(
      `No se pudo conectar con Groq (${error?.message || 'error de red'}). Revisa tu conexión o VPN.`,
      { code: 'network', cause: error },
    );
  } finally {
    clearTimeout(timer);
  }

  const elapsedMs = Math.round(clock() - startedAt);
  const requestId = response.headers.get('x-request-id') || response.headers.get('x-groq-request-id') || null;

  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    // La respuesta no era JSON; se conserva el texto para el mensaje de error.
  }

  if (!response.ok) {
    const detail = data?.error?.message || data?.message || raw.slice(0, 500) || `HTTP ${response.status}`;
    throw new GroqError(`Groq respondió ${response.status}: ${detail}`, {
      status: response.status,
      code: data?.error?.code || data?.error?.type || 'groq_error',
      requestId,
    });
  }

  const text = typeof data?.text === 'string' ? data.text.trim() : '';
  if (!text) {
    throw new GroqError('Groq devolvió una respuesta sin texto.', { code: 'empty_response', requestId });
  }

  return { text, elapsedMs, model, requestId };
}
