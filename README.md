# Dictado con AltGr para DeepSeek Harness

**English (short):** Hold AltGr (right Alt) in the DeepSeek Harness composer, speak, release, and the transcript is inserted into your draft using Groq Whisper. It adds a microphone button that turns red while recording and blue while transcribing. No separate server; the API key is stored in DSH credentials and configured from the plugin's page in **Plugins**. Tested on DSH 0.3.0-rc.4 (Windows desktop).

Plugin de comunidad, no oficial, para **DeepSeek Harness (DSH)**. Mantén pulsado
**AltGr** en el compositor, habla y suelta: el texto se transcribe con **Groq
Whisper** y se inserta en el borrador (con undo normal), sin enviarlo. El icono
de micrófono se pinta en rojo al grabar y en azul al transcribir.

- Repositorio: <https://github.com/DevJuanP/dsh-altgr-voice>
- Índice para Discover: <https://devjuanp.github.io/dsh-altgr-voice/index.json>
- Licencia: [MIT](LICENSE)
- Guía de implementación: [IMPLEMENTACION.md](IMPLEMENTACION.md)

---

## Instalación

Requisitos: **DSH 0.3.0-rc.4 o 0.3.x** (el rango declarado es
`^0.3.0-rc.4`), internet y una cuenta gratuita de [Groq](https://console.groq.com/).
No hay dependencias npm que instalar.

### Opción A — desde Plugins (GitHub)

1. En DSH abre **Plugins → Add plugin / Añadir plugin**.
2. Pega la URL del repositorio: `https://github.com/DevJuanP/dsh-altgr-voice`
   (o el nombre del paquete `dsh-altgr-voice` cuando esté publicado en npm).
3. Instálalo y activa el bundle si no queda activo.
4. Abre la página del bundle **Dictado con AltGr** y pulsa **Configurar** en la
   fila `dsh-altgr-voice`.
5. Pega tu clave de Groq y pulsa **Guardar clave**. Ya puedes dictar.

### Opción B — Discover (índice del plugin)

1. En **Plugins → Experimental plugins**, activa **Custom plugin indexes**.
   Aparecerá la pestaña **Discover**.
2. En **Discover**, elige **Add index source** e introduce:
   `https://devjuanp.github.io/dsh-altgr-voice/index.json`
3. Busca **Dictado con AltGr**, instálalo y ve a la página del bundle para
   configurar tu clave como en la opción A.

### Opción C — desarrollo local

```text
plugin_manager action=install_bundle target="<ruta-absoluta-a-tu-copia-de-dsh-altgr-voice>"
plugin_manager action=set_plugin target="include:dsh-altgr-voice" enabled=true
```

Tras editar archivos de un bundle enlazado localmente hay que recomponer con
`set_plugin` (o desactivar y reactivar en **Plugins**). Si el módulo de cliente
no llega a la página, recarga la ventana de DSH.

### Opción D — línea de comandos (CLI)

Con el CLI de DSH:

```sh
dsh plugin --profile web add github:DevJuanP/dsh-altgr-voice
```

En la app de escritorio el perfil suele llamarse `desktop`; la vía universal es
**Plugins → Add plugin / Añadir plugin** con la URL del repositorio. Cuando el
paquete esté publicado en npm, también funcionará `dsh plugin --profile web add
dsh-altgr-voice`.

### Tu clave de Groq

1. Entra en <https://console.groq.com/keys> y crea una API key.
2. En DSH: **Plugins → Dictado con AltGr → Configurar → Clave de Groq**.
   Pega la clave y pulsa **Guardar clave**.
3. La clave se guarda en las **credenciales de DSH** (por defecto como
   `GROQ_API_KEY`, en `%USERPROFILE%\.dsh\.credentials.yaml`). No se vuelve a
   mostrar en la interfaz ni viaja al agente. La página solo muestra si está
   configurada, su origen y una máscara si el almacén la ofrece.
4. Si prefieres no usar la página: también puedes poner `GROQ_API_KEY` en las
   credenciales de DSH o en el entorno del proceso. La página de ajustes es la
   forma recomendada para otros usuarios.

La primera vez que dictes, DSH/Windows pedirá permiso de micrófono.

> Si tenías la versión local anterior `@local/dsh-altgr-voice`, desactívala o
> elimínala antes de instalar `dsh-altgr-voice` para no duplicar el micrófono.

---

## Uso

1. En una conversación de DSH, con el compositor visible, **mantén pulsado
   AltGr** (Alt derecho) hasta que el micrófono se ponga rojo (~0,3 s) y habla.
2. Al soltar, el icono pasa a azul mientras transcribe; al terminar, el texto se
   inserta en el borrador. Revisa y pulsa Enter si quieres enviarlo.
3. También puedes **hacer clic en el icono de micrófono** para empezar; para
   terminar, vuelve a pulsarlo. Si estabas escribiendo, el clic no te quita el
   foco del editor.
4. **Esc** cancela la grabación o la transcripción; un clic en el micrófono
   mientras está azul también cancela la transcripción.
5. AltGr + otra tecla (por ejemplo `AltGr+2` para `@`) sigue funcionando como
   escritura normal si la tecla llega antes de ~0,3 s.
6. Funciona en todas las sesiones de DSH del perfil mientras la ventana tenga
   foco. No es un atajo global de Windows fuera de DSH.

Estados del icono:

| Fase | Aspecto |
|---|---|
| `idle` | Botón circular neutro, como los demás controles del compositor; cambia el fondo al pasar el ratón |
| `starting` | Azul, preparando el micrófono |
| `recording` | Rojo, latido animado; el estado invita a soltar AltGr o hacer clic |
| `transcribing` | Azul, latido suave; «Transcribiendo con Groq…» (Esc para cancelar) |
| `error` | Rojo con aviso en la píldora inferior y botón × para cerrarlo |

---

## Ajustes del plugin

En **Plugins → Dictado con AltGr → Configurar** tienes:

- **Clave de Groq**: guardar, reemplazar o quitar la clave en las credenciales
  del Host. La clave no se muestra; solo el estado y la máscara.
- **Preferencias de dictado**: idioma (autodetectar / español / inglés), modelo
  (`turbo` o `large-v3`) y prompt de vocabulario/contexto (hasta 500
  caracteres). Se guardan en **este navegador** y se envían al Host como
  overrides validados en cada dictado. El botón **Restaurar valores del plugin**
  borra esas preferencias locales y vuelve a los valores de la configuración
  del plugin.
- **Atajo**: recordatorio del uso de AltGr, clic y Esc.

Los valores por defecto del Host se definen en [`cordis.patch.yml`](cordis.patch.yml):

| Campo | Valor por defecto | Uso |
|---|---|---|
| `language` | `es` | Idioma forzado para Whisper (`es`, `en`, …). Vacío = autodetectar. |
| `model` | `whisper-large-v3-turbo` | Alternativa: `whisper-large-v3` (más preciso, más lento y ~2,8× más caro). |
| `prompt` | `DeepSeek Harness, Groq, Warp, Cibertec, DAM II.` | Vocabulario/contexto para nombres propios; máximo 500 caracteres. |
| `apiKeyEnv` | `GROQ_API_KEY` | Nombre de la credencial del Host. |

Si quieres fijar otros valores para todo el perfil, edita la configuración de
la fila `dsh-altgr-voice` en el parche del perfil o del bundle (o pídelo a tu
agente). La página de ajustes no modifica `cordis.patch.yml`; sus preferencias
son por navegador.

---

## Límites de Groq (Whisper)

Los límites son de tu cuenta/organización de Groq, no del modelo en abstracto.
Según la documentación oficial consultada el 19-dic-2026, el plan gratuito
tiene para `whisper-large-v3` y `whisper-large-v3-turbo`:

| Límite | Valor |
|---|---|
| Peticiones por minuto | 10 |
| Peticiones por día | 100 |
| Audio por hora | 1.800 s ≈ **30 min** |
| Audio por día | 7.200 s ≈ **2 h** |
| Tamaño máximo de archivo | 25 MB (100 MB en plan Developer) |
| Mínimo facturable | 10 s (solo aplica a planes de pago) |

En uso normal, el límite que primero se nota es **≈100 dictados al día**. Con
dictados de 10–20 s, 100 peticiones son ~17–33 min de audio, muy por debajo de
las 2 h diarias. El plugin corta cada dictado a **120 s** (≈1 MB a 64 kbps), así
que los 25 MB nunca son el límite práctico. La petición a Groq tiene un timeout
de 120 s (el cliente espera 130 s como red de seguridad).

Si se alcanza un límite, Groq responde `429` y el plugin lo muestra en la
píldora de error. Espera a que se reinicie la ventana o pasa al plan Developer.
Precio publicado de pago: **$0,04/hora de audio** para `turbo` y **$0,111/hora**
para `large-v3`; 100 dictados de 15 s son ~25 min → ~$0,017 con turbo.

Los límites exactos de tu organización están en
[tu página de límites de Groq](https://console.groq.com/settings/limits) y en
las cabeceras `x-ratelimit-*`. Pueden cambiar; consulta también
[Rate Limits](https://console.groq.com/docs/rate-limits) y
[Speech to Text](https://console.groq.com/docs/speech-to-text).

---

## Privacidad y seguridad

- El audio se envía a **Groq** para transcribirlo. No es una función offline.
- La API key está en las credenciales del Host. El navegador nunca recibe su
  valor: `/health` solo devuelve `hasKey` y `/settings` solo estado/máscara. La
  página de ajustes envía la clave nueva al Host por la ruta local same-origin
  y no la registra en logs.
- El plugin no guarda audio ni transcripciones; no añade historial propio.
- El micrófono se libera (se paran las pistas) al terminar cada grabación.
- Las rutas rechazan peticiones con un `Origin`/`Sec-Fetch-Site` de terceros.
- El plugin no modifica el modelo ni los mensajes del agente: solo escribe en
  el borrador, igual que si pegaras el texto.
- Las preferencias de idioma/modelo/prompt se guardan en `localStorage` de este
  navegador; no contienen secretos.
- El audio se envía al Host de DSH que sirve la página. Si usas DSH en remoto,
  el audio viaja por esa conexión ya autenticada del mismo modo que el resto
  de la interfaz.

---

## Límites conocidos y solución de problemas

- Requiere internet y una API key de Groq con cuota.
- **No hay limpieza con LLM**: se inserta la transcripción de Whisper tal cual
  (con el prompt de vocabulario). No elimina muletillas ni reformatea.
- Solo funciona mientras la ventana de DSH tiene foco; no es un hotkey global.
- Si el compositor no está montado (por ejemplo, sin sesión abierta), no hay
  borrador donde insertar y el plugin no graba.
- La primera vez el sistema/navegador pedirá permiso de micrófono. Si el
  diálogo le quita el foco a la ventana, el arranque se cancela para no grabar
  sin querer: acepta el permiso, vuelve a la ventana y mantén AltGr otra vez
  (o usa el clic).
- Si la ventana pierde el foco o se oculta durante la grabación, esta se
  cancela y se avisa; una transcripción ya en curso termina y se inserta.
- Si el borrador cambia mientras hablas, el plugin reintenta insertar en el
  cursor actual; solo falla si el editor está bloqueado. El aviso lo indica.
- Si el icono no aparece: comprueba que el bundle esté activo en **Plugins** y
  recarga la ventana de DSH. Si no aparece **Configurar** en la fila, abre la
  página del bundle y vuelve a recargar; el slot se registra cuando la página de
  Plugins está disponible.
- Si el dictado dice «GROQ_API_KEY no está configurada», guarda tu clave en
  **Plugins → Dictado con AltGr → Configurar**.
- Si el micrófono da error de permiso: revisa los permisos de micrófono de
  Windows para aplicaciones de escritorio y el permiso del sitio en DSH.
- Si aparece un error `429`, es el límite de Groq. Si es `401`, revisa la key.
- Si un dictado es demasiado corto (<150 ms de audio), se descarta y se avisa.

---

## Cómo funciona (resumen)

```text
AltGr / clic ──► MediaRecorder (cliente)
                    │ POST /dsh-altgr-voice/transcribe?language=…&model=…&prompt=…
                    ▼
              Host del plugin en DSH (mismo webServer, sin servidor aparte)
                    │ Bearer GROQ_API_KEY (credenciales DSH)
                    ▼
              api.groq.com/openai/v1/audio/transcriptions
                    │
                    ▼
   inputActions.captureInsertion() + insertText() ◄── texto
```

Rutas internas registradas por el Host (solo same-origin/loopback):

- `GET /dsh-altgr-voice/health`
- `POST /dsh-altgr-voice/transcribe`
- `GET /dsh-altgr-voice/settings` — configuración por defecto y estado de la
  credencial, sin valor.
- `PUT /dsh-altgr-voice/settings/key` — guarda o quita la credencial.

La página de configuración se registra en el slot `plugins.row.config` con la
clave `dsh-altgr-voice#dsh-altgr-voice` (paquete#fila).

La guía completa de implementación —arquitectura, archivos, contratos de DSH,
cómo replicarlo en otra instalación o en otro Harness, pruebas y errores que
evitar— está en [IMPLEMENTACION.md](IMPLEMENTACION.md).

---

## Publicación

- Repositorio: <https://github.com/DevJuanP/dsh-altgr-voice>
- Topic: `dsh-plugin`
- Índice de este plugin (para Discover): <https://devjuanp.github.io/dsh-altgr-voice/index.json>
- El índice sigue el formato 1 de DSH: incluye la versión, el commit exacto de
  Git desde el que se instala y el rango `engines.dsh`.
- Listado en [DSH Plugin](https://dsh-plugin.org/) (descubrimiento por topic +
  declaración de listado).

Este plugin es de comunidad y no está afiliado a DeepSeek. DSH valida el
formato del índice y la compatibilidad del paquete, pero no audita el código de
los plugins de terceros; instala solo fuentes en las que confíes.

### Declaración de listado en DSH Plugin

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

---

## Archivos del plugin

| Archivo | Contenido |
|---|---|
| `index.js` | Host: rutas y resolución de la credencial |
| `routes.js` | Handlers de salud/transcripción, overrides y comprobación de origen |
| `settings.js` | Handlers de ajustes: estado de la credencial y guardar/quitar clave |
| `groq.js` | Cliente multipart de Groq y timeouts |
| `client.js` | Cliente: atajo AltGr, MediaRecorder, icono, estados, ajustes e inserción |
| `cordis.patch.yml` | Fila que inserta el bundle y su configuración |
| `icon.svg` | Icono del plugin (36×36) |
| `locale/*.json` | Títulos y descripciones para el gestor de plugins |
| `index.json` | Índice de plugin en formato 1 para Discover |
| `index.html` | Página estática del índice en GitHub Pages |
| `README.md` | Esta guía |
| `IMPLEMENTACION.md` | Guía de implementación y portabilidad |
| `LICENSE` | MIT |

## Desinstalar / desactivar

En **Plugins**, desactiva o elimina **Dictado con AltGr** y recarga la ventana.
El antiguo `@goodandready/dsh-voice` (si lo tienes) debe quedar desactivado
para evitar dos micrófonos y el conflicto con Alt.

## Licencia

MIT © 2026 DevJuanP. Ver [LICENSE](LICENSE).
