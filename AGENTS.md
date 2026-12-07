---
description: Reglas permanentes de arquitectura, diseño UI moderno con Tailwind CSS (Claro/Oscuro), seguridad financiera y uso de MCPs/Plugins para la construcción de WCAMBIOS 2.0.
---

# WCAMBIOS 2.0 — Reglas del Proyecto para Agentes (`AGENTS.md`)

Estas directrices son de cumplimiento obligatorio para cualquier modelo, orquestador o subagente que trabaje en este espacio de trabajo.

---

## 1. Estructura del Espacio de Trabajo y Código Local

- **`WCAMBIOS/` (SOLO LECTURA)**: Código legado de referencia (Google Apps Script `.gs` y vistas `.html`). **Nunca** modifiques, muevas ni elimines archivos dentro de `WCAMBIOS/`.
- **`wcambios-app/` (PROYECTO ACTIVO)**: Monorepo TypeScript construido desde cero que vive físicamente en este equipo local y se sincroniza con `https://github.com/wcambios/WCAMBIOS-APP.git`:
  - `packages/domain`: Lógica financiera pura, validaciones `zod`, parser de cuentas, recargas y plantillas WhatsApp (sin dependencias de UI ni HTTP).
  - `packages/ui`: Sistema de diseño moderno compartido entre Admin y Cliente en **Tailwind CSS v4** con soporte nativo Claro/Oscuro.
  - `apps/api`: Backend serverless por capas (`middlewares/`, `routes/`, `services/`, `repositories/`) en **Cloudflare Workers + Hono**.
  - `apps/admin`: **PWA Administrativa** completa en React + Vite (0 ms entre vistas, sin `<iframe>`).
  - `apps/cliente`: **PWA Pública de Clientes** en React + Vite (conectada estrictamente al backend).
- Mantén archivos modulares y legibles (**máximo ~180–220 líneas por componente o servicio**). Evita archivos monolíticos.

---

## 2. Diseño Moderno, Tailwind CSS v4 y Modos Claro / Oscuro

- **Motor de estilos exclusivo**: Usa **Tailwind CSS v4** en `packages/ui`, `apps/admin` y `apps/cliente`. Evita hojas CSS duplicadas o estilos inline salvo coordenadas dinámicas puntuales.
- **Modo Claro y Modo Oscuro obligatorios**:
  - Ambas PWAs (**Admin** y **Cliente**) deben incluir un **selector visible e intuitivo de Modo Claro / Modo Oscuro** dentro de la aplicación.
  - Configura variante por clase en Tailwind v4 (`@custom-variant dark (&:where(.dark, .dark *));`) gestionada por un `ThemeProvider` compartido en `packages/ui`, con persistencia en `localStorage`.
  - Al alternar entre tema Claro y Oscuro, actualiza dinámicamente `<meta name="theme-color">` para que la barra superior nativa de Android e iOS coincida con el tema activo de la PWA.
- **Estética Fintech Moderna**:
  - Usa tokens semánticos (`bg-app`, `bg-card`, `bg-input`, `text-primary`, `text-muted`, `border-subtle`) con contraste óptimo tanto a plena luz del día (**Modo Claro**: fondos limpios `#F8FAFC`/`#FFFFFF`, sombras suaves, bordes nítidos) como de noche (**Modo Oscuro**: superficies elegantes `#0B0F17`/`#151B26`, bordes translúcidos).
  - Aplica siempre `tabular-nums` en montos, tasas, porcentajes, tablas y calculadora matemática para alineación numérica perfecta.
  - Prioriza ergonomía móvil (*mobile-first*): áreas táctiles mínimas de `44px`, manejo limpio de foco/teclado móvil (`inputMode="decimal"`, cierre de teclado al cambiar opciones), transiciones suaves sin lag y `display: "standalone"` en el Web App Manifest.

---

## 3. Plugins, Servidores MCP y Protección de Datos en Producción

