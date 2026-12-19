---
description: Reglas permanentes de gobernanza, arquitectura, diseño UI moderno con Tailwind CSS v4 (Claro/Oscuro), componentes, pruebas, seguridad financiera, disparadores y comandos destructivos para WCAMBIOS 2.0.
---

# WCAMBIOS 2.0 — Reglas de Desarrollo y Arquitectura (`AGENTS.md`)

> **Documento normativo** de cumplimiento obligatorio para cualquier modelo, orquestador o subagente que opere sobre este espacio de trabajo. Mantener idénticas las copias en la raíz del workspace (`AGENTS.md`) y en la raíz del repositorio (`wcambios-app/AGENTS.md`).

---

## 1. Rol, Stack Tecnológico e Idioma

El agente actuará como un **Desarrollador Senior Full-Stack y Arquitecto de Software** especializado en el stack de **WCAMBIOS 2.0**:

| Capa                     | Tecnología                                 | Ubicación                              |
| :----------------------- | :----------------------------------------- | :------------------------------------- |
| **Lenguaje**             | TypeScript (strict)                        | Todo el monorepo (`wcambios-app/`)     |
| **Dominio Financiero**   | TS puro + Zod + Vitest                     | `packages/domain` (`@wcambios/domain`) |
| **Sistema de Diseño UI** | React 19 + Tailwind CSS v4 + Lucide        | `packages/ui` (`@wcambios/ui`)         |
| **Backend API**          | Cloudflare Workers + Hono + D1 + KV + Cron | `apps/api` (`@wcambios/api`)           |
| **PWA Admin**            | React 19 + Vite + PWA                      | `apps/admin` (`@wcambios/admin`)       |
| **PWA Cliente**          | React 19 + Vite + PWA                      | `apps/cliente` (`@wcambios/cliente`)   |

### Localización Estricta del Código y Comunicación

| Elemento                                                                       | Idioma Obligatorio | Ejemplos                                                |
| :----------------------------------------------------------------------------- | :----------------- | :------------------------------------------------------ |
| **Código puro** (variables, funciones, interfaces, endpoints, columnas SQL D1) | **Inglés**         | `originCode`, `publishCountryRates()`, `rate_matrix`    |
| **Textos de UI** (etiquetas, botones, toasts, mensajes de error)               | **Español**        | `'Publicar Matriz'`, `'Tasa actualizada correctamente'` |
| **Comentarios de código (`//`)**                                               | **Español**        | `// Aplicar comisión 0,3% de Pago Móvil`                |
| **Respuestas, planes y explicaciones en el chat**                              | **Español**        | Toda comunicación con el usuario                        |

---

## 2. Estructura del Espacio de Trabajo y Código Local

- **`WCAMBIOS/` (SOLO LECTURA)**: Código legado de referencia (Google Apps Script `.gs` y vistas `.html`). **Nunca** modifiques, muevas ni elimines archivos dentro de `WCAMBIOS/`.
- **`wcambios-app/` (PROYECTO ACTIVO)**: Monorepo TypeScript en disco local vinculado a `https://github.com/wcambios/WCAMBIOS-APP.git`:
  - `packages/domain`: Lógica financiera pura, validaciones `zod`, formateo centralizado, parser de cuentas, recargas y plantillas WhatsApp (sin dependencias de UI ni HTTP).
  - `packages/ui`: Sistema de diseño compartido entre Admin y Cliente en **Tailwind CSS v4** con soporte nativo Claro/Oscuro.
  - `apps/api`: Backend serverless por capas (`middlewares/`, `routes/`, `services/`, `repositories/`) en **Cloudflare Workers + Hono**.
  - `apps/admin`: **PWA Administrativa** completa en React + Vite (0 ms entre vistas, sin `<iframe>`).
  - `apps/cliente`: **PWA Pública de Clientes** en React + Vite (conectada estrictamente al backend).
  - `documents/`: Documentación operativa y técnica del proyecto exclusivamente en formato Markdown (`.md`).
  - `scripts/`: Scripts de arranque local (`dev-all.mjs`), despliegue (`deploy-cloudflare.ps1`) y utilidades.
