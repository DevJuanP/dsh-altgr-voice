# Cómo se implementó el dictado con AltGr (y cómo replicarlo)

Esta guía explica la implementación real del plugin local
`dsh-altgr-voice`, probado en **DeepSeek Harness 0.3.0-rc.4** de
escritorio en Windows. Sirve para reconstruirlo en otra instalación de DSH o
para llevarte la arquitectura a otro Harness que no sea DSH (al final hay una
sección dedicada a eso).

El objetivo era concreto:

1. Mantener pulsado **AltGr** dentro de DSH y dictar en el compositor.
2. Ver en lo gráfico un **micrófono que se pinta** mientras se graba.
3. **Sin levantar un servidor aparte**: que todo viva dentro de DSH.
4. Que el texto se inserte en el borrador (con undo normal del editor), no que
   se envíe solo.

La documentación de uso diario está en [README.md](README.md). Esta guía es la
de implementación.

---

## 1. Arquitectura en una vista

```text
┌──────────────────────────── DSH (mismo proceso, misma ventana) ────────────────────────────┐
│                                                                                              │
│  Cliente (webview de DSH)                         Host del plugin                           │
│  ─────────────────────────                        ────────────────                          │
│  client.js                                         index.js                                  │
│   • botón de micrófono en                            • registra 2 rutas en el                 │
│     conversation.input.right                           webServer que DSH ya usa               │
│   • escucha AltGr en la ventana                      • resuelve GROQ_API_KEY desde            │
│   • MediaRecorder → Blob audio/webm                     ctx.credentials                      │
│   • POST /dsh-altgr-voice/transcribe  ───────────►   routes.js + groq.js                      │
│   • recibe {text}                                     • valida origen, método, MIME           │
│   • inputActions.captureInsertion()                   • POST multipart a Groq                 │
│     + insertText()                                                              │            │
│                                                                                  ▼            │
└──────────────────────────────────────────────────────────────────  api.groq.com/openai/v1 ──┘
                                                                /audio/transcriptions
```

Lo importante:

- **No hay proceso ni puerto extra.** El Host registra sus rutas en el servidor
  web que DSH ya tiene abierto; por eso el cliente puede usar `fetch` relativo
  (`/dsh-altgr-voice/...`) con la misma sesión/origen que la página.
- **La API key no está en el cliente.** Se resuelve en el Host, por petición,
  desde las credenciales de DSH. El webview nunca ve el valor.
- **El cliente solo pega texto en el borrador.** No llama al modelo ni cambia
  el agente; usa las mismas `InputActions` públicas que usa el compositor.
- **El cliente es un módulo de cliente de DSH** (`window.__ModuleLoader__.load`)
  y el Host es un plugin Cordis normal. Ambos viven en el mismo bundle local.

Versiones de referencia:

| Componente | Valor usado |
|---|---|
| DSH | 0.3.0-rc.4, perfil `desktop`, Windows |
| Node del Host | Node 24 embebido en el Electron de DSH |
| Modelo | `whisper-large-v3-turbo` de Groq |
| Bundle | `dsh-altgr-voice` 1.1.0, enlace local (`link:`) y publicado en GitHub |
| Entry id en runtime | `include:dsh-altgr-voice` |

---

## 2. Archivos y responsabilidades

Todo el plugin está en esta carpeta:

| Archivo | Responsabilidad |
|---|---|
| `package.json` | Manifiesto de bundle + cliente; exports e icono/locales |
| `cordis.patch.yml` | Inserta la fila `dsh-altgr-voice` y su configuración |
| `index.js` | Host: `inject`, defaults, resolución de la key, registro de rutas |
| `routes.js` | Handlers `/health` y `/transcribe`, overrides de preferencias, lectura del cuerpo, guard de origen |
| `settings.js` | Handlers `/settings` y `/settings/key`: estado de la credencial y guardar/quitar la key |
| `groq.js` | Cliente multipart de Groq, timeout, normalización de errores |
| `client.js` | Todo el cliente: atajo, grabación, UI, estados, ajustes, preferencias e inserción |
| `icon.svg` | Icono 36×36 del plugin para el gestor de plugins |
| `locale/en.json`, `locale/es.json` | Título y descripción del plugin |
| `index.json` | Índice de plugin en formato 1 (para Discover y para el índice de GitHub Pages) |
| `index.html` | Página estática que sirve el índice en GitHub Pages |
| `README.md` | Uso, instalación pública y configuración |
| `IMPLEMENTACION.md` | Este documento |
| `LICENSE` | Licencia MIT |

No hay dependencias npm. Se usan APIs globales de Node (`fetch`, `FormData`,
`Blob`, `AbortController`) y del navegador (`MediaRecorder`,
`navigator.mediaDevices`, `fetch`).

---

## 3. Manifiesto y arranque del bundle

### 3.1 `package.json`

Lo esencial:

```json
{
  "name": "dsh-altgr-voice",
  "version": "1.1.0",
  "type": "module",
  "engines": { "dsh": "^0.3.0-rc.4" },
  "exports": {
    ".": "./index.js",
    "./client": "./client.js",
    "./locale/*.json": "./locale/*.json",
    "./icon": "./icon.svg"
  },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "immediately": true,
      "inject": [
        "@deepseek-ai/dsh-client-ui-conversation",
        "@deepseek-ai/dsh-client-ui-slots",
        "@deepseek-ai/dsh-client-locale"
      ]
    }
  }
}
```

Notas:

- `engines.dsh` es el rango contra el que el gestor comprueba compatibilidad.
- El cliente se declara en `dsh.client`; el Host se resuelve con el export
  `"."` → `index.js`.
- `files` incluye todo lo que debe viajar si empaquetas el plugin (en este
  perfil es un enlace local a la carpeta, así que siempre está completo).
- El icono y los locales no se importan desde JavaScript: el gestor los lee por
  los exports `./icon` y `./locale/*.json`.

### 3.2 `cordis.patch.yml`

```yaml
- insert:
    - id: dsh-altgr-voice
      name: 'dsh-altgr-voice'
      config:
        language: es
        model: whisper-large-v3-turbo
        prompt: 'DeepSeek Harness, Groq, Warp, Cibertec, DAM II.'
        apiKeyEnv: GROQ_API_KEY
```

`config` llega como segundo argumento de `apply(ctx, config)` en el Host. En
`index.js` se fusiona con `DEFAULTS` para que nunca falte `apiBase`, etc. No se
declaró schema de configuración para minimizar dependencias; por eso
`Config.listConfigs` puede mostrar el estado `absent` aunque la fila exista y
la configuración funcione. Si quieres una UI de ajustes, añade un schema de
Schemastery y declara el paquete como peer dependency; no hizo falta para este
plugin.

### 3.3 Instalación en el perfil

En este DSH se hizo con el gestor de plugins (no editando a mano el paquete del
perfil):

```text
plugin_manager action=install_bundle target="<ruta-absoluta-a-tu-copia-de-dsh-altgr-voice>"
```

Resultado esperado: el bundle queda en `dsh.profile.bundles` como
`dsh-altgr-voice`, con dependencia `link:` apuntando a la carpeta, y la
fila `include:dsh-altgr-voice` aparece en `list_plugins`.

Después de **editar archivos del bundle** ya instalado hay que recomponer:

```text
plugin_manager action=set_plugin target="include:dsh-altgr-voice" enabled=true
```

