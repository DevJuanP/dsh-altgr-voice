/* AltGr voice input · cliente de DeepSeek Harness
 *
 * - Mantén pulsado AltGr (o el botón de micrófono) para grabar.
 * - Al soltar, el audio va a la ruta interna del Host (/dsh-altgr-voice/transcribe),
 *   que llama a Groq y devuelve el texto.
 * - El texto se inserta en el borrador usando InputActions (undoable).
 *
 * La API key nunca está en este archivo: vive en las credenciales del Host.
 */

window.__ModuleLoader__.load({
  id: 'dsh-altgr-voice',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'dsh-altgr-voice';
    const PKG = 'dsh-altgr-voice';
    const ROW_ID = 'dsh-altgr-voice';
    const ROW_CONFIG_KEY = PKG + '#' + ROW_ID;
    const PREFS_STORAGE_KEY = 'dsh-altgr-voice/preferences';
    const HOLD_DELAY_MS = 260;
    const MIN_RECORD_MS = 150;
    const MAX_RECORD_MS = 120_000;
    const CLIENT_TRANSCRIBE_TIMEOUT_MS = 130_000;
    const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

    const EN = {
      title: 'AltGr voice input',
      micIdle: 'Dictate with AltGr (hold to talk)',
      micStarting: 'Preparing microphone…',
      micRecording: 'Recording… release AltGr to transcribe',
      micRecordingClick: 'Recording… click the mic again to finish',
      micTranscribing: 'Transcribing… (Esc to cancel)',
      errorPrefix: 'Voice input error: ',
      dismiss: 'Dismiss',
      statusPreparing: 'Preparing microphone…',
      statusRecording: 'Listening… release AltGr to transcribe',
      statusRecordingClick: 'Listening… click the mic again to finish',
      statusTranscribing: 'Transcribing with Groq… (Esc to cancel)',
      noContext: 'Open a conversation so the composer is available.',
      missingKey: 'GROQ_API_KEY is not configured. Open Plugins → AltGr voice input → Configure and save your Groq key.',
      micUnsupported: 'This window cannot record audio (MediaRecorder is not available).',
      micDenied: 'Microphone permission was denied. Enable it for DeepSeek Harness and try again.',
      micNotFound: 'No microphone was found.',
      micBusy: 'The microphone is being used by another application.',
      micUnknown: 'Could not access the microphone.',
      tooShort: 'Recording too short. Hold AltGr or the mic until it turns red, speak, then release or click.',
      emptyText: 'No speech was recognized.',
      insertFailed: 'The transcript could not be inserted (the draft may be locked or changed). Try again.',
      network: 'Could not reach the local voice route. Is the plugin active?',
      holdAgain: 'Hold AltGr until the microphone turns red (if a permission prompt appeared, accept it and try again).',
      transcribeTimeout: 'Transcription took too long. Check your connection and try again.',
      cancelledFocus: 'Recording cancelled because the window lost focus.',
      generic: 'Could not transcribe the audio.',
      settingsSummary: 'Configure your Groq key and dictation preferences for AltGr voice input.',
      settingsLoading: 'Reading plugin settings…',
      settingsLoadError: 'Could not read the plugin settings: ',
      settingsRetry: 'Retry',
      settingsKeyTitle: 'Groq API key',
      settingsKeyRef: 'Credential: ',
      settingsKeyHelp: 'Stored in this machine’s DSH credentials. It is never shown again or sent to the agent; audio is sent to Groq for transcription.',
      settingsKeyLink: 'Create a Groq API key',
      settingsKeyLinkHint: 'The free plan includes about 100 transcriptions per day.',
      settingsKeyConfigured: 'Configured',
      settingsKeyMissing: 'Not configured',
      settingsKeySourceFile: 'DSH credentials',
      settingsKeySourceEnv: 'Environment variable',
      settingsKeySourceDotenv: 'Environment / .env',
      settingsKeyMasked: 'Masked value: ',
      settingsKeyPlaceholder: 'Paste your Groq key (gsk_…)',
      settingsKeySave: 'Save key',
      settingsKeySaving: 'Saving…',
      settingsKeyRemove: 'Remove key',
      settingsKeyRemoving: 'Removing…',
      settingsKeySaved: 'Key saved. You can dictate now.',
      settingsKeyRemoved: 'Saved key removed.',
      settingsKeyStillConfigured: 'The saved key was removed, but a key from the environment is still active.',
      settingsKeyEmpty: 'Enter a key before saving.',
      settingsKeyRemoveConfirm: 'Remove the saved Groq key from DSH?',
      settingsPrefsTitle: 'Dictation preferences',
      settingsPrefsHelp: 'Saved in this browser. The initial values come from the plugin configuration.',
      settingsLanguage: 'Language',
      settingsLanguageAuto: 'Auto-detect',
      settingsLanguageEs: 'Spanish',
      settingsLanguageEn: 'English',
      settingsModel: 'Groq model',
      settingsModelTurbo: 'Whisper Large V3 Turbo — fast, recommended',
      settingsModelLarge: 'Whisper Large V3 — more accurate, slower and pricier',
      settingsPrompt: 'Vocabulary and context (prompt)',
      settingsPromptHelp: 'Proper nouns or jargon you want to help recognize. Up to 500 characters; empty = no prompt.',
      settingsPromptPlaceholder: 'DeepSeek Harness, Groq, Warp…',
      settingsSavePrefs: 'Save preferences',
      settingsPrefsSaved: 'Preferences saved in this browser.',
      settingsPrefsReset: 'Restore plugin defaults',
      settingsPrefsResetDone: 'Preferences restored to the plugin defaults.',
      settingsStorageError: 'Could not save the preferences in this browser.',
      settingsUsageTitle: 'Shortcut',
      settingsUsage: 'Hold AltGr (~0.3 s) in the composer and speak; release to transcribe. You can also use the mic icon. Esc cancels.',
    };

    const ES = {
      title: 'Dictado con AltGr',
      micIdle: 'Dictar con AltGr (mantén pulsado)',
      micStarting: 'Preparando micrófono…',
      micRecording: 'Grabando… suelta AltGr para transcribir',
      micRecordingClick: 'Grabando… haz clic de nuevo en el micrófono para terminar',
      micTranscribing: 'Transcribiendo… (Esc para cancelar)',
      errorPrefix: 'Error de dictado: ',
      dismiss: 'Cerrar',
      statusPreparing: 'Preparando micrófono…',
      statusRecording: 'Escuchando… suelta AltGr para transcribir',
      statusRecordingClick: 'Escuchando… haz clic de nuevo en el micrófono para terminar',
      statusTranscribing: 'Transcribiendo con Groq… (Esc para cancelar)',
      noContext: 'Abre una conversación para que el compositor esté disponible.',
      missingKey: 'GROQ_API_KEY no está configurada. Abre Plugins → Dictado con AltGr → Configurar y guarda tu clave de Groq.',
      micUnsupported: 'Esta ventana no puede grabar audio (MediaRecorder no está disponible).',
      micDenied: 'Se denegó el permiso del micrófono. Actívalo para DeepSeek Harness e inténtalo otra vez.',
      micNotFound: 'No se encontró ningún micrófono.',
      micBusy: 'Otro programa está usando el micrófono.',
      micUnknown: 'No se pudo acceder al micrófono.',
      tooShort: 'Grabación demasiado corta. Mantén AltGr o el micrófono hasta que se ponga rojo, habla y luego suéltalo o pulsa de nuevo.',
      emptyText: 'No se reconoció voz.',
      insertFailed: 'No se pudo insertar la transcripción (el borrador puede estar bloqueado o haber cambiado). Inténtalo otra vez.',
      network: 'No se pudo contactar con la ruta local de voz. ¿Está activo el plugin?',
      holdAgain: 'Mantén AltGr hasta que el micrófono se ponga rojo (si apareció el permiso, acéptalo y vuelve a intentarlo).',
      transcribeTimeout: 'La transcripción tardó demasiado. Revisa tu conexión e inténtalo de nuevo.',
      cancelledFocus: 'Grabación cancelada porque la ventana perdió el foco.',
      generic: 'No se pudo transcribir el audio.',
      settingsSummary: 'Configura tu clave de Groq y las preferencias de dictado con AltGr.',
      settingsLoading: 'Leyendo ajustes del plugin…',
      settingsLoadError: 'No se pudieron leer los ajustes del plugin: ',
      settingsRetry: 'Reintentar',
      settingsKeyTitle: 'Clave de Groq',
      settingsKeyRef: 'Credencial: ',
      settingsKeyHelp: 'Se guarda en las credenciales de DSH de este equipo. No se vuelve a mostrar ni se envía al agente; el audio se manda a Groq para transcribirlo.',
      settingsKeyLink: 'Crear una clave de Groq',
      settingsKeyLinkHint: 'El plan gratuito incluye unas 100 transcripciones al día.',
      settingsKeyConfigured: 'Configurada',
      settingsKeyMissing: 'Sin configurar',
      settingsKeySourceFile: 'Credenciales de DSH',
      settingsKeySourceEnv: 'Variable de entorno',
      settingsKeySourceDotenv: 'Entorno / .env',
      settingsKeyMasked: 'Valor enmascarado: ',
      settingsKeyPlaceholder: 'Pega tu clave de Groq (gsk_…)',
      settingsKeySave: 'Guardar clave',
      settingsKeySaving: 'Guardando…',
      settingsKeyRemove: 'Quitar clave',
      settingsKeyRemoving: 'Quitando…',
      settingsKeySaved: 'Clave guardada. Ya puedes dictar.',
      settingsKeyRemoved: 'Clave guardada eliminada.',
      settingsKeyStillConfigured: 'Se quitó la clave guardada, pero sigue activa una clave del entorno.',
      settingsKeyEmpty: 'Escribe una clave antes de guardar.',
      settingsKeyRemoveConfirm: '¿Quitar la clave de Groq guardada en DSH?',
      settingsPrefsTitle: 'Preferencias de dictado',
      settingsPrefsHelp: 'Se guardan en este navegador. Los valores iniciales vienen de la configuración del plugin.',
      settingsLanguage: 'Idioma',
      settingsLanguageAuto: 'Autodetectar',
      settingsLanguageEs: 'Español',
      settingsLanguageEn: 'Inglés',
      settingsModel: 'Modelo de Groq',
      settingsModelTurbo: 'Whisper Large V3 Turbo — rápido y recomendado',
      settingsModelLarge: 'Whisper Large V3 — más preciso, más lento y más caro',
      settingsPrompt: 'Vocabulario y contexto (prompt)',
      settingsPromptHelp: 'Nombres propios o jerga que quieras ayudar a reconocer. Máximo 500 caracteres; vacío = sin prompt.',
      settingsPromptPlaceholder: 'DeepSeek Harness, Groq, Warp…',
      settingsSavePrefs: 'Guardar preferencias',
      settingsPrefsSaved: 'Preferencias guardadas en este navegador.',
      settingsPrefsReset: 'Restaurar valores del plugin',
      settingsPrefsResetDone: 'Preferencias restauradas a los valores del plugin.',
      settingsStorageError: 'No se pudieron guardar las preferencias en este navegador.',
      settingsUsageTitle: 'Atajo',
      settingsUsage: 'Mantén pulsado AltGr (~0,3 s) en el compositor y habla; suelta para transcribir. También puedes usar el icono de micrófono. Esc cancela.',
    };

    const CSS = `
.dav-mic {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-specific-selector, transparent);
  color: var(--dsw-alias-label-primary, #f2f4f8);
  font: inherit;
  line-height: 0;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 120ms ease, color 120ms ease, box-shadow 120ms ease;
}
.dav-mic svg { display: block; width: 18px; height: 18px; }
@media (hover: hover) {
  .dav-mic[data-phase="idle"]:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover-solid, var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.16)));
  }
}
.dav-mic:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary, #4c6ef5);
  outline-offset: 2px;
}
.dav-mic:disabled { cursor: progress; opacity: 0.85; }
.dav-mic[data-phase="starting"],
.dav-mic[data-phase="transcribing"] {
  color: var(--dsw-alias-state-business-primary, #4c6ef5);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4c6ef5) 14%, transparent);
  animation: dav-mic-fade 1.1s ease-in-out infinite;
}
.dav-mic[data-phase="recording"] {
  color: var(--dsw-alias-state-error-primary, #e5484d);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 16%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 18%, transparent);
  animation: dav-mic-pulse 1.4s ease-in-out infinite;
}
.dav-mic[data-phase="error"] {
  color: var(--dsw-alias-state-error-primary, #e5484d);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 10%, transparent);
}
.dav-dock-wrap {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
}
.dav-dock {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  box-sizing: border-box;
  padding: 4px 10px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.24));
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.08));
  color: var(--dsw-alias-label-secondary, #8b93a7);
  font-size: 12px;
  line-height: 1.35;
}
.dav-dock[data-phase="recording"] { color: var(--dsw-alias-label-primary, #f2f4f8); }
.dav-dock[data-phase="error"] {
  color: var(--dsw-alias-state-error-primary, #e5484d);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 30%, transparent);
}
.dav-dock-text { overflow-wrap: anywhere; }
.dav-dock-dot {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--dsw-alias-state-error-primary, #e5484d);
  animation: dav-dot-blink 0.9s ease-in-out infinite;
}
.dav-dock-spinner {
  flex: 0 0 auto;
  width: 11px;
  height: 11px;
  border: 2px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.34));
  border-top-color: var(--dsw-alias-state-business-primary, #4c6ef5);
  border-radius: 50%;
  animation: dav-spin 0.8s linear infinite;
}
.dav-dock-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  margin: -4px -4px -4px 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.75;
}
.dav-dock-close:hover { opacity: 1; background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.16)); }
.dav-dock-close:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4c6ef5); outline-offset: 2px; }
.dav-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@keyframes dav-mic-pulse {
  0%, 100% { box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 20%, transparent); }
  50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--dsw-alias-state-error-primary, #e5484d) 7%, transparent); }
}
@keyframes dav-mic-fade { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
@keyframes dav-dot-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
@keyframes dav-spin { to { transform: rotate(360deg); } }
.dav-set {
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-sizing: border-box;
  width: 100%;
  max-width: 780px;
  padding: 2px 0 12px;
  color: var(--dsw-alias-label-primary, #f2f4f8);
  font-size: 13px;
  line-height: 1.45;
}
.dav-set-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.24));
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.06));
}
.dav-set-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
.dav-set-title { margin: 0; font-size: 14px; font-weight: 600; color: var(--dsw-alias-label-primary, #f2f4f8); }
.dav-set-desc { margin: 0; color: var(--dsw-alias-label-secondary, #8b93a7); font-size: 12px; line-height: 1.45; }
.dav-set-meta { margin: 0; color: var(--dsw-alias-label-secondary, #8b93a7); font-size: 12px; }
.dav-set-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.24));
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary, #8b93a7);
  font-size: 11px;
  font-weight: 600;
}
.dav-set-badge[data-kind="ok"] {
  color: var(--dsw-alias-state-success-primary, #2f9e6f);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #2f9e6f) 34%, transparent);
}
.dav-set-badge[data-kind="missing"] {
  color: var(--dsw-alias-state-warn-primary, #c98a1a);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #c98a1a) 34%, transparent);
}
.dav-set-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.dav-set-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dav-set-grow { flex: 1 1 240px; }
.dav-set-label { color: var(--dsw-alias-label-primary, #f2f4f8); font-size: 12px; font-weight: 600; }
.dav-set-input,
.dav-set-select,
.dav-set-textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 34px;
  padding: 6px 9px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.34));
  border-radius: 8px;
  outline: none;
  background: var(--dsw-alias-bg-base, #101216);
  color: var(--dsw-alias-label-primary, #f2f4f8);
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
}
.dav-set-textarea { min-height: 64px; resize: vertical; }
.dav-set-input::placeholder,
.dav-set-textarea::placeholder { color: var(--dsw-alias-label-caption, #81858c); }
.dav-set-input:focus-visible,
.dav-set-select:focus-visible,
.dav-set-textarea:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4c6ef5); outline-offset: 1px; }
.dav-set-input:disabled,
.dav-set-select:disabled,
.dav-set-textarea:disabled { opacity: 0.6; }
.dav-set-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 32px;
  padding: 5px 12px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.34));
  border-radius: 8px;
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
  color: var(--dsw-alias-label-primary, #f2f4f8);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.dav-set-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-solid, rgba(127, 127, 127, 0.2)); }
.dav-set-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4c6ef5); outline-offset: 2px; }
.dav-set-btn:disabled { opacity: 0.55; cursor: default; }
.dav-set-btn-primary {
  border-color: transparent;
  background: var(--dsw-alias-button-info-fill, #3b6cff);
  color: var(--dsw-alias-label-on-color, #ffffff);
}
.dav-set-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-info-hover, #2d5ae0); }
.dav-set-btn-danger { color: var(--dsw-alias-state-error-primary, #e5484d); }
.dav-set-msg { margin: 0; font-size: 12px; line-height: 1.45; color: var(--dsw-alias-label-secondary, #8b93a7); }
.dav-set-msg[data-kind="ok"] { color: var(--dsw-alias-state-success-primary, #2f9e6f); }
.dav-set-msg[data-kind="error"] { color: var(--dsw-alias-state-error-primary, #e5484d); }
.dav-set-link { color: var(--dsw-alias-state-business-primary, #4c6ef5); font-size: 12px; text-decoration: underline; text-underline-offset: 2px; }
.dav-set-link:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #4c6ef5); outline-offset: 2px; border-radius: 4px; }
.dav-set-usage {
  margin: 0;
  padding: 10px 12px;
  border-left: 3px solid var(--dsw-alias-state-business-primary, #4c6ef5);
  border-radius: 0 8px 8px 0;
  background: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.06));
  color: var(--dsw-alias-label-secondary, #8b93a7);
  font-size: 12px;
  line-height: 1.5;
}
.dav-set-loading { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 0; color: var(--dsw-alias-label-secondary, #8b93a7); }
.dav-set-retry-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
@media (prefers-reduced-motion: reduce) {
  .dav-mic, .dav-dock-dot, .dav-dock-spinner { animation: none !important; }
}
`;

    const selectDraft = (state) => state.draft;

    function pickMimeType() {
      if (typeof MediaRecorder === 'undefined') return '';
      for (const type of MIME_CANDIDATES) {
        try {
          if (MediaRecorder.isTypeSupported(type)) return type;
        } catch {
          /* ignore */
        }
      }
      return '';
    }

    function withSpacing(draft, text, span) {
      if (!draft) return text;
      if (/^\s/.test(text)) return text;
      if (/^[.,;:!?…»)\]}]/.test(text)) return text;
      let start = draft.length;
      if (span && Number.isFinite(span.start)) start = Math.max(0, Math.min(draft.length, span.start));
      if (start === 0) return text;
      if (/[\s(«"'\[]$/.test(draft.slice(0, start))) return text;
      return ' ' + text;
    }

    function sanitizePrefs(raw) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      const out = {};
      if (typeof raw.language === 'string' && (raw.language === '' || /^[a-z]{2,3}$/.test(raw.language))) {
        out.language = raw.language;
      }
      if (raw.model === 'whisper-large-v3-turbo' || raw.model === 'whisper-large-v3') out.model = raw.model;
      if (typeof raw.prompt === 'string' && raw.prompt.length <= 500) out.prompt = raw.prompt;
      return out;
    }

    function readLocalPrefs() {
      try {
        const raw = window.localStorage ? window.localStorage.getItem(PREFS_STORAGE_KEY) : null;
        return raw ? sanitizePrefs(JSON.parse(raw)) : {};
      } catch {
        return {};
      }
    }

    function writeLocalPrefs(prefs) {
      try {
        if (!window.localStorage) return false;
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(sanitizePrefs(prefs)));
        return true;
      } catch {
        return false;
      }
    }

    function clearLocalPrefs() {
      try {
        if (!window.localStorage) return false;
        window.localStorage.removeItem(PREFS_STORAGE_KEY);
        return true;
      } catch {
        return false;
      }
    }

    /**
     * Las preferencias no sensibles (idioma/modelo/prompt) viven en el
     * navegador y se envían como query string; el Host las valida y usa la
     * configuración del plugin como valor por defecto.
     */
    function buildTranscribeUrl() {
      const prefs = readLocalPrefs();
      const params = new URLSearchParams();
      if (typeof prefs.language === 'string') params.set('language', prefs.language);
      if (typeof prefs.model === 'string') params.set('model', prefs.model);
      if (typeof prefs.prompt === 'string') params.set('prompt', prefs.prompt);
      const query = params.toString();
      return '/dsh-altgr-voice/transcribe' + (query ? '?' + query : '');
    }

    async function settingsRequest(path, options = {}) {
      let response;
      try {
        response = await fetch('/dsh-altgr-voice' + path, { cache: 'no-store', ...options });
      } catch {
        throw new Error('No se pudo contactar con el host del plugin.');
      }
      let data = null;
      try {
        data = await response.json();
      } catch {
        /* sin JSON */
      }
      if (!response.ok || !data || data.ok !== true) {
        throw new Error(data?.error || `El host respondió ${response.status}.`);
      }
      return data;
    }

    function createController(t) {
      const listeners = new Set();
      let snapshot = { phase: 'idle', error: '', source: null };
      const state = { phase: 'idle', error: '', source: null };

      let context = null;
      let lastSessionId = '';
      let stream = null;
      let recorder = null;
      let chunks = [];
      let mimeType = '';
      let target = null;
      let opId = 0;
      let startedAt = 0;
      let maxTimer = 0;
      let requestController = null;
      let requestTimer = 0;
      let disposed = false;
      let health = null;
      let healthPromise = null;
      let altgr = { pressed: false, timer: 0 };

      function emit() {
        snapshot = { phase: state.phase, error: state.error, source: state.source };
        for (const listener of Array.from(listeners)) {
          try {
            listener();
          } catch {
            /* ignore */
          }
        }
      }

      function setPhase(phase, error = '') {
        state.phase = phase;
        state.error = error || '';
        if (phase === 'idle' || phase === 'error' || phase === 'transcribing') state.source = null;
        emit();
      }

      function clearAltgrTimer() {
        if (altgr.timer) {
          clearTimeout(altgr.timer);
          altgr.timer = 0;
        }
      }

      function clearMaxTimer() {
        if (maxTimer) {
          clearTimeout(maxTimer);
          maxTimer = 0;
        }
      }

      function clearRequest() {
        if (requestTimer) {
          clearTimeout(requestTimer);
          requestTimer = 0;
        }
        if (requestController) {
          const controller = requestController;
          requestController = null;
          try {
            controller.abort('cancel');
          } catch {
            /* ignore */
          }
        }
      }

      function releaseStream() {
        if (!stream) return;
        try {
          for (const track of stream.getTracks()) track.stop();
        } catch {
          /* ignore */
        }
        stream = null;
      }

      async function refreshHealth() {
        if (healthPromise) return healthPromise;
        healthPromise = fetch('/dsh-altgr-voice/health', { cache: 'no-store' })
          .then((response) => (response.ok ? response.json() : null))
          .then((data) => {
            if (data && data.ok) health = data;
            return health;
          })
          .catch(() => health)
          .finally(() => {
            healthPromise = null;
          });
        return healthPromise;
      }

      function micErrorMessage(error) {
        const name = error?.name || '';
        if (error?.code === 'unsupported' || name === 'NotSupportedError') return t('micUnsupported');
        if (name === 'NotAllowedError' || name === 'SecurityError') return t('micDenied');
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return t('micNotFound');
        if (name === 'NotReadableError' || name === 'TrackStartError') return t('micBusy');
        if (name === 'OverconstrainedError') return t('micUnknown');
        return t('micUnknown') + (error?.message ? ' ' + error.message : '');
      }

      async function ensureStream(op) {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          const error = new Error('unsupported');
          error.code = 'unsupported';
          throw error;
        }
        const acquired = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        if (disposed || opId !== op) {
          try {
            for (const track of acquired.getTracks()) track.stop();
          } catch {
            /* ignore */
          }
          return null;
        }
        stream = acquired;
        return acquired;
      }

      async function stopRecorder(rec) {
        if (!rec || rec.state === 'inactive') return;
        await new Promise((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          rec.addEventListener('stop', done, { once: true });
          try {
            rec.stop();
          } catch {
            done();
          }
        });
      }

      function abortTranscription() {
        if (state.phase !== 'transcribing') return false;
        opId += 1;
        clearRequest();
        target = null;
        setPhase('idle');
        return true;
      }

      function resetForSessionChange() {
        if (state.phase === 'transcribing') abortTranscription();
        else if (state.phase === 'recording' || state.phase === 'starting') cancel();
        else if (state.phase === 'error') setPhase('idle');
      }

      function bindContext(next) {
        if (!next) return;
        const sid = String(next.sessionId || '');
        if (lastSessionId && sid && sid !== lastSessionId) resetForSessionChange();
        lastSessionId = sid;
        context = next;
      }

      function unbindContext(sessionId, inputActions) {
        if (!context || context.sessionId !== sessionId || context.inputActions !== inputActions) return;
        context = null;
        resetForSessionChange();
      }

      function insertTranscript(text) {
        if (!target) return false;
        const { inputActions, span, draft } = target;
        let ok = false;
        try {
          ok = inputActions.insertText(withSpacing(draft, text, span), span) === true;
        } catch {
          ok = false;
        }
        if (!ok) {
          try {
            const freshDraft = context && typeof context.draft === 'string' ? context.draft : draft;
            const freshSpan = inputActions.captureInsertion();
            ok = inputActions.insertText(withSpacing(freshDraft, text, freshSpan), freshSpan) === true;
          } catch {
            ok = false;
          }
        }
        if (ok && typeof document !== 'undefined') {
          try {
            const active = document.activeElement;
            if (active && typeof active.matches === 'function' && active.matches('[data-dsh-altgr-voice="mic"]')) {
              let parent = active.parentElement;
              while (parent) {
                const editable = parent.querySelector('[contenteditable="true"]');
                if (editable && typeof editable.focus === 'function') {
                  editable.focus({ preventScroll: true });
                  break;
                }
                parent = parent.parentElement;
              }
            }
          } catch {
            /* ignore */
          }
        }
        return ok;
      }

      async function begin(source) {
        if (disposed) return;
        if (state.phase !== 'idle' && state.phase !== 'error') return;
        if (!context || !context.inputActions) {
          setPhase('error', t('noContext'));
          return;
        }

        const myOp = ++opId;
        state.source = source;
        setPhase('starting');

        try {
          if (!health || health.hasKey === false) await refreshHealth();
          if (disposed || opId !== myOp || state.phase !== 'starting') return;
          if (health && health.hasKey === false) {
            setPhase('error', t('missingKey'));
            return;
          }
          if (source === 'hotkey' && !altgr.pressed) {
            setPhase('idle');
            return;
          }

          const media = await ensureStream(myOp);
          if (!media) return;
          if (disposed || opId !== myOp || state.phase !== 'starting') {
            releaseStream();
            return;
          }
          if (source === 'hotkey' && !altgr.pressed) {
            releaseStream();
            setPhase('error', t('holdAgain'));
            return;
          }

          const current = context;
          if (!current || !current.inputActions) {
            releaseStream();
            setPhase('error', t('noContext'));
            return;
          }

          let span = null;
          try {
            span = current.inputActions.captureInsertion();
          } catch {
            span = null;
          }
          target = {
            inputActions: current.inputActions,
            span,
            draft: typeof current.draft === 'string' ? current.draft : '',
            sessionId: current.sessionId || '',
          };

          if (typeof MediaRecorder === 'undefined') {
            const error = new Error('unsupported');
            error.code = 'unsupported';
            throw error;
          }

          const chosen = pickMimeType();
          const options = { audioBitsPerSecond: 64_000 };
          if (chosen) options.mimeType = chosen;

          const rec = new MediaRecorder(media, options);
          recorder = rec;
          chunks = [];
          mimeType = rec.mimeType || chosen || 'audio/webm';

          rec.addEventListener('dataavailable', (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
          });
          rec.addEventListener('error', () => {
            if (state.phase === 'recording') {
              target = null;
              try {
                rec.stop();
              } catch {
                /* ignore */
              }
              releaseStream();
              setPhase('error', t('generic'));
            }
          });

          rec.start();
          startedAt = Date.now();
          state.source = source;
          setPhase('recording');
          clearMaxTimer();
          maxTimer = setTimeout(() => {
            maxTimer = 0;
            if (state.phase === 'recording') void stopRecording('timeout');
          }, MAX_RECORD_MS);
        } catch (error) {
          if (opId === myOp) {
            releaseStream();
            recorder = null;
            target = null;
            setPhase('error', micErrorMessage(error));
          }
        }
      }

      async function stopRecording() {
        if (state.phase === 'starting') {
          cancel();
          return;
        }
        if (state.phase !== 'recording') return;

        clearMaxTimer();
        const rec = recorder;
        const capturedChunks = chunks;
        const capturedMime = mimeType;
        const durationMs = Date.now() - startedAt;
        recorder = null;
        setPhase('transcribing');

        try {
          await stopRecorder(rec);
        } catch {
          /* ignore */
        }
        releaseStream();
        chunks = [];
        mimeType = '';

        if (durationMs < MIN_RECORD_MS || capturedChunks.length === 0) {
          target = null;
          setPhase('error', t('tooShort'));
          return;
        }

        const blob = new Blob(capturedChunks, { type: capturedMime || 'audio/webm' });
        const requestOp = opId;
        const controllerAbort = new AbortController();
        requestController = controllerAbort;
        let timedOut = false;
        requestTimer = setTimeout(() => {
          timedOut = true;
          try {
            controllerAbort.abort('timeout');
          } catch {
            /* ignore */
          }
        }, CLIENT_TRANSCRIBE_TIMEOUT_MS);
        try {
          const response = await fetch(buildTranscribeUrl(), {
            method: 'POST',
            headers: { 'Content-Type': blob.type || 'audio/webm' },
            body: blob,
            signal: controllerAbort.signal,
          });
          let data = null;
          try {
            data = await response.json();
          } catch {
            /* no JSON */
          }
          if (disposed || opId !== requestOp) return;
          if (!response.ok || !data || !data.ok) {
            throw new Error(data?.error || `El servidor local respondió ${response.status}.`);
          }
          const text = String(data.text || '').trim();
          if (!text) throw new Error(t('emptyText'));
          const inserted = insertTranscript(text);
          target = null;
          if (inserted) setPhase('idle');
          else setPhase('error', t('insertFailed'));
        } catch (error) {
          if (disposed || opId !== requestOp) return;
          target = null;
          if (error?.name === 'AbortError') {
            setPhase('error', timedOut ? t('transcribeTimeout') : t('generic'));
            return;
          }
          const message =
            error instanceof TypeError && /fetch/i.test(error.message || '')
              ? t('network')
              : error?.message || t('generic');
          setPhase('error', message);
        } finally {
          if (requestTimer) {
            clearTimeout(requestTimer);
            requestTimer = 0;
          }
          if (requestController === controllerAbort) requestController = null;
        }
      }

      function cancel() {
        opId += 1;
        clearAltgrTimer();
        clearMaxTimer();
        altgr.pressed = false;
        const rec = recorder;
        recorder = null;
        if (rec && rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            /* ignore */
          }
        }
        chunks = [];
        mimeType = '';
        target = null;
        releaseStream();
        if (state.phase !== 'idle') setPhase('idle');
      }

      function toggleClick() {
        if (state.phase === 'transcribing') {
          abortTranscription();
          return;
        }
        if (state.phase === 'recording') {
          void stopRecording();
          return;
        }
        if (state.phase === 'starting') {
          cancel();
          return;
        }
        void begin('click');
      }

      function dismissError() {
        if (state.phase === 'error') setPhase('idle');
      }

      function isAltGr(event) {
        return event.code === 'AltRight' || event.key === 'AltGraph' || event.key === 'AltRight';
      }

      function isPlainModifier(event) {
        return (
          ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'OS', 'AltRight'].includes(event.key) ||
          ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(event.code)
        );
      }

      function installListeners() {
        const onKeyDown = (event) => {
          if (isAltGr(event)) {
            if (event.repeat) return;
            if (state.phase !== 'idle' && state.phase !== 'error') return;
            if (!context) return;
            altgr.pressed = true;
            clearAltgrTimer();
            altgr.timer = setTimeout(() => {
              altgr.timer = 0;
              if (!altgr.pressed || disposed) return;
              if (state.phase === 'idle' || state.phase === 'error') void begin('hotkey');
            }, HOLD_DELAY_MS);
            return;
          }

          // Si AltGr va acompañado de otra tecla (p. ej. AltGr+2 para «@»),
          // es escritura normal: no grabamos ni bloqueamos la tecla.
          if (altgr.pressed && altgr.timer && !isPlainModifier(event)) {
            clearAltgrTimer();
            return;
          }

          if (event.key === 'Escape') {
            if (state.phase === 'transcribing') {
              event.preventDefault();
              event.stopPropagation();
              abortTranscription();
              return;
            }
            if (state.phase === 'recording' || state.phase === 'starting') {
              event.preventDefault();
              event.stopPropagation();
              cancel();
              return;
            }
          }

          if (state.phase === 'recording' && state.source === 'hotkey' && !isPlainModifier(event)) {
            event.preventDefault();
            event.stopPropagation();
          }
        };

        const onKeyUp = (event) => {
          if (isAltGr(event)) {
            altgr.pressed = false;
            clearAltgrTimer();
            if (state.phase === 'recording' && state.source === 'hotkey') {
              event.preventDefault();
              event.stopPropagation();
              void stopRecording();
            }
          }
        };

        const onBlur = () => {
          clearAltgrTimer();
          altgr.pressed = false;
          const source = state.source;
          if (state.phase === 'recording') {
            cancel();
            setPhase('error', t('cancelledFocus'));
          } else if (state.phase === 'starting') {
            cancel();
            if (source === 'hotkey') setPhase('error', t('holdAgain'));
          }
          // Si el primer diálogo de permiso del micrófono quita el foco,
          // se cancela el arranque: nunca se graba "solo" al volver.
        };

        const onVisibilityChange = () => {
          if (!document.hidden) return;
          altgr.pressed = false;
          clearAltgrTimer();
          const source = state.source;
          if (state.phase === 'recording') {
            cancel();
            setPhase('error', t('cancelledFocus'));
          } else if (state.phase === 'starting') {
            cancel();
            if (source === 'hotkey') setPhase('error', t('holdAgain'));
          }
        };

        window.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('keyup', onKeyUp, true);
        window.addEventListener('blur', onBlur);
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
          window.removeEventListener('keydown', onKeyDown, true);
          window.removeEventListener('keyup', onKeyUp, true);
          window.removeEventListener('blur', onBlur);
          document.removeEventListener('visibilitychange', onVisibilityChange);
        };
      }

      function dispose() {
        if (disposed) return;
        disposed = true;
        clearAltgrTimer();
        clearMaxTimer();
        clearRequest();
        altgr.pressed = false;
        const rec = recorder;
        recorder = null;
        if (rec && rec.state !== 'inactive') {
          try {
            rec.stop();
          } catch {
            /* ignore */
          }
        }
        chunks = [];
        target = null;
        releaseStream();
        context = null;
        listeners.clear();
        opId += 1;
      }

      return {
        getSnapshot: () => snapshot,
        subscribe(fn) {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        bindContext,
        unbindContext,
        toggleClick,
        dismissError,
        refreshHealth,
        installListeners,
        dispose,
      };
    }

    function useSnapshot(controller) {
      const [snap, setSnap] = React.useState(controller.getSnapshot());
      React.useEffect(() => {
        const off = controller.subscribe(() => setSnap(controller.getSnapshot()));
        setSnap(controller.getSnapshot());
        return off;
      }, [controller]);
      return snap;
    }

    class SafeBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { failed: false };
      }
      static getDerivedStateFromError() {
        return { failed: true };
      }
      componentDidCatch(error) {
        try {
          console.warn('[dsh-altgr-voice] slot error', error);
        } catch {
          /* ignore */
        }
      }
      render() {
        return this.state.failed ? null : this.props.children;
      }
    }

    function micLabel(snap, t) {
      if (snap.phase === 'recording') {
        return snap.source === 'click' ? t('micRecordingClick') : t('micRecording');
      }
      if (snap.phase === 'starting') return t('micStarting');
      if (snap.phase === 'transcribing') return t('micTranscribing');
      if (snap.phase === 'error') return t('errorPrefix') + (snap.error || '');
      return t('micIdle');
    }

    function MicButton(props) {
      const { controller, t } = props;
      const snap = useSnapshot(controller);
      const draft = props.useInput(selectDraft);

      React.useEffect(() => {
        controller.bindContext({
          draft,
          inputActions: props.inputActions,
          sessionId: props.sessionId,
        });
      }, [controller, draft, props.inputActions, props.sessionId]);

      React.useEffect(
        () => () => controller.unbindContext(props.sessionId, props.inputActions),
        [controller, props.inputActions, props.sessionId],
      );

      const label = micLabel(snap, t);
      const phase = snap.phase;

      const button = h(
        'button',
        {
          type: 'button',
          className: 'dav-mic',
          'data-phase': phase,
          'data-dsh-altgr-voice': 'mic',
          title: label,
          'aria-label': label,
          'aria-pressed': phase === 'recording' ? 'true' : 'false',
          'aria-keyshortcuts': 'AltGraph',
          'aria-busy': phase === 'starting' || phase === 'transcribing' ? 'true' : undefined,
          onMouseDown: (event) => {
            if (event.button === 0) event.preventDefault();
          },
          onClick: () => controller.toggleClick(),
        },
        h(
          'svg',
          {
            viewBox: '0 0 24 24',
            width: 18,
            height: 18,
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': 'true',
            focusable: 'false',
          },
          h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }),
          h('path', { d: 'M5 11a7 7 0 0 0 14 0' }),
          h('path', { d: 'M12 18v3' }),
          h('path', { d: 'M8.5 21h7' }),
        ),
      );

      return h(React.Fragment, null, h('style', { key: 'dav-style' }, CSS), button);
    }

    function statusText(snap, t) {
      if (snap.phase === 'starting') return t('statusPreparing');
      if (snap.phase === 'recording') {
        return snap.source === 'click' ? t('statusRecordingClick') : t('statusRecording');
      }
      if (snap.phase === 'transcribing') return t('statusTranscribing');
      if (snap.phase === 'error') return t('errorPrefix') + (snap.error || '');
      return '';
    }

    function StatusDock(props) {
      const { controller, t } = props;
      const snap = useSnapshot(controller);
      const error = snap.phase === 'error';
      const visible = snap.phase !== 'idle';
      const text = visible ? statusText(snap, t) : '';
      return h(
        React.Fragment,
        null,
        h('style', { key: 'dav-style' }, CSS),
        // Live regions persistentes: sobreviven a idle y anuncian cada cambio
        // de estado aunque el lector de pantalla no detecte un nodo nuevo.
        h(
          'span',
          {
            className: 'dav-sr-only',
            role: 'status',
            'aria-live': 'polite',
            'aria-atomic': 'true',
            'data-dsh-altgr-voice': 'live',
          },
          error ? '' : text,
        ),
        h(
          'span',
          { className: 'dav-sr-only', role: 'alert', 'aria-live': 'assertive', 'aria-atomic': 'true' },
          error ? text : '',
        ),
        visible
          ? h(
              'div',
              { className: 'dav-dock-wrap' },
              h(
                'div',
                {
                  className: 'dav-dock',
                  'data-phase': snap.phase,
                  'data-dsh-altgr-voice': 'status',
                },
                snap.phase === 'recording'
                  ? h('span', { className: 'dav-dock-dot', 'aria-hidden': 'true' })
                  : null,
                snap.phase === 'starting' || snap.phase === 'transcribing'
                  ? h('span', { className: 'dav-dock-spinner', 'aria-hidden': 'true' })
                  : null,
                h('span', { className: 'dav-dock-text' }, text),
                error
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'dav-dock-close',
                        title: t('dismiss'),
                        'aria-label': t('dismiss'),
                        onMouseDown: (event) => {
                          if (event.button === 0) event.preventDefault();
                        },
                        onClick: (event) => {
                          const hadFocus =
                            typeof document !== 'undefined' && document.activeElement === event.currentTarget;
                          controller.dismissError();
                          if (hadFocus) {
                            try {
                              const mic = document.querySelector('[data-dsh-altgr-voice="mic"]');
                              if (mic && typeof mic.focus === 'function') mic.focus();
                            } catch {
                              /* ignore */
                            }
                          }
                        },
                      },
                      '×',
                    )
                  : null,
              ),
            )
          : null,
      );
    }

    function credentialSourceLabel(source, t) {
      if (source === 'file') return t('settingsKeySourceFile');
      if (source === 'env') return t('settingsKeySourceEnv');
      if (source === 'dotenv' || source === 'dot-env') return t('settingsKeySourceDotenv');
      return '';
    }

    function PluginSettingsPage(props) {
      const { t } = props;
      const [loading, setLoading] = React.useState(true);
      const [loadError, setLoadError] = React.useState('');
      const [data, setData] = React.useState(null);
      const [prefs, setPrefs] = React.useState({ language: '', model: 'whisper-large-v3-turbo', prompt: '' });
      const [keyInput, setKeyInput] = React.useState('');
      const [keyBusy, setKeyBusy] = React.useState(false);
      const [keyMessage, setKeyMessage] = React.useState({ kind: '', text: '' });
      const [prefsMessage, setPrefsMessage] = React.useState({ kind: '', text: '' });

      const applyData = (next) => {
        setData(next);
        const config = next.config || {};
        const local = readLocalPrefs();
        setPrefs({
          language:
            typeof local.language === 'string'
              ? local.language
              : typeof config.language === 'string'
                ? config.language
                : '',
          model:
            typeof local.model === 'string'
              ? local.model
              : config.model || 'whisper-large-v3-turbo',
          prompt:
            typeof local.prompt === 'string'
              ? local.prompt
              : typeof config.prompt === 'string'
                ? config.prompt
                : '',
        });
      };

      const loadSettings = async () => {
        setLoading(true);
        setLoadError('');
        try {
          const next = await settingsRequest('/settings');
          applyData(next);
        } catch (error) {
          setLoadError(error?.message || String(error));
        } finally {
          setLoading(false);
        }
      };

      React.useEffect(() => {
        let alive = true;
        setLoading(true);
        settingsRequest('/settings')
          .then((next) => {
            if (alive) applyData(next);
          })
          .catch((error) => {
            if (alive) setLoadError(error?.message || String(error));
          })
          .finally(() => {
            if (alive) setLoading(false);
          });
        return () => {
          alive = false;
        };
      }, []);

      const updatePrefs = (patch) => {
        setPrefs((previous) => ({ ...previous, ...patch }));
        setPrefsMessage({ kind: '', text: '' });
      };

      const saveKey = async () => {
        const value = keyInput.trim();
        if (!value) {
          setKeyMessage({ kind: 'error', text: t('settingsKeyEmpty') });
          return;
        }
        setKeyBusy(true);
        setKeyMessage({ kind: '', text: '' });
        try {
          const result = await settingsRequest('/settings/key', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey: value }),
          });
          setData((previous) => (previous ? { ...previous, credential: result.credential } : previous));
          setKeyInput('');
          setKeyMessage({ kind: 'ok', text: t('settingsKeySaved') });
        } catch (error) {
          setKeyMessage({ kind: 'error', text: error?.message || String(error) });
        } finally {
          setKeyBusy(false);
        }
      };

      const removeKey = async () => {
        const confirmed =
          typeof window === 'undefined' || typeof window.confirm !== 'function'
            ? true
            : window.confirm(t('settingsKeyRemoveConfirm'));
        if (!confirmed) return;
        setKeyBusy(true);
        setKeyMessage({ kind: '', text: '' });
        try {
          const result = await settingsRequest('/settings/key', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey: '' }),
          });
          setData((previous) => (previous ? { ...previous, credential: result.credential } : previous));
          const stillConfigured = Boolean(result.credential?.configured);
          setKeyMessage({
            kind: stillConfigured ? '' : 'ok',
            text: stillConfigured ? t('settingsKeyStillConfigured') : t('settingsKeyRemoved'),
          });
        } catch (error) {
          setKeyMessage({ kind: 'error', text: error?.message || String(error) });
        } finally {
          setKeyBusy(false);
        }
      };

      const savePrefs = () => {
        const ok = writeLocalPrefs({
          language: typeof prefs.language === 'string' ? prefs.language : '',
          model: prefs.model === 'whisper-large-v3' ? 'whisper-large-v3' : 'whisper-large-v3-turbo',
          prompt: String(prefs.prompt || '').slice(0, 500),
        });
        setPrefsMessage(
          ok
            ? { kind: 'ok', text: t('settingsPrefsSaved') }
            : { kind: 'error', text: t('settingsStorageError') },
        );
      };

      const resetPrefs = () => {
        const ok = clearLocalPrefs();
        const config = data?.config || {};
        setPrefs({
          language: typeof config.language === 'string' ? config.language : '',
          model: config.model || 'whisper-large-v3-turbo',
          prompt: typeof config.prompt === 'string' ? config.prompt : '',
        });
        setPrefsMessage(
          ok
            ? { kind: 'ok', text: t('settingsPrefsResetDone') }
            : { kind: 'error', text: t('settingsStorageError') },
        );
      };

      const messageNode = (message) =>
        message.text
          ? h(
              'p',
              {
                className: 'dav-set-msg',
                'data-kind': message.kind,
                role: message.kind === 'error' ? 'alert' : 'status',
              },
              message.text,
            )
          : null;

      if (loading) {
        return h(
          React.Fragment,
          null,
          h('style', { key: 'dav-style' }, CSS),
          h(
            'div',
            { className: 'dav-set' },
            h('p', { className: 'dav-set-loading', role: 'status' }, t('settingsLoading')),
          ),
        );
      }

      if (!data) {
        return h(
          React.Fragment,
          null,
          h('style', { key: 'dav-style' }, CSS),
          h(
            'div',
            { className: 'dav-set' },
            h(
              'p',
              { className: 'dav-set-msg', 'data-kind': 'error', role: 'alert' },
              t('settingsLoadError') + (loadError || ''),
            ),
            h(
              'div',
              { className: 'dav-set-retry-row' },
              h(
                'button',
                { type: 'button', className: 'dav-set-btn', onClick: () => void loadSettings() },
                t('settingsRetry'),
              ),
            ),
          ),
        );
      }

      const config = data.config || {};
      const credential = data.credential || {};
      const maxPrompt = data.limits?.maxPromptChars || 500;
      const sourceLabel = credentialSourceLabel(credential.source, t);
      const credentialMeta = [
        sourceLabel,
        credential.masked ? t('settingsKeyMasked') + credential.masked : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const languageOptions = [
        { value: '', label: t('settingsLanguageAuto') },
        { value: 'es', label: t('settingsLanguageEs') },
        { value: 'en', label: t('settingsLanguageEn') },
      ];
      if (!languageOptions.some((option) => option.value === prefs.language)) {
        languageOptions.push({ value: prefs.language, label: prefs.language || 'auto' });
      }

      const modelOptions = [
        { value: 'whisper-large-v3-turbo', label: t('settingsModelTurbo') },
        { value: 'whisper-large-v3', label: t('settingsModelLarge') },
      ];
      if (!modelOptions.some((option) => option.value === prefs.model)) {
        modelOptions.push({ value: prefs.model, label: prefs.model });
      }

      return h(
        React.Fragment,
        null,
        h('style', { key: 'dav-style' }, CSS),
        h(
          'div',
          { className: 'dav-set' },
          h(
            'p',
            { className: 'dav-set-usage' },
            h('strong', null, t('settingsUsageTitle') + ': '),
            t('settingsUsage'),
          ),
          h(
            'form',
            {
              className: 'dav-set-card',
              onSubmit: (event) => {
                event.preventDefault();
                void saveKey();
              },
            },
            h(
              'div',
              { className: 'dav-set-head' },
              h('h3', { className: 'dav-set-title' }, t('settingsKeyTitle')),
              h(
                'span',
                { className: 'dav-set-badge', 'data-kind': credential.configured ? 'ok' : 'missing' },
                credential.configured ? t('settingsKeyConfigured') : t('settingsKeyMissing'),
              ),
            ),
            h('p', { className: 'dav-set-desc' }, t('settingsKeyHelp')),
            h(
              'p',
              { className: 'dav-set-meta' },
              t('settingsKeyRef') + (credential.ref || config.apiKeyEnv || 'GROQ_API_KEY'),
              credentialMeta ? ' · ' + credentialMeta : '',
            ),
            h(
              'div',
              { className: 'dav-set-field' },
              h('label', { className: 'dav-set-label', htmlFor: 'dav-set-key' }, t('settingsKeyTitle')),
              h('input', {
                id: 'dav-set-key',
                className: 'dav-set-input',
                type: 'password',
                value: keyInput,
                placeholder: t('settingsKeyPlaceholder'),
                autoComplete: 'off',
                autoCapitalize: 'off',
                spellCheck: false,
                disabled: keyBusy,
                onChange: (event) => {
                  setKeyInput(event.target.value);
                  setKeyMessage({ kind: '', text: '' });
                },
              }),
            ),
            h(
              'div',
              { className: 'dav-set-row' },
              h(
                'button',
                { type: 'submit', className: 'dav-set-btn dav-set-btn-primary', disabled: keyBusy },
                keyBusy ? t('settingsKeySaving') : t('settingsKeySave'),
              ),
              credential.configured
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dav-set-btn dav-set-btn-danger',
                      disabled: keyBusy,
                      onClick: () => void removeKey(),
                    },
                    keyBusy ? t('settingsKeyRemoving') : t('settingsKeyRemove'),
                  )
                : null,
              h(
                'a',
                {
                  className: 'dav-set-link',
                  href: 'https://console.groq.com/keys',
                  target: '_blank',
                  rel: 'noreferrer',
                },
                t('settingsKeyLink'),
              ),
            ),
            h('p', { className: 'dav-set-desc' }, t('settingsKeyLinkHint')),
            messageNode(keyMessage),
          ),
          h(
            'form',
            {
              className: 'dav-set-card',
              onSubmit: (event) => {
                event.preventDefault();
                savePrefs();
              },
            },
            h('h3', { className: 'dav-set-title' }, t('settingsPrefsTitle')),
            h('p', { className: 'dav-set-desc' }, t('settingsPrefsHelp')),
            h(
              'div',
              { className: 'dav-set-row' },
              h(
                'div',
                { className: 'dav-set-field dav-set-grow' },
                h('label', { className: 'dav-set-label', htmlFor: 'dav-set-language' }, t('settingsLanguage')),
                h(
                  'select',
                  {
                    id: 'dav-set-language',
                    className: 'dav-set-select',
                    value: prefs.language,
                    onChange: (event) => updatePrefs({ language: event.target.value }),
                  },
                  languageOptions.map((option) =>
                    h('option', { key: option.value || 'auto', value: option.value }, option.label),
                  ),
                ),
              ),
              h(
                'div',
                { className: 'dav-set-field dav-set-grow' },
                h('label', { className: 'dav-set-label', htmlFor: 'dav-set-model' }, t('settingsModel')),
                h(
                  'select',
                  {
                    id: 'dav-set-model',
                    className: 'dav-set-select',
                    value: prefs.model,
                    onChange: (event) => updatePrefs({ model: event.target.value }),
                  },
                  modelOptions.map((option) =>
                    h('option', { key: option.value, value: option.value }, option.label),
                  ),
                ),
              ),
            ),
            h(
              'div',
              { className: 'dav-set-field' },
              h('label', { className: 'dav-set-label', htmlFor: 'dav-set-prompt' }, t('settingsPrompt')),
              h('textarea', {
                id: 'dav-set-prompt',
                className: 'dav-set-textarea',
                rows: 2,
                maxLength: maxPrompt,
                value: prefs.prompt,
                placeholder: t('settingsPromptPlaceholder'),
                spellCheck: false,
                onChange: (event) => updatePrefs({ prompt: event.target.value }),
              }),
            ),
            h(
              'p',
              { className: 'dav-set-desc' },
              t('settingsPromptHelp') + ' (' + String(prefs.prompt.length) + '/' + String(maxPrompt) + ')',
            ),
            h(
              'div',
              { className: 'dav-set-row' },
              h(
                'button',
                { type: 'submit', className: 'dav-set-btn dav-set-btn-primary' },
                t('settingsSavePrefs'),
              ),
              h(
                'button',
                { type: 'button', className: 'dav-set-btn', onClick: resetPrefs },
                t('settingsPrefsReset'),
              ),
            ),
            messageNode(prefsMessage),
          ),
        ),
      );
    }

    function apply(ctx) {
      const offLocale = [];
      const addLocale = (locale, dictionary) => {
        try {
          const off = ctx.locale.register(NS, locale, dictionary);
          if (typeof off === 'function') offLocale.push(off);
        } catch {
          /* locale already registered by a previous instance */
        }
      };
      try {
        addLocale('en', EN);
        addLocale('es', ES);
        ctx.effect(
          () => () => {
            for (const off of offLocale.splice(0)) {
              try {
                off();
              } catch {
                /* ignore */
              }
            }
          },
          'dsh-altgr-voice: locales',
        );
      } catch {
        /* continue; t() below will fall back to the key */
      }

      let t;
      try {
        t = ctx.locale.bind(NS);
      } catch {
        t = (key) => key;
      }

      const controller = createController(t);

      ctx.effect(() => {
        const offListeners = controller.installListeners();
        void controller.refreshHealth();
        return () => {
          try {
            offListeners();
          } catch {
            /* ignore */
          }
          controller.dispose();
        };
      }, 'dsh-altgr-voice: listeners');

      ctx.effect(() => {
        const offMic = ctx.slots.inject('conversation.input.right', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.right',
              id: 'dsh-altgr-voice',
              order: 7,
              label: () => t('title'),
            },
            (props) =>
              h(SafeBoundary, { section: 'composer' }, h(MicButton, { ...props, controller, t })),
          ),
        );
        const offDock = ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'dsh-altgr-voice-status',
              order: 2,
              label: () => t('title'),
            },
            (props) => h(SafeBoundary, { section: 'status' }, h(StatusDock, { ...props, controller, t })),
          ),
        );
        const offSettings = ctx.slots.inject('plugins.row.config', () =>
          ctx.slots.register(
            {
              name: 'plugins.row.config',
              key: ROW_CONFIG_KEY,
            },
            (props) =>
              props.view === 'summary'
                ? t('settingsSummary')
                : h(
                    SafeBoundary,
                    { section: 'settings' },
                    h(PluginSettingsPage, { ...props, t }),
                  ),
          ),
        );
        return () => {
          try {
            if (typeof offMic === 'function') offMic();
          } catch {
            /* ignore */
          }
          try {
            if (typeof offDock === 'function') offDock();
          } catch {
            /* ignore */
          }
          try {
            if (typeof offSettings === 'function') offSettings();
          } catch {
            /* ignore */
          }
        };
      }, 'dsh-altgr-voice: composer and settings slots');
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