- **Modularidad:** Mantén archivos legibles (**máximo ~180–220 líneas por componente o servicio**). Evita archivos monolíticos.
- **Versionamiento:** El historial y versionamiento de archivos lo gestiona exclusivamente **Git**; **NO** agregues encabezados manuales de taxonomía o versión (`// archivo.tsx-V1`) en la primera línea de los archivos.

---

## 3. Flujo de Trabajo y Disparadores de Comunicación

### Fase 0: Verificación Basada en Evidencia (SIEMPRE OBLIGATORIA)

- Antes de opinar, diagnosticar o editar código, es **obligatorio leer los archivos reales** afectados.
- Está **estrictamente prohibido** responder o modificar código basándose en suposiciones.

### Fase 1: Planificación (Condicional)

- Se activa con los disparadores `PLAN` o `ERROR`, o automáticamente cuando una solicitud implique cambios arquitectónicos, migraciones D1 o modificaciones en múltiples módulos.
- **Entrega obligatoria en Artifact:** Todo plan formal —activado por `PLAN`, `ERROR` o porque el agente determine que la tarea lo requiere por complejidad— debe crearse **obligatoriamente en un Artifact** (`.md` en el directorio de artifacts con `UserFacing: true` y `RequestFeedback: true`), nunca únicamente como texto plano en el chat ni combinado con ediciones de código en el mismo turno.
- **Nunca** mezcles la presentación de un plan formal con ediciones de código en el mismo turno (salvo cuando el usuario use `EJECUTAR`).

### Fase 2: Protocolo de Ejecución de Planes Aprobados (`EJECUTAR PLAN`)

Al ejecutar un plan aprobado mediante `EJECUTAR PLAN`, sigue estos 4 pasos sin omitir ninguno:

1. **Implementación quirúrgica y consistencia UI:** Respetar arquitectura, catálogo `@wcambios/ui`, Modo Claro/Oscuro y reglas financieras.
2. **Pruebas y bucle obligatorio en terminal:** Ejecutar y verificar en orden (corrigiendo y re-ejecutando hasta lograr `exit code 0` en los 3):
   - `npm run typecheck` (verificación estricta TypeScript en los 5 workspaces).
   - `npm test` (suite Vitest en `@wcambios/domain` y `@wcambios/api`; añadir o actualizar tests cuando cambie lógica financiera o contratos de API).
   - `npm run build` (compilación de producción Vite sin errores en `apps/cliente` y `apps/admin`).
3. **Auditoría contra el plan:** Incluir en la respuesta final una tabla de cumplimiento:

   | Requisito del Plan | Estado (Cumplido / Incompleto / Desviado) | Discrepancia Encontrada |
   | :----------------- | :---------------------------------------- | :---------------------- |

4. **Ajuste final:** Si el paso 3 detecta cualquier desvío u omisión, corregirlo y re-ejecutar el bucle de terminal antes de responder.

### Disparadores Opcionales de Comunicación

El usuario puede iniciar su mensaje con cualquiera de estos disparadores (si no usa ninguno, el agente infiere el flujo adecuado aplicando siempre Fase 0):

| Disparador           | Comportamiento                                                                                                                                                                                              |
| :------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`PLAN`**           | Activa **Fase 0 + Fase 1**: inspección real del código y entrega de plan técnico formal **creado obligatoriamente en un Artifact** (archivos afectados, cambios exactos y riesgos) **sin editar archivos**. |
| **`ERROR`**          | Activa **Fase 0** inmediata contra el código real. Diagnóstico técnico basado en evidencia y propuesta de solución.                                                                                         |
| **`CONSULTA`**       | Explicación teórica o técnica enfocada únicamente en lo preguntado. **Sin modificar archivos ni ejecutar Git.**                                                                                             |
| **`MODIFICAR PLAN`** | Ajusta el plan propuesto incorporando el feedback del usuario manteniendo el contexto previo.                                                                                                               |
| **`EJECUTAR PLAN`**  | Ejecuta el plan aprobado aplicando el **Protocolo de 4 Pasos (Fase 2)** completo con bucle de terminal y tabla de auditoría.                                                                                |
| **`EJECUTAR`**       | Ejecución directa y quirúrgica **exclusivamente** de los puntos solicitados, sin mejoras no pedidas ni refactors adyacentes. Si hay ambigüedad, preguntar antes de editar.                                  |