En este DSH, `install_bundle` con un spec ya instalado no recarga; `set_plugin`
sobre la fila sí. En Plugins de la interfaz, desactivar y reactivar cumple la
misma función. Si el módulo de cliente no llega a la página, recarga la ventana
de DSH.

Para evitar dos micrófonos y el atajo `Alt` viejo, se desactivó el plugin
anterior:

```text
plugin_manager action=set_bundle target="@goodandready/dsh-voice" enabled=false
```

En otro DSH puedes hacerlo desde **Plugins** o con el `plugin_manager`
equivalente. No lo desinstales si quieres poder volver a activarlo; basta con
desactivarlo.

---

## 4. Host: rutas dentro del DSH existente

### 4.1 `index.js`

```js
export const name = 'dsh-altgr-voice';
export const inject = ['webServer', 'credentials'];

const DEFAULTS = {
  language: 'es',
  model: 'whisper-large-v3-turbo',
  prompt: 'DeepSeek Harness, Groq, Warp, Cibertec, DAM II.',
  apiKeyEnv: 'GROQ_API_KEY',
  apiBase: 'https://api.groq.com/openai/v1',
};

export function apply(ctx, rawConfig = {}) {
  const config = { ...DEFAULTS, ...(rawConfig || {}) };
  // ...
  ctx.effect(
    () => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-altgr-voice/health',
      handler: handlers.health,
    }),
    'dsh-altgr-voice: health route',
  );
  ctx.effect(
    () => ctx.webServer.register({
      kind: 'exact',
      path: '/dsh-altgr-voice/transcribe',
      handler: handlers.transcribe,
    }),
    'dsh-altgr-voice: transcribe route',
  );
}
```

Tres decisiones que importan:

1. **`inject = ['webServer', 'credentials']`**: el plugin no arranca hasta que
   ambos servicios están disponibles.
2. **`ctx.effect(() => ctx.webServer.register(...), etiqueta)`**: al descargar
   el plugin, Cordis ejecuta el disposer y las rutas desaparecen; no quedan
   handlers huérfanos tras HMR.
3. **`kind: 'exact'`**: rutas exactas, sin comodines ni interceptar el resto
   del servidor.

### 4.2 Resolver `GROQ_API_KEY`

```js
const apiKeyEnv = String(config.apiKeyEnv || 'GROQ_API_KEY').trim();

async function resolveKey() {
  const hit = await ctx.credentials.resolve(apiKeyEnv);
  const value = typeof hit === 'string' ? hit : hit?.value;
  if (value && String(value).trim()) return String(value).trim();
  return process.env[apiKeyEnv] || '';
}
```

`ctx.credentials.resolve` devuelve `{ value, source }` o `undefined`.
`credentialRef()` del paquete `@deepseek-ai/dsh-credentials` solo valida y
marca el nombre en tipos; en runtime el servicio lo busca como string. **Por
eso no importamos ese paquete en el bundle** (ver lección 10.1).

La credencial se añadió al archivo de credenciales del perfil
(`%USERPROFILE%\.dsh\.credentials.yaml`):

```yaml
refs:
  GROQ_API_KEY: "gsk_…"   # valor real solo en tu archivo local
```

El store local de DSH recarga el archivo automáticamente. Alternativa: definir
`GROQ_API_KEY` en el entorno del proceso de DSH si no hay store montado. El
valor nunca se registra en logs ni se devuelve al cliente: `/health` solo
devuelve `hasKey: true/false`.

### 4.3 Rutas

#### `GET /dsh-altgr-voice/health`

Respuesta:

```json
{ "ok": true, "hasKey": true, "model": "whisper-large-v3-turbo", "language": "es" }
```

El cliente lo llama al cargar y antes de intentar grabar si aún no sabe si hay
key. Si `hasKey` es `false`, muestra un error claro sin abrir el micrófono.

#### `POST /dsh-altgr-voice/transcribe`

- Cuerpo: binario, `Content-Type: audio/*` (el cliente manda
  `audio/webm;codecs=opus`; se acepta también `wav`, `ogg`, `mp4`...).
- Tamaño máximo del cuerpo: 25 MiB (`MAX_AUDIO_BYTES`), el máximo del plan
  gratuito de Groq.
- Query opcional: `?language=es`; si no se pasa, usa `config.language`. Vacío
  o inválido = autodetectar.
- Éxito:

```json
{ "ok": true, "text": "…", "model": "…", "language": "es",
  "elapsedMs": 534, "totalMs": 537, "requestId": "…" }
```

- Error: `{ "ok": false, "code": "…", "error": "mensaje legible" }` con
  status 400/401/413/415/429/500/502 según el caso.

El guard de origen (`isTrustedRequest`) acepta solo:

- peticiones sin `Origin` cuyo socket sea loopback (`127.0.0.1`, `::1`,
  `::ffff:127.0.0.1`) o sin dirección (tests), o
- un `Origin` HTTP(S) cuyo `host` coincida con la cabecera `Host`.

Además rechaza `Sec-Fetch-Site` que no sea `same-origin` o `none`. Así una web
de terceros abierta en el navegador no puede usar la clave del Host por
`fetch`. El cliente de DSH llama desde la misma origin, por lo que pasa sin
configuración extra.

### 4.4 `groq.js`

Request multipart a:

```text
POST https://api.groq.com/openai/v1/audio/transcriptions
Authorization: Bearer <GROQ_API_KEY>
file=@audio.webm;type=audio/webm
model=whisper-large-v3-turbo
response_format=json
temperature=0
language=es
prompt=DeepSeek Harness, Groq, Warp, Cibertec, DAM II.
```

- `FormData` + `Blob` nativos; no hace falta SDK de Groq.
- `AbortController` con **120 s** que cubre **fetch + lectura de `response.text()`**.
  Hubo un bug inicial en el que se limpiaba el timeout al recibir cabeceras:
  si Groq se colgaba enviando el cuerpo, la UI podía quedarse en
  «Transcribiendo…» indefinidamente. El `try/finally` ahora limpia el timer
  solo al terminar de leer el cuerpo.
- `GroqError` lleva `status`, `code`, `requestId`; `routes.js` añade ayudas
  para 401 («revisa GROQ_API_KEY») y 429 («límite de Groq»).
- `normalizeMimeType` quita parámetros (`audio/webm;codecs=opus` →
  `audio/webm`) para elegir extensión (`audio.webm`).

---

## 5. Cliente: el módulo que pinta el micrófono y atiende AltGr

### 5.1 Formato del módulo

`client.js` se registra con el ModuleLoader de DSH:

```js
window.__ModuleLoader__.load({
  id: 'dsh-altgr-voice',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    // ...
    return { inject: ['slots', 'locale'], apply(ctx) { /* ... */ } };
  },
});
```

No importa paquetes de DSH en el cliente; solo `react` vía `require`. El
bundle declara en `package.json` las dependencias de cliente que necesita
(`ui-conversation`, `ui-slots`, `locale`).

### 5.2 Slots

Se registran dos entradas, ambas con `ctx.slots.inject(...)` para que el slot
se cree cuando exista y se destruya correctamente:

| Slot | id | order | Qué pinta |
|---|---|---|---|
| `conversation.input.right` | `dsh-altgr-voice` | 7 | Botón de micrófono en la barra del compositor, antes del modelo/enviar |
| `conversation.composer.dock` | `dsh-altgr-voice-status` | 2 | Píldora de estado debajo del compositor, solo cuando hay algo que contar |