- **Cloudflare MCP (`cloudflare_cloudflare`)**:
  - Cuenta autenticada: `wcambios@gmail.com` (`account_id`: `ed40ce1980e7ccbe3b31ca71b1f11020`, subdominio Workers: `wcambios`).
  - Verifica endpoints y esquemas con `search` / `docs` antes de ejecutar cambios con `execute`.
  - En cada Worker habilita siempre `observability.enabled: true` y `observability.traces.enabled: true`, usa `compatibility_date` actual y mantén los tipos de bindings sincronizados (`D1`, `KV`, `Cron Triggers`).
  - Almacena los **6 PNGs publicitarios** y el snapshot rápido de tasas en **Cloudflare KV** (evita requerir R2 con tarjeta).
- **Google Sheets (`gsheets`) y Google Slides (`gslides`) — ESTRICTAMENTE `readonly`**:
  - Libro original: `1sSVDhS_v98InRScUHvTHTArKlc6nox8xGv8k-wFME4c`.
  - Presentación original: `1iws2oqtjfaFQAo8UldQWARKoqVpHMyFjOeEIUDwoUmE`.
  - **PROHIBIDO ejecutar comandos `mutate`** sobre estos documentos: úsalos únicamente en modo `readonly` para extraer los 6 fondos limpios, importar semillas/historiales y verificar paridad de cálculos.

---

## 4. Invariantes Financieras, Funcionales y de Seguridad

1. **Matemática pura en `number`**: En `packages/domain` y en `Cloudflare D1` todos los importes, tasas y porcentajes son números reales (`REAL` / `number`). Nunca mezcles cadenas con comas o puntos en cálculos; formatea únicamente en la capa de presentación.
2. **Paridad matemática 100%**:
   - **Binance P2P**: Consultas paralelas (`Promise.all`), validación de límites/liquidez (`surplusAmount`), promedio filtrado por desviación estándar muestral Z-Score ($\pm\sigma$) y promedio Top-5 VES (`BANK, Banesco, Provincial, Mercantil`).
   - **Dólares de referencia**: Consumo JSON resiliente (BCV Oficial, TRM Colombia, Blue/Oficial Argentina, CLP, PEN) con *fallback* automático al último valor válido en D1 y opción de *override* manual desde Admin.
   - **Matriz de tasas**: Respetar cálculo directo vs. invertido (`EC, US, PA, ES`), `ROUNDUP` diferenciado por país origen (`0` o `3` decimales) y ganancia real efectiva.
   - **Cotizador**: Soportar los 3 modos (`Enviar Origen`, `Recibir USD`, `Recibir Destino`), comisión `0,3%` Pago Móvil/Interbancario (`0.997` / `1.003`), redondeo `Math.ceil` según país y conmutador instantáneo **Dólar Paralelo / Dólar BCV**.
   - **Herramientas completas**: Conservar Calculadora Matemática integrada (50 registros, `%` contable, `()`, `000`, copiar/pegar e inyección al monto), Formateador de Cuentas (Venezuela 26 bancos + Pago Móvil + Perú + **copiado secuencial cada 300 ms** para historial de teclado móvil + agenda UUID), Recarga Móvil (`MROUND(CEIL(bs / tasa) + 400, 100)`), Generador nativo de los **6 PNGs cuadrados (`1080x1080` con `Montserrat` 800/900)** + `navigator.share`, Modo Tasas Inestables (`5, 10, 15, 30 min`) y espacio reservado para `Trading` en el menú *Más*.
3. **Frontera de Seguridad Admin vs. Cliente**:
   - **`apps/cliente`**: Jamás recibe ni almacena la matriz completa de tasas, márgenes ni precios USDT; solo consulta `POST /api/public/quote`.
   - **`apps/admin`**: Doble anillo obligatorio: **Clave Maestra de Administrador** (emite sesión JWT para `/api/admin/*`) + **PINes operativos de 6 dígitos** validados por hash seguro en el backend. **Nunca** escribas PINes ni claves maestras en texto plano en el repositorio.

---

## 5. Reglas de Terminal y Control de Versiones en Windows

- **Shell Windows PowerShell 5.1**: No uses operadores `&&` o `||` (usa `;` verificando `$LASTEXITCODE`) ni utilidades exclusivas de Bash (`rm -rf`, `grep`, `head`, `tail`); usa cmdlets nativos de PowerShell o scripts Node.
- **Git Local + GitHub**: Todo avance debe guardarse en disco local con commits atómicos y descriptivos vinculados al remoto `https://github.com/wcambios/WCAMBIOS-APP.git`.