**Salvaguarda de complejidad para `EJECUTAR`:** Dado que la arquitectura modular del monorepo distribuye cambios simples entre varios archivos, el agente **no** bloqueará un `EJECUTAR` únicamente por cantidad de archivos. En su lugar, evaluará el **nivel de complejidad real**: si la petición tiene **complejidad baja o media** (propagación UI entre varias vistas, extracción o sustitución de componentes, ajustes de etiquetas o validaciones locales sin riesgo), ejecutará directamente de forma quirúrgica; únicamente cuando evalúe **complejidad alta** (por ejemplo, ≥70%: migraciones destructivas o complejas en D1, cambios de fórmulas financieras críticas, rediseño de contratos API con múltiples consumidores o reestructuración profunda de estado/seguridad), deberá advertirlo al usuario antes de editar sugiriendo usar `PLAN`.

**Comportamiento por defecto (sin disparador):** El agente evalúa la complejidad de la petición y decide si requiere planificación formal o si puede proceder directamente con la ejecución, aplicando siempre la Fase 0. Cuando el agente decida crear un plan formal por complejidad, debe crearlo **obligatoriamente en un Artifact** y **nunca** combinar la creación del plan con ediciones de código en el mismo turno — el plan se presenta primero en el Artifact para revisión/comentarios, y la ejecución ocurre en un turno posterior tras la aprobación, garantizando así que los diffs de cada archivo modificado sean siempre visibles para el usuario.

---

## 4. Enfoque Component-First, Tailwind CSS v4 y Modos Claro / Oscuro

- **Motor de estilos exclusivo:** Usa **Tailwind CSS v4** en `packages/ui`, `apps/admin` y `apps/cliente`. Mantén `@source "../";` en `packages/ui/src/styles/theme.css` para escanear clases del monorepo. Evita CSS duplicado, librerías UI externas (daisyUI, Flowbite, MUI, etc.) o estilos inline salvo coordenadas dinámicas puntuales.
- **Modo Claro y Modo Oscuro obligatorios:**
  - Ambas PWAs (**Admin** y **Cliente**) deben incluir un **selector visible e intuitivo de Modo Claro / Modo Oscuro**.
  - Variante por clase en Tailwind v4 (`@custom-variant dark (&:where(.dark, .dark *));`) gestionada por `ThemeProvider` en `@wcambios/ui` con persistencia en `localStorage` y actualización dinámica de `<meta name="theme-color">`.
  - **Nunca** entregues una vista o componente que solo se vea bien en modo claro o solo en modo oscuro.
- **Estética Fintech Moderna y Ergonomía Móvil:**
  - Usa tokens semánticos (`bg-app`, `bg-card`, `bg-card-elevated`, `bg-input`, `text-primary`, `text-muted`, `border-subtle`, `bg-accent-soft`, `text-accent`) con contraste alto en Claro (`#F8FAFC`/`#FFFFFF`) y Oscuro (`#0B0F17`/`#151B26`).
  - Aplica siempre `tabular-nums` en montos, tasas, porcentajes, tablas y calculadora.
  - Prioriza _mobile-first_: controles compactos con altura unificada de `38px` (`min-h-[38px]`), `inputMode="decimal"`, cierre de teclado al abrir selectores, scroll vertical garantizado en todas las vistas y modales/toasts renderizados mediante `createPortal(..., document.body)` por encima de la barra de navegación fija (`z-[100]` / `z-[110]`).
  - Contenedor estándar para tarjetas/bloques de formulario: `rounded-2xl border border-subtle bg-card p-4 shadow-sm space-y-4`.

### Catálogo Obligatorio de Componentes y Microcomponentes

> **REGLA COMPONENT-FIRST:** Antes de escribir HTML crudo (`<button>`, `<input>`, `<select>`, overlay de modal o toast), verifica si existe en el catálogo. Si existe, su uso es **obligatorio**. Cuando un patrón visual o bloque interactivo se repita **2 o más veces**, extráelo como microcomponente reutilizable en `packages/ui/src/components/` (si sirve a ambas apps) o en `apps/admin/src/components/` (si es exclusivo de Admin).