El registro del micrófono:

```js
ctx.slots.inject('conversation.input.right', () =>
  ctx.slots.register(
    { name: 'conversation.input.right', id: 'dsh-altgr-voice', order: 7, label: () => t('title') },
    (props) => h(SafeBoundary, {}, h(MicButton, { ...props, controller, t })),
  ),
);
```

`SafeBoundary` es un error boundary local para que un fallo del plugin no rompa
el slot del compositor. `label` es una función que lee `t('title')` en el
momento; así sigue al cambio de idioma sin volver a registrar.

### 5.3 Datos que da el slot

`MicButton` usa las props estándar del slot:

```js
const draft = props.useInput((s) => s.draft);
const { inputActions, sessionId } = props;
```

- `useInput` es el hook selector sobre el estado de entrada de la sesión. Se
  usa el selector `s => s.draft` para re-renderizar solo cuando cambia el
  texto.
- `inputActions` es estable y ofrece, entre otras:
  `captureInsertion() : TokenSpan`, `insertText(text, span) : boolean`,
  `setDraft`, `persistDraft`, `submit`...
- No se usa `props.input` (no está en el contrato publicado) ni se asume que
  `inputActions` tenga `focus()`; de hecho **no lo tiene**.

`TokenSpan` real (de `contract/draft-editor.ts`):

```ts
interface TokenSpan { readonly start: number; readonly end: number; readonly draftRev: number }
```

`start` es el offset en el `draft` plano; por eso lo usamos para decidir si
anteceder un espacio.

### 5.4 Vinculación con la sesión y limpieza

El controlador es **uno por página/plugin**, compartido por todas las sesiones;
el texto y el micrófono se vinculan a la sesión activa:

```js
React.useEffect(() => {
  controller.bindContext({ draft, inputActions: props.inputActions, sessionId: props.sessionId });
}, [controller, draft, props.inputActions, props.sessionId]);

React.useEffect(
  () => () => controller.unbindContext(props.sessionId, props.inputActions),
  [controller, props.inputActions, props.sessionId],
);
```

- El primer efecto actualiza el borrador en cada cambio (sin cleanup, para no
  desvincular en cada tecla).
- El segundo se ejecuta solo al montar/desmontar la sesión (o si cambian
  `inputActions`/`sessionId`). Su cleanup **cancela** grabación/transcripción
  en curso y limpia el estado; si no, al cambiar de sesión el texto podría
  intentar ir a la sesión anterior.
- `bindContext` también detecta un `sessionId` distinto y hace el reset.
- `opId` y las guardas de fase evitan dobles inicios y resultados de
  operaciones canceladas.

### 5.5 AltGr: por qué un umbral de ~260 ms

AltGr es una tecla modificadora que en teclados español/inglés internacional se
usa para `@`, `#`, `[`, `]`, `|`, `\`, etc. Un hotkey de "mantener AltGr"
ingenua rompería esos caracteres. La solución:

1. En `keydown` de AltGr (`event.code === 'AltRight'` o
   `event.key === 'AltGraph'`, ignorando `event.repeat`) se arma un
   temporizador de **260 ms**. No se llama a `preventDefault()` todavía.
2. Si antes de vencer llega `keydown` de otra tecla no modificadora
   (`AltGr+2`), se cancela el temporizador y **la tecla se deja pasar normal**.
3. Si el temporizador vence, se inicia la grabación en modo `hotkey`. Mientras
   se graba, cualquier tecla no modificadora se bloquea con
   `preventDefault() + stopPropagation()` para no escribir en el borrador.
4. `keyup` de AltGr detiene la grabación (si el origen era `hotkey`).
5. Se ignoran `repeat`; si el foco se pierde o la página se oculta, se cancela
   y se avisa.
6. `Escape` cancela iniciar/grabar/transcribir. Un clic en el micrófono
   alterna iniciar/parar; en `transcribing` un clic cancela la petición.

El umbral es la concesión: 260 ms de mantener AltGr antes de grabar. Para
dictado normal es imperceptible; para escribir `@` rápido, la tecla llega
antes. Si tu teclado/uso requiere otro equilibrio, cambia `HOLD_DELAY_MS` y
`MIN_RECORD_MS` al inicio de `client.js`.

La grabación se considera demasiado corta si dura menos de **150 ms**; se
muestra el error `tooShort` y no se envía nada a Groq. Es posible mantener
AltGr 260 ms y soltar antes de 410 ms; en ese caso aparece el aviso en vez de
descartarse en silencio.

### 5.6 Máquina de estados

```text
idle ──AltGr 260ms / clic──► starting ──getUserMedia ok y AltGr sigue──► recording
  ▲                            │                                          │
  │                            ├─ error de permiso ─► error               ├─ soltar AltGr / clic / max 120s
  │                            ├─ blur / keyup ─────► error / idle        ▼
  │                            └─ cancel ───────────► idle            transcribing
  │                                                                        │
  │                                    ┌── respuesta OK ──► insertText ──► idle
  │                                    ├── error / timeout ──► error
  │                                    └── Esc / clic / desmontar sesión ─► idle (aborta fetch)
  └────────────────────────────────────────── dismissError / nueva grabación ──┘
```

Detalles que costaron trabajo:

- **Permiso de micrófono**: si la ventana pierde el foco durante `starting`
  (el diálogo de permiso) o se suelta AltGr antes de que resuelva
  `getUserMedia`, se cancela el arranque y se pide volver a mantener AltGr
  (`holdAgain`). Así nunca se empieza a grabar "solo" al conceder el permiso.
- **Cancelar transcripción**: el `fetch` de `/transcribe` lleva un
  `AbortController` y un timeout de cliente de 130 s (el Host corta a 120 s).
  `Esc` o un clic durante `transcribing` aborta la petición, incrementa `opId`
  y vuelve a idle; si la respuesta llegase tarde, la guarda impide insertarla.
- **Grabaciones cortas**: error visible también si se inició por AltGr (antes
  se descartaban en silencio).
- **Cierre de errores**: el botón `×` de la píldora tiene 24×24 px de área
  interactiva; si se cerró con teclado, devuelve el foco al micrófono.

### 5.7 Grabación y subida

- `navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true,
  noiseSuppression: true, autoGainControl: true }, video: false })`.
  Requiere contexto seguro; DSH es local (loopback), así que funciona.
- `MediaRecorder` con el primer MIME soportado de:
  `audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`,
  `audio/mp4`. En Chromium de DSH gana `audio/webm;codecs=opus`.
  `audioBitsPerSecond: 64000`.
- **Bug clásico**: el último trozo de audio llega en `dataavailable` justo
  antes de `stop`. Si se vacía el array de chunks antes de esperar el evento
  `stop`, se pierde el final. El código conserva la referencia a
  `capturedChunks`, espera `stop`, y solo después pone `chunks = []`.
- Al terminar se **paran las pistas** del stream (`releaseStream`); el
  micrófono no queda abierto entre dictados.
- Duración máxima: 120 s (temporizador que para y transcribe). El archivo de
  audio resultante es muy pequeño (64 kbps ≈ 0,96 MB por 120 s), lejos de los
  25 MB del plan gratuito.
- `fetch('/dsh-altgr-voice/transcribe', { method: 'POST', headers:
  { 'Content-Type': blob.type }, body: blob, signal })`. Misma origin, sin
  CORS.
- La respuesta se valida (`response.ok && data.ok`) y se muestra el error del
  servidor si no. Un fallo de red `TypeError` se traduce a un mensaje sobre la
  ruta local; un timeout a `transcribeTimeout`.

### 5.8 Insertar el texto

Al empezar a grabar (después de tener micrófono, no antes) se captura:

```js
let span = null;
try { span = current.inputActions.captureInsertion(); } catch {}
target = {
  inputActions: current.inputActions,
  span,
  draft: current.draft,
  sessionId: current.sessionId,
};
```

Al recibir el texto:

```js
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

