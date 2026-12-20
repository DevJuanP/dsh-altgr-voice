/**
 * Host del plugin: registra las rutas internas en el servidor web de DSH y
 * resuelve GROQ_API_KEY desde las credenciales del Host.
 *
 * No importa paquetes de DSH: el servicio `ctx.credentials` se recibe por
 * inyección y acepta el nombre de la referencia como string.
 */
import { createRouteHandlers } from './routes.js';
import { createSettingsHandlers } from './settings.js';

export const name = 'dsh-altgr-voice';
export const inject = ['webServer', 'credentials'];

const PACKAGE_NAME = 'dsh-altgr-voice';
const ROW_ID = 'dsh-altgr-voice';
const VERSION = '1.1.0';

const DEFAULTS = {
  language: 'es',
  model: 'whisper-large-v3-turbo',
  prompt: 'DeepSeek Harness, Groq, Warp, Cibertec, DAM II.',
  apiKeyEnv: 'GROQ_API_KEY',
  apiBase: 'https://api.groq.com/openai/v1',
};

const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function apply(ctx, rawConfig = {}) {
  const config = { ...DEFAULTS, ...(rawConfig || {}) };
  const apiKeyEnv = String(config.apiKeyEnv || 'GROQ_API_KEY').trim() || 'GROQ_API_KEY';

  async function resolveKey() {
    if (!REF_PATTERN.test(apiKeyEnv)) {
      ctx.logger?.warn?.(`[dsh-altgr-voice] apiKeyEnv inválido: ${apiKeyEnv}`);
      return '';
    }
    try {
      const hit = await ctx.credentials.resolve(apiKeyEnv);
      const value = typeof hit === 'string' ? hit : hit?.value;
      if (value && String(value).trim()) return String(value).trim();
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-altgr-voice] No se pudo resolver ${apiKeyEnv}: ${error?.message || error}`);
    }
    const fromEnv = process.env[apiKeyEnv];
    return fromEnv ? String(fromEnv).trim() : '';
  }

  const handlers = createRouteHandlers({ getConfig: () => config, resolveKey });
  const settings = createSettingsHandlers({
    getConfig: () => config,
    credentials: ctx.credentials,
    packageName: PACKAGE_NAME,
    rowId: ROW_ID,
    version: VERSION,
  });

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-altgr-voice/health',
        handler: handlers.health,
      }),
    'dsh-altgr-voice: health route',
  );

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-altgr-voice/transcribe',
        handler: handlers.transcribe,
      }),
    'dsh-altgr-voice: transcribe route',
  );

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-altgr-voice/settings',
        handler: settings.getSettings,
      }),
    'dsh-altgr-voice: settings route',
  );

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'exact',
        path: '/dsh-altgr-voice/settings/key',
        handler: settings.saveKey,
      }),
    'dsh-altgr-voice: key route',
  );
}