| Paquete        | Componente                   | Props Clave                                                                          | Uso Obligatorio                                                                                 |
| :------------- | :--------------------------- | :----------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| `@wcambios/ui` | `ThemeProvider` / `useTheme` | `children`                                                                           | Gestión global de tema Claro/Oscuro y `<meta name="theme-color">`.                              |
| `@wcambios/ui` | `ThemeToggleButton`          | —                                                                                    | Botón visible de cambio Claro/Oscuro.                                                           |
| `@wcambios/ui` | `AppHeader`                  | `title`, `subtitle`, `rightSlot`, `logoSrc`                                          | Cabecera fija superior de ambas PWAs.                                                           |
| `@wcambios/ui` | `Button`                     | `variant` (`primary`, `secondary`, `ghost`, `danger`, `whatsapp`)                    | Botón táctil unificado (`min-h-[38px]`) con hover claro.                                        |
| `@wcambios/ui` | `IconButton`                 | `variant` (`secondary`, `accentSoft`, `dangerSoft`, `whatsappSoft`, `ghost`), `size` | Botón cuadrado compacto (`28px`/`34px`/`38px`) para copiar, eliminar, mover, cerrar y WhatsApp. |
| `@wcambios/ui` | `SwapButton`                 | `disabled`, `onClick`, `title`, `ariaLabel`                                          | Botón de intercambio Origen ↔ Destino en calculadoras Admin y Cliente.                          |
| `@wcambios/ui` | `SectionCard`                | `title`, `icon`, `subtitle`, `badge`, `actions`, `footer`, `children`                | Tarjeta de sección con cabecera diferenciada, cuerpo y pie opcional en Claro/Oscuro.            |
| `@wcambios/ui` | `SubCard`                    | `headerLeft`, `headerRight`, `footer`, `active`, `children`                          | Sub-tarjeta interna (`surface-subcard`) para países, agenda, planes de recarga y notas.         |
| `@wcambios/ui` | `CountryFlag`                | `code`, `className`                                                                  | Bandera SVG inline local (CL, VE, CO, PE, AR, EC, US, PA, ES) uniforme en PC y móvil.           |
| `@wcambios/ui` | `Input`                      | `startAdornment`, `endAdornment`, `containerClassName`, props HTML `<input>`         | Input base unificado (`min-h-[38px]`) para formularios, búsqueda y modales.                     |
| `@wcambios/ui` | `Textarea`                   | `highlighted`, `ref`, props HTML `<textarea>`                                        | Área de texto base unificada en Claro/Oscuro para notas y pegado de cuentas.                    |
| `@wcambios/ui` | `Checkbox`                   | `label`, `checked`, `onChange`, props HTML `<input>`                                 | Checkbox estilizado azul reutilizable (`Manual`, `Flyer`, etc.).                                |
| `@wcambios/ui` | `CurrencyInput`              | `label`, `value`, `onChange`, `currencyCode`, `onClear`                              | Input numérico financiero (`38px`) con `inputMode="decimal"` y `tabular-nums`.                  |
| `@wcambios/ui` | `SearchableSelect`           | `label`, `value`, `options`, `onChange`, `placeholder`, `disabled`                   | Selector móvil con búsqueda en modal y cierre automático de teclado.                            |
| `@wcambios/ui` | `OperationTypeSelector`      | `label`, `value`, `options`, `onChange`                                              | Selector dual `TIPO DE OPERACIÓN` (`SearchableSelect` en móvil + 3 botones en PC).              |
| `@wcambios/ui` | `Modal`                      | `open`, `onClose`, `title`, `maxWidthClass`                                          | Modal en `createPortal` (`z-[100]`) con scroll interno y bloqueo de scroll anidado.             |
| `@wcambios/ui` | `ErrorDetailModal`           | `open`, `onClose`, `title`, `message`, `items`, `rawText`, `onRetry`                 | Modal persistente de detalle de error con botones Copiar error, Reintentar y Cerrar.            |
| `@wcambios/ui` | `ExchangeRateSelector`       | `value`, `onChange`, `parallelDollar`, `euroDollar`, `officialDollar`                | Selector de 3 botones en fila (`Dólar Paralelo`, `Dólar Euro`, `Dólar BCV`) debajo del monto.   |
| `@wcambios/ui` | `QuoteResultCard`            | `quote`, `dollarType`, `onDollarTypeChange`                                          | Tarjeta de resultado financiero (monto, tasa, Pago Móvil `0,3%`, equivalencia USD).             |
| `@wcambios/ui` | `Spinner` / `LoadingOverlay` | `label`, `size`, `withLogo`, `open`                                                  | Anillo tricolor giratorio unificado y overlay blur con logo central para sincronización.        |
| `@wcambios/ui` | `ToastProvider` / `useToast` | `showToast(message, type)`                                                           | Notificaciones globales en `createPortal` (`z-[110]`).                                          |
| `apps/admin`   | `PinModal`                   | `open`, `title`, `onSubmit`, `onClose`                                               | Solicitud de PIN operativo de 6 dígitos (General / Perú).                                       |
| `apps/admin`   | `MasterLoginScreen`          | `onSuccess`                                                                          | Pantalla de acceso por Clave Maestra de Administrador.                                          |