let ok = false;
try {
  ok = inputActions.insertText(withSpacing(draft, text, span), span) === true;
} catch { ok = false; }

if (!ok) {
  // Si el borrador cambió o el span ya no vale, se intenta una captura fresca
  // (inserta en el cursor actual) con el borrador actual.
  const freshSpan = inputActions.captureInsertion();
  ok = inputActions.insertText(withSpacing(currentDraft, text, freshSpan), freshSpan) === true;
}
```

Puntos importantes:

- **No se usa `setDraft`**: reemplazaría chips/referencias y perdería undo.
  `insertText` es una edición de texto plano con undo normal y está guardada
  por `draftRev`.
- El espaciado se calcula con el **carácter anterior al punto de inserción**
  (`span.start`), no con el final del borrador. Así insertar en medio de
  `Hola mundo` no produce `Hola  texto mundo` ni `Holatexto mundo`.
- Si el borrador cambió mientras hablabas, se reintenta con el cursor actual.
  Solo si el editor está bloqueado o el reintento falla se muestra
  `insertFailed`.
- No se llama a `inputActions.submit()`: el texto queda en el borrador.

### 5.9 Foco del compositor

Un botón normal roba el foco al hacer clic. En el compositor eso es grave:
después del dictado, Enter/Space volvería a activar el botón en vez de enviar
o escribir.

- El botón del micrófono tiene
  `onMouseDown={(e) => { if (e.button === 0) e.preventDefault(); }}`. Si estabas
  escribiendo, el foco sigue en el editor. Es el mismo patrón que usa el
  `InputBar` de DSH para sus botones (`keepDraftFocus`).
- `InputActions` **no** expone `focus()`; no se puede "devolver" el foco por la
  API pública. Para activación por teclado (Tab+Enter) el cliente, si detecta
  que el elemento activo es el micrófono, busca el `[contenteditable="true"]`
  ancestro del compositor y lo enfoca como mejor esfuerzo.
- Del mismo modo, el `×` del error no roba el foco al hacer clic.

### 5.10 Estado visual, tokens y accesibilidad

- Botón de 32×32, circular, con el mismo lenguaje que los controles del
  compositor: fondo `--dsw-specific-selector`, icono `--dsw-alias-label-primary`,
  hover `--dsw-alias-interactive-bg-hover-solid`.
- **Azul → `--dsw-alias-state-business-primary`**; **rojo →
  `--dsw-alias-state-error-primary`**. Importante: en este DSH
  `--dsw-alias-brand-primary` resuelve a tinta (negro/blanco), no a azul; por
  eso se usa `state-business-primary` para los estados azules. Lo indica
  también el CSS del propio `InputBar`.
- Estados:
  - `idle`: botón neutro.
  - `starting`: azul, latido suave.
  - `recording`: rojo, latido; la píldora dice «Escuchando… suelta AltGr para
    transcribir» o, si se inició con clic, «…haz clic de nuevo en el
    micrófono para terminar».
  - `transcribing`: azul, latido suave; «Transcribiendo con Groq… (Esc para
    cancelar)».
  - `error`: rojo, con píldora de error y `×`.
- `aria-label` y `title` cambian con el estado; `aria-pressed` en grabación;
  `aria-keyshortcuts="AltGraph"`; `aria-busy` en starting/transcribing;
  `focus-visible` visible; SVG `aria-hidden`.
- **Regiones live persistentes**: el `StatusDock` monta siempre un
  `role="status" aria-live="polite"` y un `role="alert" aria-live="assertive"`
  (ocultos con `.dav-sr-only`); así los anuncios no dependen de insertar un
  nodo nuevo. La píldora visible no lleva `role` para no duplicar anuncios.
- `prefers-reduced-motion: reduce` desactiva las animaciones.
- La píldora de estado se coloca en el dock inferior, sin `width: 100%`, para
  no desplazar el `ContextMeter` del compositor.

---

## 6. Límites y coste de Groq (Whisper)

Lo que sigue es la información publicada por Groq y la que devolvió la cuenta
usada en la prueba. Los límites pueden cambiar; el número exacto de tu
organización se ve en la página **[Limits](https://console.groq.com/settings/limits)**
de la consola y en las cabeceras `x-ratelimit-*` de cada respuesta.

### 6.1 Plan gratuito (base pública)

Consultado en la documentación de Groq el 19-dic-2026. Aplica por organización,
no por usuario:

| Modelo | RPM | RPD | ASH (segundos de audio/hora) | ASD (segundos de audio/día) |
|---|---:|---:|---:|---:|
| `whisper-large-v3` | 10 | 100 | 1 800 (30 min) | 7 200 (2 h) |
| `whisper-large-v3-turbo` | 10 | 100 | 1 800 (30 min) | 7 200 (2 h) |

- **RPM**: peticiones por minuto.
- **RPD**: peticiones por día.
- **ASH/ASD**: segundos de audio por hora/día.
- Archivo máximo: **25 MB** en free, 100 MB en Developer.
- Archivo mínimo: 0,01 s. Longitud mínima facturable: **10 s**.
- La API acepta `flac`, `mp3`, `mp4`, `mpeg`, `mpga`, `m4a`, `ogg`, `wav`,
  `webm`; este plugin manda `webm` con Opus.
- El modelo remuestrea a 16 kHz mono.

En la práctica, para este plugin:

- **~100 dictados por día** en el plan gratuito; es el límite que primero se
  nota en uso normal.
- **~30 min de audio por hora** y **~2 h de audio por día**.
- **10 peticiones por minuto**: el plugin hace una por dictado; no es un
  problema salvo que hagas muchísimos dictados de 1-2 s seguidos.
- **25 MB** no es el límite práctico del plugin: el cliente corta a **120 s**
  (≈1 MB a 64 kbps). Para dictados más largos habría que subir
  `MAX_RECORD_MS` y/o implementar chunking.

Al consultar la cuenta usada en esta instalación, las cabeceras devolvieron
`x-ratelimit-limit-requests: 100` y `x-ratelimit-limit-audio-seconds: 1800`
(en ese momento quedaban 66 peticiones y 1 791 s de audio en la ventana
visible). Coincide con el plan gratuito de la tabla; no es una garantía
permanente.

### 6.2 Plan Developer (de pago)

- Límites base más altos y archivos de hasta **100 MB**; puedes ver la pestaña
  *Developer Plan Limits* en [Rate Limits](https://console.groq.com/docs/rate-limits).
- Precio publicado: **$0,04/hora de audio** para `whisper-large-v3-turbo` y
  **$0,111/hora** para `whisper-large-v3`.
- La longitud mínima facturable es 10 s: una frase de 3 s se cobra como 10 s.
- La facturación previsible para dictado corto es baja: 100 dictados de 15 s
  son ~25 min → ~$0,017 con turbo (sin contar el mínimo de 10 s por petición,
  que no cambia el orden de magnitud).

### 6.3 Qué pasa al alcanzar un límite

Groq responde `429`; `routes.js` lo convierte en un mensaje que el plugin
muestra en la píldora: «Se alcanzó el límite de Groq; espera un momento.»
El `fetch` tiene timeout de cliente 130 s y el Host 120 s; ambos terminan y
muestran error en vez de dejar «Transcribiendo…» para siempre. El plugin no
reintenta automáticamente ni guarda audio para reintentos posteriores.

### 6.4 ¿Whisper tiene un límite de duración?

La API documenta límites de **tamaño de archivo** (25/100 MB) y recomienda
chunking para archivos grandes; no publica un máximo de duración por petición
en esta página. Para este plugin es irrelevante mientras el corte de 120 s
siga activo. El modelo `whisper-large-v3` es más preciso pero ~2,8× más caro y
más lento; `turbo` es el equilibrio usado.

Fuentes oficiales:

- [Speech to Text (GroqDocs)](https://console.groq.com/docs/speech-to-text)
- [Rate Limits (GroqDocs)](https://console.groq.com/docs/rate-limits)
- [Limits de tu cuenta](https://console.groq.com/settings/limits)
- [API Reference](https://console.groq.com/docs/api-reference#audio-transcriptions)

---

## 7. Cómo replicarlo en otra instalación de DSH

1. **Copia la carpeta** `dsh-altgr-voice` a una ruta local (sin necesidad de
   publicar en npm). Si la mueves, el enlace del perfil se rompe.
2. Ajusta `package.json`:
   - `name` único (por ejemplo `@tu-usuario/dsh-altgr-voice` o
     `dsh-altgr-voice`).
   - `engines.dsh` al rango de tu versión.
   - `exports` y `files` si cambias nombres.
3. Ajusta `cordis.patch.yml`: `id`, `name` y la configuración
   (`language`, `model`, `prompt`, `apiKeyEnv`).
4. Añade `GROQ_API_KEY` a las credenciales del Host de ese DSH. No la pongas en
   `client.js`, en `package.json`, en `cordis.patch.yml` ni en variables que
   lleguen al navegador.
5. Instala el bundle:
   - Interfaz **Plugins** → instalar/agregar bundle desde ruta local; o
   - `plugin_manager action=install_bundle target="<ruta-absoluta>"`.
   En instalaciones antiguas/sin `plugin_manager`, el equivalente es añadir la
   dependencia `link:` y el nombre del bundle en `dsh.profile.bundles` del
   perfil y reiniciar DSH.
6. Comprueba que la fila esté activa:
   - `plugin_manager action=list_plugins` → `include:dsh-altgr-voice` con
     `fiberPhase: "active"`;
   - `cordis_inspect` → `Slots.listSubTree root="conversation.input.right"` →
     ocupante `dsh-altgr-voice` `active: true`;
   - `root="conversation.composer.dock"` → `dsh-altgr-voice-status`
     `active: true`.
7. Desactiva cualquier plugin de voz anterior (`@goodandready/dsh-voice`,
   etc.) para no tener dos botones ni dos atajos.
8. Prueba: abre una sesión, escribe algo en el compositor, mantén AltGr, habla,
   suelta. Luego prueba clic, AltGr+2 (`@`), Esc y el cambio de sesión.

### Lista de comprobación rápida

- [ ] `GROQ_API_KEY` existe en credenciales del Host y `GET /dsh-altgr-voice/health`
      devuelve `hasKey: true` (el cliente lo consulta al cargar).
- [ ] `dsh-altgr-voice` aparece en el slot `conversation.input.right`.
- [ ] El icono se pinta rojo al grabar por AltGr y azul al transcribir.
- [ ] Soltar AltGr inserta texto en el borrador (undo funciona).
- [ ] Hacer clic en el micrófono no roba el foco al editor.
- [ ] `AltGr+2` escribe `@` y no inicia grabación.
- [ ] Esc cancela grabación y transcripción.
- [ ] Cambiar de sesión durante una grabación/transcripción no inserta el
      texto en la sesión anterior.
- [ ] El plugin anterior de voz está desactivado.

---

## 8. Llevarlo a otro Harness que no sea DSH

DSH aporta tres cosas cómodas: un web server ya autenticado, slots de UI y
`inputActions`. En otro Harness tendrás que resolver esas tres piezas. La
arquitectura se traslada así:

| Pieza DSH | Qué hace | Equivalente en otro Harness |
|---|---|---|
| `webServer.register` + `ctx.credentials` | Guardar la key y llamar a Groq sin exponerla | Ruta/endpoint de tu backend o IPC del proceso principal; la key en variables de entorno/secret store |
| `conversation.input.right` | Botón en la barra del compositor | Botón junto al cuadro de texto / en la toolbar |
| `inputActions.captureInsertion()` + `insertText()` | Insertar en el borrador como edición con undo | API de edición de tu editor; si no existe: `setRangeText` en `<textarea>`, Range/Selection en `contenteditable`, o `execCommand('insertText')` (obsoleto pero extendido) con fallback a portapapeles |
| `useInput(s => s.draft)` | Leer el borrador actual | Estado del editor expuesto por tu UI |
| `window.__ModuleLoader__` + `ctx.slots` | Cargar y montar el cliente sin tocar el núcleo | Tu sistema de extensiones/plugins o inyectar el módulo en tu frontend |
| Captura de `keydown` en `window` | AltGr cuando la ventana tiene foco | El mismo patrón en Electron/web; en app nativa, un hook de teclado que distinga AltGr/Alt derecho |

Lo reutilizable tal cual: la lógica de AltGr con umbral, el uso de
`MediaRecorder` (webm/opus), el contrato multipart con Groq, el manejo de
timeouts/cancelación, el espaciado en el punto de inserción, la máquina de
estados, los textos y la política de seguridad.

Lo que **no** debes copiar sin adaptar:

- Nombres de slots, `ctx.locale`, ModuleLoader y `inputActions`: son de DSH.
- El guard de origen asume que UI y backend comparten origin. Si tu UI está en
  otro dominio, usa una allowlist exacta de origin y cookies de sesión; nunca
  `Access-Control-Allow-Origin: *` en una ruta que gasta tu key.
- `inputActions.insertText` es revisión-guardado; si tu editor no lo es,
  implementa tu propia comprobación de versión del borrador o inserta en el
  cursor actual de forma atómica.
- No hay hotkey global fuera de la ventana. Para que funcione con la app en
  segundo plano necesitas un atajo del sistema operativo (por ejemplo
  `globalShortcut` en Electron o un hook nativo). Un AltGr "solo" global suele
  ser problemático porque el sistema lo usa para caracteres; el umbral de
  260 ms y el bloqueo de teclas mientras graba son la parte que debes replicar
  con cuidado.

### Checklist de portabilidad

1. **Backend**: ruta `POST /.../transcribe` que lea binario, valide same-origin
   o token, ponga límite de tamaño y llame a Groq con la key del servidor.
2. **Frontend**: `getUserMedia` + `MediaRecorder` (requiere HTTPS o
   `localhost`), botón de micrófono y estados visuales.
3. **Atajo**: `keydown`/`keyup` con captura en `window`, `code === 'AltRight'` o
   `key === 'AltGraph'`, umbral, cancelación al perder foco y bloqueo de
   teclas mientras graba.
4. **Inserción**: captura el cursor al empezar a grabar, inserta al recibir el
   texto, calcula el espacio con el carácter anterior, no envíes solo.
5. **Permisos y foco**: primer uso, cancelar si se suelta AltGr o se pierde el
   foco durante el diálogo, no robar foco al hacer clic.
6. **Errores**: key ausente, permiso denegado, micrófono ocupado, 401, 429,
   timeout, borrador bloqueado. Todos deben terminar en un estado visible y
   descartable.
7. **Privacidad**: di claramente que el audio se envía a Groq y que la key se
   queda en el backend; no guardes audio si no hace falta.

---

## 9. Pruebas que se hicieron

No se añadieron dependencias de test al plugin, pero sí se verificó:

1. **Sintaxis y JSON**: `node --check` de `index.js`, `routes.js`, `groq.js`,
   `client.js`; parseo de `package.json` y locales; XML del icono.
2. **Host aislado** (`routes.js` + `groq.js`, con un HTTP server local y
   `fetch` real):
   - `/health` con key y sin key.
   - Mock de Groq comprobando `multipart`, `model`, `language`, `filename`,
     bytes del WAV.
   - `Origin` de terceros → 403; `Content-Type` no audio → 415; body vacío;
     key ausente → 500 `missing_key`.
   - Llamada **real** a Groq usando la credencial guardada en DSH: texto
     correcto en ~0,5–1,2 s.
   - Timeout con un servidor mock que envía cabeceras y no termina el cuerpo:
     rechaza a los ~262 ms con `timeoutMs: 250` (confirma que el timer cubre
     la lectura del cuerpo).
3. **Cliente en un harness con DOM/React simulados** (sin navegador real):
   - AltGr mantenido → graba → suelta → `insertText` con el texto y el span;
   - `AltGr+2` no graba y la tecla no se bloquea;
   - clic inicia/termina; textos de estado según origen (`hotkey` vs `click`);
   - `Escape` cancela grabación y transcripción;
   - blur cancela, muestra error y no transcribe; `dismissError` vuelve a idle;
   - cancelar `transcribing` con clic y al desmontar/cambiar sesión aborta el
     fetch y no inserta;
   - soltar AltGr durante `starting` termina en `holdAgain`, no graba;
   - espaciado según `span.start` (después de espacio vs. después de palabra);
   - regiones live persistentes presentes; `onMouseDown` hace `preventDefault`;
     botón no deshabilitado en `transcribing` (clic = cancelar).
4. **Instalación real**: `fiberPhase: "active"`, slots activos en la página,
   `@goodandready/dsh-voice` fuera de `conversation.input.right`.
5. **Revisión UX independiente** con correcciones aplicadas: foco, cancelación,
   timeout, espaciado, tokens azules, sesiones, copy según origen,
   accesibilidad y no desplazar el `ContextMeter`.

**No se pudo verificar visualmente con un navegador controlado** en la sesión
de implementación (el control de navegador no estaba disponible). El usuario
probó el plugin en DSH y confirmó que funcionaba; si vas a replicarlo, incluye
una prueba manual del icono y del permiso de micrófono en tu entorno.

---

## 10. Lecciones y errores que evitar

1. **No importes `@deepseek-ai/dsh-credentials` desde un bundle local si no
   tienes resueltas las peer dependencies.** En este DSH, el primer intento
   falló con:

   ```text
   failed to import: Error [ERR_MODULE_NOT_FOUND]: Cannot find package
   '@deepseek-ai/dsh-credentials' imported from ...\index.js
   ```

   `ctx.credentials.resolve` acepta el nombre como string; quitar el import y
   validar el nombre con una regex resolvió el problema. Si tu DSH exige el
   branded type o quieres tipado, declara las peer dependencies correctas y
   comprueba que el gestor las resuelva.
2. **`install_bundle` con un spec ya instalado no recarga.** Para archivos
   editados, `set_plugin` sobre la fila `include:...` (o desactivar/reactivar
   en Plugins). Si el cliente no se ve actualizado, recarga la ventana.
3. **El último chunk de `MediaRecorder` importa.** No vacíes `chunks` antes de
   esperar el `stop`.
4. **`--dsw-alias-brand-primary` no es azul** en este tema: es tinta. Para los
   estados azules usa `--dsw-alias-state-business-primary`.
5. **Un botón en el compositor roba el foco** con `mousedown`. Usa
   `preventDefault` en `mousedown` si quieres conservar el cursor. No hay
   `inputActions.focus()`.
6. **AltGr se usa para caracteres**. El umbral de 260 ms y cancelar el timer
   cuando llega otra tecla evita secuestrar `@`, `#`, etc.
