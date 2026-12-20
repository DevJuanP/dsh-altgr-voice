/**
 * Rutas de ajustes del plugin para la página "Plugins → Dictado con AltGr".
 *
 * - La clave de Groq se guarda como credencial del Host (GROQ_API_KEY) y
 *   nunca se devuelve al cliente: solo su estado y, si el store lo ofrece, una
 *   vista enmascarada.
 * - Las preferencias de idioma/modelo/prompt viven en el navegador y viajan
 *   como query string a /transcribe; aquí solo se exponen los valores por
 *   defecto de la configuración del Host.
 */
import { MAX_PROMPT_CHARS, MODELS, isTrustedRequest, readBody, writeJson } from './routes.js';

const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_KEY_LENGTH = 512;

/**
 * @param {object} options
 * @param {() => {language?:string, model?:string, prompt?:string, apiKeyEnv?:string}} options.getConfig
 * @param {{describe?:Function, set?:Function, unset?:Function}} options.credentials
 * @param {string} options.packageName
 * @param {string} options.rowId
 * @param {string} options.version
 */
export function createSettingsHandlers({ getConfig, credentials, packageName, rowId, version }) {
  const config = () => getConfig() || {};

  function refName() {
    const name = String(config().apiKeyEnv || 'GROQ_API_KEY').trim();
    return REF_PATTERN.test(name) ? name : 'GROQ_API_KEY';
  }

  async function credentialState() {
    const ref = refName();
    try {
      if (typeof credentials?.describe === 'function') {
        const info = await credentials.describe(ref);
        return {
          ref,
          configured: Boolean(info?.configured),
          source: info?.source || null,
          writable: Boolean(info?.writable),
          masked: typeof info?.masked === 'string' && info.masked ? info.masked : null,
        };
      }
    } catch {
      /* el estado se degrada a "no configurada" */
    }
    return { ref, configured: false, source: null, writable: false, masked: null };
  }

  async function getSettings(req, res) {
    if (req.method !== 'GET') {
      writeJson(res, 405, { ok: false, error: 'Usa GET.' });
      return;
    }
    if (!isTrustedRequest(req)) {
      writeJson(res, 403, { ok: false, error: 'Origen no permitido.' });
      return;
    }
    const cfg = config();
    writeJson(res, 200, {
      ok: true,
      plugin: { name: packageName, rowId, version },
      config: {
        language: typeof cfg.language === 'string' ? cfg.language : 'es',
        model: typeof cfg.model === 'string' ? cfg.model : 'whisper-large-v3-turbo',
        prompt: typeof cfg.prompt === 'string' ? cfg.prompt : '',
        apiKeyEnv: refName(),
      },
      credential: await credentialState(),
      limits: {
        models: MODELS,
        maxPromptChars: MAX_PROMPT_CHARS,
        maxRecordSeconds: 120,
      },
    });
  }

  async function saveKey(req, res) {
    if (req.method !== 'PUT') {
      writeJson(res, 405, { ok: false, error: 'Usa PUT.' });
      return;
    }
    if (!isTrustedRequest(req)) {
      writeJson(res, 403, { ok: false, error: 'Origen no permitido.' });
      return;
    }
    const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      writeJson(res, 415, { ok: false, error: 'Content-Type debe ser application/json.' });
      return;
    }

    let payload;
    try {
      const raw = await readBody(req, MAX_BODY_BYTES);
      payload = JSON.parse(raw.toString('utf8') || '{}');
    } catch (error) {
      writeJson(res, error?.statusCode || 400, {
        ok: false,
        error: error?.statusCode === 413 ? error.message : 'JSON no válido.',
      });
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || typeof payload.apiKey !== 'string') {
      writeJson(res, 400, { ok: false, error: 'El cuerpo debe incluir apiKey como texto.' });
      return;
    }

    const ref = refName();
    const value = payload.apiKey.trim();
    try {
      if (value === '') {
        if (typeof credentials?.unset !== 'function') {
          writeJson(res, 503, { ok: false, error: 'Las credenciales de DSH no permiten escribir aquí.' });
          return;
        }
        await credentials.unset(ref);
        const credential = await credentialState();
        writeJson(res, 200, { ok: true, cleared: true, credential });
        return;
      }

      if (value.length > MAX_KEY_LENGTH) {
        writeJson(res, 400, { ok: false, error: `La clave supera el máximo de ${MAX_KEY_LENGTH} caracteres.` });
        return;
      }
      if (!/^[\x21-\x7e]+$/.test(value)) {
        writeJson(res, 400, {
          ok: false,
          error: 'La clave contiene caracteres no válidos. Pega solo la clave que empieza por gsk_.',
        });
        return;
      }
      if (typeof credentials?.set !== 'function') {
        writeJson(res, 503, { ok: false, error: 'Las credenciales de DSH no permiten escribir aquí.' });
        return;
      }
      await credentials.set(ref, value);
      const credential = await credentialState();
      // La respuesta solo contiene el estado; el valor de la clave nunca vuelve
      // al navegador ni se escribe en logs.
      writeJson(res, 200, { ok: true, cleared: false, credential });
    } catch {
      writeJson(res, 500, {
        ok: false,
        error: 'No se pudo guardar la clave en las credenciales de DSH. Revisa el archivo de credenciales e inténtalo de nuevo.',
      });
    }
  }

  return { getSettings, saveKey };
}