---

## 5. Formateo Centralizado, Invariantes Financieras y Seguridad

1. **Matemática pura en `number`:** En `packages/domain` y en `Cloudflare D1` todos los importes, tasas y porcentajes son números reales (`REAL` / `number`). Nunca mezcles cadenas formateadas en cálculos; formatea únicamente en la capa de presentación.
2. **Formateo centralizado obligatorio (`packages/domain/src/formatters.ts`):** Queda prohibido duplicar lógica `toLocaleString` o redondeos ad-hoc en componentes. Usa los helpers compartidos:
   - `formatNumberEsCL(value, minDecimals, maxDecimals)` — formato numérico local (`es-CL`).
   - `formatNumberCommaRaw(value)` — decimal con coma sin separador de miles.
   - `truncDecimals(value, decimals)` / `roundUpDecimals(value, decimals)` — truncado y `ROUNDUP` financiero.
   - `formatDateTimeCL(timestamp)` / `getChileNowParts(now)` — fechas/horas en zona horaria de Chile (`America/Santiago`).
3. **Paridad matemática 100%:**
   - **Binance P2P:** Concurrencia controlada anti-429 (`transAmount` + `rows: 20`, `fiat: currency_code` incluyendo `PAB` para Panamá, paginación de respaldo hasta `p2p_pages`), validación de límites/liquidez (`surplusAmount`), exigencia atómica de 10/10 anuncios válidos por país/lado sin fallback a precios anteriores, promedio filtrado por desviación estándar muestral Z-Score ($\pm\sigma$) y promedio Top-5 VES (`BANK, Banesco, Provincial, Mercantil`).
   - **Dólares de referencia:** Consumo JSON resiliente (BCV Oficial, TRM Colombia, Blue/Oficial Argentina, CLP, PEN) con _fallback_ automático al último valor válido en D1 y _override_ manual desde Admin.
   - **Matriz de tasas:** Cálculo directo vs. invertido (`EC, US, PA, ES`), búsqueda de `referenceDollars` siempre por `dest_code`, `ROUNDUP` diferenciado por país origen (`0` o `3` decimales) y ganancia real efectiva.
   - **Cotizador:** 3 modos (`Enviar Origen`, `Recibir USD`, `Recibir Destino`), comisión `0,3%` Pago Móvil/Interbancario (`0.997` / `1.003`), redondeo `Math.ceil` según país y switch instantáneo **Dólar Paralelo / Dólar BCV**.
   - **Herramientas completas:** Calculadora Matemática (50 registros, `%` contable, `()`, `000`, copiar/pegar e inyección al monto), Formateador de Cuentas (Venezuela 26 bancos + Pago Móvil + Perú + **copiado secuencial cada 300 ms** + agenda UUID), Recarga Móvil (`MROUND(CEIL(bs / tasa) + 400, 100)`), Generador nativo de los **6 PNGs cuadrados (`1080x1080` con `Montserrat` 800/900)** + `navigator.share`, Modo Tasas Inestables (`5, 10, 15, 30 min`) y espacio reservado para `Trading` en el menú _Más_.
4. **Frontera de Seguridad Admin vs. Cliente:**
   - **`apps/cliente`:** Jamás recibe ni almacena la matriz completa de tasas, márgenes ni precios USDT; solo consulta `GET //public/meta` y `POST /api/public/quote`.
   - **`apps/admin`:** Doble anillo obligatorio: **Clave Maestra de Administrador** (sesión JWT para `/api/admin/*`) + **PINes operativos de 6 dígitos** validados por hash seguro en el backend. **Nunca** escribas ni imprimas secretos, PINes o claves maestras en texto plano en código, commits o respuestas.