7. **El diálogo de permiso puede quitar el foco**. Si se pierde foco o la tecla
   durante `starting`, cancela y pide reintentar; no dejes que empiece a grabar
   solo.
8. **No calcules el espaciado con el final del borrador** si el cursor puede
   estar en medio; usa `span.start`.
9. **`fetch` puede colgarse después de las cabeceras**. El timeout debe cubrir
   `response.text()`; el cliente necesita además `AbortController` y una vía
   para cancelar (Esc/clic).
10. **Un controlador global por página necesita cleanup por sesión**. El slot
    es por sesión; hay que desvincular al desmontar y abortar la operación en
    curso para no insertar en la sesión anterior.
11. **El estado "error" no debe depender de que el usuario haga clic en el
    icono**: la píldora con `×` de 24×24 y las regiones live persistentes
    hacen el aviso visible y accesible.
12. **La píldora del dock no debe ocupar el 100% del ancho**; el dock ya
    contiene el `ContextMeter` y se centra con flex.

---

## 11. Referencias

- Documentación oficial de Groq:
  [Speech to Text](https://console.groq.com/docs/speech-to-text),
  [Rate Limits](https://console.groq.com/docs/rate-limits),
  [Limits de la cuenta](https://console.groq.com/settings/limits).
- Contratos usados en DSH 0.3.0-rc.4 (dentro de la instalación):
  - `@deepseek-ai/dsh-client-ui-conversation/src/client/contract/input.ts`
    (`InputActions`, `TokenSpan`).
  - `@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/InputBar.tsx`
    y `InputBar.module.css` (slots, `keepDraftFocus`, tokens).
  - `@deepseek-ai/dsh-client-ui-theme/src/styles/design-platform.css` (tokens).
- Documentación de plugins de DSH cargada durante el desarrollo: `dsh-doc`
  (`ui-plugin`, `practices`, `plugin-development`, `host-plugin`,
  `configuration`, `verification`, `artwork`, `plugin-details`).
- Código de referencia de `@goodandready/dsh-voice` (patrón de resolución de
  credenciales, `insertDraftText` y atajo Alt) y del plugin experimental
  oficial de voz (uso de `inputActions.insertText`).

Si algo de esto cambia en una versión futura de DSH, los puntos más frágiles
son: el formato del módulo cliente, los nombres de slots, la firma de
`InputActions` y los tokens de tema. El Host (rutas + Groq) y la lógica de
AltGr/MediaRecorder son bastante independientes del núcleo.

---

## 12. Publicación y página de ajustes (v1.1.0)

La versión 1.1.0 añade lo necesario para distribuir el plugin y para que
cualquier usuario ponga su propia clave sin tocar archivos:

- Paquete renombrado a **`dsh-altgr-voice`** (sin scope local), versión 1.1.0,
  licencia MIT, repositorio público:
  <https://github.com/DevJuanP/dsh-altgr-voice>.
- Topic de GitHub **`dsh-plugin`**, que usan los directorios y radares de la
  comunidad para descubrir plugins.
- Índice propio en formato 1, publicado con **GitHub Pages**:
  <https://devjuanp.github.io/dsh-altgr-voice/index.json>.
- Página de configuración dentro de **Plugins → Dictado con AltGr →
  Configurar**, con entrada de la clave de Groq y preferencias de dictado.
- La fila antigua local `@local/dsh-altgr-voice` se elimina del perfil; la
  nueva fila es `include:dsh-altgr-voice` con módulo `dsh-altgr-voice`.
  `GROQ_API_KEY` en credenciales no cambia.

### 12.1 Qué significa "publicar" en DSH

DSH **no trae un marketplace público por defecto**. La documentación oficial
lo dice explícitamente: *"DSH ships no index source"*. El mecanismo oficial es:

1. Publicar el paquete en una fuente instalable: **npm** o un **repositorio
   Git** (con `package.json` sin `private: true`, `dsh.bundle` y
   `engines.dsh`).
2. Publicar un **índice JSON format 1** en un host estático (GitHub Pages,
   GitLab Pages, objeto S3/CDN...), junto a sus iconos.
3. El usuario activa el bundle experimental **Custom plugin indexes**, añade la
   URL del índice en **Discover → Add index source** y desde ahí instala.

Un índice es un único JSON UTF-8 servido con 2xx y sin redirecciones. No es un
marketplace alojado por DeepSeek; es un archivo que cualquiera puede servir.
El nuestro se genera con este formato y se valida con
`parseMarketIndex` de `@deepseek-ai/dsh-plugin-market-index`.

```json
{
  "format": 1,
  "title": { "es": "Plugins de DevJuanP", "en": "DevJuanP DSH plugins" },
  "metadata": {
    "categories": {
      "voice": { "title": { "es": "Voz y dictado", "en": "Voice & dictation" } }
    }
  },
  "plugins": [
    {
      "name": "dsh-altgr-voice",
      "title": { "es": "Dictado con AltGr", "en": "AltGr voice input" },
      "description": { "es": "…", "en": "…" },
      "icon": "icon.svg",
      "author": "DevJuanP",
      "homepage": "https://github.com/DevJuanP/dsh-altgr-voice#readme",
      "repository": { "url": "https://github.com/DevJuanP/dsh-altgr-voice" },
      "metadata": { "category": "voice", "keywords": ["altgr", "groq", "whisper", "dictation"] },
      "versions": [
        {
          "version": "1.1.0",
          "publishTimestamp": 1797725600,
          "source": {
            "type": "git",
            "url": "https://github.com/DevJuanP/dsh-altgr-voice",
            "commit": "<sha-40-hex-del-commit-de-la-release>"
          },
          "engines": { "dsh": "^0.3.0-rc.4" }
        }
      ]
    }
  ]
}
```

Detalles del formato:

- `icon` relativo se resuelve contra la URL del índice; por eso
  `https://devjuanp.github.io/dsh-altgr-voice/index.json` + `icon.svg` carga
  `https://devjuanp.github.io/dsh-altgr-voice/icon.svg`.
- Para una fuente Git, `commit` debe ser un SHA de 40 hex y la URL HTTPS del
  repo. `path` solo hace falta si el paquete no está en la raíz.
- `publishTimestamp` es Unix en segundos. `versions` puede tener varias
  versiones; DSH elige la más alta compatible y no prerelease.
- `engines.dsh` debe coincidir con el `engines.dsh` del paquete; DSH lo vuelve
  a comprobar al instalar.
- El índice se puede generar a mano o con el generador de referencia del
  checkout de DSH (`apps/plugin-market-generator`).

En esta máquina, npm **no está autenticado**, así que la publicación actual usa
`source.type: "git"` (instala `git+https://github.com/DevJuanP/dsh-altgr-voice.git#<commit>`).
El nombre `dsh-altgr-voice` está disponible en npm; si más adelante se publica
allí, basta añadir una versión con `source: { "type": "npm" }` y el `registry`
si aplica.

### 12.2 Repositorio, GitHub Pages y directorios comunitarios

- **Repo:** `DevJuanP/dsh-altgr-voice`, público, licencia MIT.
- **Archivos del repo:** el paquete completo + `index.json` + `index.html` +
  `.nojekyll` en la raíz. GitHub Pages sirve desde `main` `/`.
- **GitHub Pages:** se intenta habilitar con
  `gh api -X POST repos/DevJuanP/dsh-altgr-voice/pages -f 'source[branch]=main' -f 'source[path]=/'`.
  Si la API de Pages no está disponible para la cuenta, `index.json` sigue
  siendo accesible por `raw.githubusercontent.com` o desde el propio repo; el
  usuario puede añadir esa URL a Discover.
- **Topic `dsh-plugin`:** se añade al repo para que los radares/directorios que
  descubren por topic lo encuentren (`dsh-plugin-radar`,
  `awesome-dsh-plugin-pro`, `dsh-plugin.org`...).
- **Directorios comunitarios:** el ecosistema tiene varios (por ejemplo
  `awesome-dsh-plugin/awesome-dsh-plugin`, que además publica su propio índice
  en `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json`, y
  `dshplugin/dsh-plugin-hub`). La inclusión en una lista curada suele requerir
  un PR o revisión; los pasos concretos están en la sección de contribución de
  cada repo. El topic y el índice propio permiten que el plugin sea visible
  desde el primer momento sin esperar a una revisión.

### 12.3 Página de ajustes en Plugins

El dueño del slot es `@deepseek-ai/dsh-client-ui-plugin-manager`. Los slots de
configuración que declara son:

- `plugins.item`: páginas de plugins oficiales.
- `plugins.bundle.config`: configuración de un bundle completo (key = nombre
  del paquete).
- **`plugins.row.config`**: página de una fila concreta, key =
  **`<package name>#<row id>`**. La nuestra es
  `dsh-altgr-voice#dsh-altgr-voice`.

El registro:

```js
ctx.slots.inject('plugins.row.config', () =>
  ctx.slots.register(
    { name: 'plugins.row.config', key: 'dsh-altgr-voice#dsh-altgr-voice' },
    (props) => props.view === 'summary'
      ? t('settingsSummary')
      : h(SafeBoundary, {}, h(PluginSettingsPage, { ...props, t })),
  ),
);
```

Notas verificadas en la documentación del paquete:

- La página `main` de Plugins declara `plugins.row.config` como hijo; el
  `ctx.slots.inject` del plugin **espera** a que la página esté disponible y
  luego registra. No hace falta añadir `dsh-client-ui-plugin-manager` al
  `dsh.client.inject` del manifiesto para este slot; el `inject` del cliente se
  usa para los slots de conversación (`ui-conversation`).
- El slot solo existe mientras el bundle está activo; un bundle apagado no
  muestra control de configurar.
- El dueño pasa `props.view` (`'summary'` para la línea de la fila, `'page'`
  para la página) y, si la fila tiene Config editable, `props.form`. Nuestra
  página no usa `form` porque los ajustes no sensibles se guardan en el
  navegador y la clave va por credenciales.
- `view === 'summary'` devuelve la frase corta traducible; `view === 'page'`
  devuelve el formulario completo.
- La página se abre desde el botón **Configurar** de la fila en la página del
  bundle.

#### Ruta GET de ajustes

`GET /dsh-altgr-voice/settings` devuelve, sin ningún valor secreto:

```json
{
  "ok": true,
  "plugin": { "name": "dsh-altgr-voice", "rowId": "dsh-altgr-voice", "version": "1.1.0" },
  "config": { "language": "es", "model": "whisper-large-v3-turbo",
              "prompt": "…", "apiKeyEnv": "GROQ_API_KEY" },
  "credential": { "ref": "GROQ_API_KEY", "configured": true, "source": "file",
                  "writable": true, "masked": "gsk_••••…" },
  "limits": { "models": ["…turbo", "…large-v3"], "maxPromptChars": 500, "maxRecordSeconds": 120 }
}
```

`credential` sale de `ctx.credentials.describe(ref)`: `configured`, `source`,
`writable` y, si el store lo ofrece, `masked`. Nunca se llama a `resolve` para
esta respuesta ni se incluye el valor.

#### Ruta PUT de la clave

`PUT /dsh-altgr-voice/settings/key` con `Content-Type: application/json`:

```json
{ "apiKey": "gsk_…" }
```

- `apiKey` no vacío: se recorta, se valida (ASCII imprimible, máx. 512) y se
  guarda con `ctx.credentials.set(ref, value)`. El store local lo escribe en
  `.credentials.yaml` como ref `GROQ_API_KEY` (o el `apiKeyEnv` configurado).
- `apiKey: ""`: se elimina la clave guardada con `ctx.credentials.unset(ref)`.
  Si había una variable de entorno, esa sigue siendo el fallback y la UI lo
  indica.
- La respuesta solo incluye `{ ok, cleared, credential }` con el estado; el
  valor no vuelve al navegador.
- La ruta valida misma origin (reutiliza `isTrustedRequest`) y content-type;
  limita el cuerpo a 16 KB. No registra el cuerpo ni la clave en logs.

El formulario del cliente usa `<input type="password">` con `autocomplete=off`;
al guardar correctamente vacía el campo y muestra el estado enmascarado. Al
quitar pide confirmación (`window.confirm`) y desactiva el botón mientras
trabaja.

#### Preferencias de dictado

Para no escribir en `cordis.patch.yml` ni reiniciar el plugin al cambiar de
idioma/modelo/prompt, las preferencias no sensibles viven en `localStorage`
bajo `dsh-altgr-voice/preferences`:

```json
{ "language": "en", "model": "whisper-large-v3", "prompt": "Mi vocabulario" }
```

- El formulario carga los valores por defecto del Host desde `/settings` y los
  mezcla con las preferencias locales; si no hay locales, muestra los del Host.
- Al guardar, escribe solo en el navegador y muestra «Preferencias guardadas en
  este navegador». **Restaurar valores del plugin** borra la entrada local.
- En cada dictado, `buildTranscribeUrl()` añade las preferencias como query:
  `/dsh-altgr-voice/transcribe?language=en&model=whisper-large-v3&prompt=…`
  (solo las que haya). Si no hay preferencias, no hay query y se usan los
  defaults del Host.
- El Host valida los overrides: `model` debe estar en
  `['whisper-large-v3-turbo','whisper-large-v3']`; `language` es `''` o
  `^[a-z]{2,3}$`; `prompt` se recorta y su máximo es 500 caracteres. Un modelo
  no soportado → 400 `unsupported_model`; prompt largo → 400
  `prompt_too_long`.
- Esto implica una decisión de producto: **las preferencias son por navegador**,
  no por perfil compartido. La clave, en cambio, es del Host y la comparten
  quienes usen ese DSH. Si quisieras preferencias del Host, el siguiente paso
  natural es registrar un `Config` de Schemastery con campos `.volatile()` y
  persistir por `ctx.settings`/`configEditor`; no se hizo para mantener el
  plugin sin dependencias de DSH y porque el caso de uso es por usuario.

### 12.4 Pruebas añadidas en 1.1.0

- **Rutas de ajustes** (servidor HTTP local + credenciales mock): `GET
  /settings` sin filtrar la key; `PUT /settings/key` guarda el valor recortado,
  responde sin reenviar la key, actualiza `configured` y `masked`; rechaza
  origen cruzado (403), content-type (415), claves con control/salto de línea
  (400), >512 (400), `apiKey` ausente (400) y método incorrecto (405);
  `apiKey: ''` elimina; `health` y `transcribe` ven la nueva credencial;
  `missing_key` al quitar.
- **Overrides de transcripción**: `language`, `model` y `prompt` llegan al
  multipart de Groq (mock); sin query se usan los defaults; `model` inválido
  400; prompt >500 400; `language`/`prompt` vacíos = auto/sin prompt.
- **UI de ajustes** con `react-test-renderer` (React 19, montaje real con
  efectos): carga desde `/settings`; muestra estado sin configurar y defaults;
  guarda la key (llamada correcta, campo vacío, estado «Configurada», máscara,
  sin key en el árbol); guarda preferencias en localStorage; restaura defaults;
  quita la key con confirmación y la UI vuelve a «Sin configurar».
- **Cliente**: el query de preferencias llega al `fetch` de `/transcribe` con
  `&`, comas y espacios correctamente codificados; preferencias locales
  inválidas se ignoran; sin preferencias la URL no lleva query.
- **Instalación real**: se eliminó el bundle `@local/dsh-altgr-voice`, se
  instaló `dsh-altgr-voice@1.1.0` desde la carpeta local y el resultado fue
  `fiberPhase: active` con el micrófono y el dock activos.

La página `Configurar` está registrada en el slot `plugins.row.config`; el
inspector de slots no enumera ocupantes de slots keyed sin una key consultada,
así que la comprobación definitiva de que aparece el botón **Configurar** es
abrir **Plugins → Dictado con AltGr**. El formulario se validó con el harness
de React; la interacción visual final conviene hacerla en la ventana real.

### 12.5 Lecciones específicas de la página de ajustes

- La clave del slot **`plugins.row.config`** es `package.json.name + '#' +
  rowId`, exactamente como declara el patch (`dsh-altgr-voice#dsh-altgr-voice`);
  con el nombre viejo `@local/...` el botón Configurar no aparecería.
- `plugins.row.config` es un slot keyed declarado por la página `main` de
  Plugins; `ctx.slots.inject` espera a que exista. No es un slot de conversación
  y no debe registrarse con `ctx.slots.register` directo fuera de `inject`.
- No leas ni devuelvas la clave: para estado usa `ctx.credentials.describe` y
  para guardar `ctx.credentials.set`/`unset`. La respuesta de guardado debe
  volver a consultar `describe`, no reutilizar el valor.
- Un `Content-Type` JSON y un límite de cuerpo pequeño para el endpoint de la
  key; el guard de origen debe ser el mismo que el de las rutas de audio.
- Los campos de preferencias que viajan por query deben validarse en el Host y
  codificarse con `URLSearchParams`; no confíes en `localStorage`.
- `install_bundle` con `private: true` no sirve para un repo público: hay que
  quitar `private` y declarar `license`, `repository`, `homepage` y `files`.
- Publicar el paquete Git no basta para Discover: hace falta el índice format 1
  con el **commit SHA exacto** y una URL HTTPS servida sin redirecciones.