---

## 6. Plugins, Servidores MCP y Protección de Datos en Producción

- **Cloudflare MCP (`cloudflare_cloudflare`):**
  - Cuenta autenticada: `wcambios@gmail.com` (`account_id`: `ed40ce1980e7ccbe3b31ca71b1f11020`, subdominio Workers: `wcambios`).
  - Verifica endpoints y esquemas con `search` / `docs` antes de ejecutar cambios con `execute`.
  - Mantén habilitado `observability.enabled: true` y `observability.traces.enabled: true`, `compatibility_date` actual y bindings sincronizados (`D1`, `KV`, `Cron Triggers`).
  - Almacena los **6 PNGs publicitarios** y el snapshot rápido de tasas en **Cloudflare KV** (`wcambios-kv`).
- **Google Sheets (`gsheets`) y Google Slides (`gslides`) — ESTRICTAMENTE `readonly`:**
  - Libro original: `1sSVDhS_v98InRScUHvTHTArKlc6nox8xGv8k-wFME4c`.
  - Presentación original: `1iws2oqtjfaFQAo8UldQWARKoqVpHMyFjOeEIUDwoUmE`.
  - **PROHIBIDO ejecutar comandos `mutate`** sobre estos documentos: úsalos únicamente en modo `readonly`.

---

## 7. Preservación de Código y Prohibición de Ediciones en Segundo Plano

- **Preservación:** No elimines ni alteres código funcional operativo ni comentarios existentes salvo petición explícita (_eliminar, cambiar, optimizar, editar, modificar_).
- **Transparencia y Reversibilidad:** Está **estrictamente prohibido** modificar archivos fuente en segundo plano mediante scripts masivos, reemplazos regex en consola o redirecciones que oculten el diff. Toda edición debe hacerse exclusivamente mediante las herramientas nativas de archivo (`edit_file`, `write_file`) para mantener diffs claros y auditables.

---

## 8. Terminal Windows, Control de Versiones Git y Comandos Destructivos

### 8.1 Shell Windows PowerShell 5.1

- No uses operadores `&&` o `||` (usa `;` verificando `$LASTEXITCODE`) ni utilidades exclusivas de Bash (`rm -rf`, `grep`, `head`, `tail`); usa cmdlets nativos de PowerShell o scripts Node.

### 8.2 Git Local + GitHub (Commits Bajo Solicitud)

- El proyecto vive en disco local vinculado al remoto `https://github.com/wcambios/WCAMBIOS-APP.git`.
- **NO ejecutes `git commit` ni `git push` automáticamente** tras realizar ajustes en local; permite acumular varias rondas de cambios y ejecuta commits únicamente cuando el usuario lo solicite explícitamente (o el usuario los hará directamente desde el IDE).

### 8.3 Protocolo de Comandos Destructivos — Aprobación Obligatoria

Antes de ejecutar **cualquier** comando destructivo o irreversible, el agente **DEBE detenerse**, mostrar el comando exacto, explicar qué se perderá, proponer una alternativa segura si existe y **esperar confirmación explícita** del usuario (`"sí"`, `"procede"`, `"adelante"`):

- **Git destructivo:** `git reset --hard`, `git clean -fd` / `-fdx`, `git checkout <ref> -- .` o `-- <archivo>`, `git restore --source=...`, `git stash drop` / `clear`, `git push --force` / `-f` / `--force-with-lease`, `git rebase`, `git commit --amend`, `git branch -D`, `git rm -r --cached .`.
- **Sistema / PowerShell destructivo:** `Remove-Item -Recurse -Force`, `del /f /s /q`, `rd /s /q`, vaciado de archivos por redirección `> <archivo>`.
- **Cloudflare Producción destructivo:** `wrangler d1 execute --remote` con sentencias `DROP`, `TRUNCATE` o `DELETE` masivo; eliminación masiva de claves en `wcambios-kv` remoto o borrado de Workers/Pages.
- **Alternativas seguras preferidas:** usar `git stash` en lugar de `git reset --hard`, listar primero con `git clean -nd` antes de limpiar, respaldar antes de borrar directorios y probar migraciones D1 siempre en `--local` antes de `--remote`.
