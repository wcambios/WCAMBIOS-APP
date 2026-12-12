# Manual de Arranque, Accesos Locales/Móviles y Entornos Cloudflare — WCAMBIOS 2.0

Este manual explica cómo encender todo el sistema con un solo clic después de apagar o reiniciar tu computadora, cómo abrir cada vista desde tu laptop y desde tu teléfono por Wi-Fi, y para qué sirve cada URL local y cada URL de Cloudflare.

---

## 1. Ejecutable de Arranque Rápido (Tras Apagar o Reiniciar la PC)

Cada vez que apagues, reinicies o restaures la computadora y quieras volver a probar o trabajar en **WCAMBIOS 2.0**:

1. Entra a la carpeta del proyecto: `wcambios-app\`
2. Haz **doble clic** en: [INICIAR_WCAMBIOS_LOCAL.bat](../INICIAR_WCAMBIOS_LOCAL.bat)

### ¿Qué hace este ejecutable automáticamente?

- Verifica que `Node.js` y `npm` estén disponibles (si es una carpeta recién restaurada sin `node_modules`, ejecuta `npm install` automáticamente).
- Ejecuta `npm run dev` ([scripts/dev-all.mjs](../scripts/dev-all.mjs)), que enciende los **3 servicios juntos** en una sola ventana:
  1. **`[API]`** — Backend Cloudflare Worker + base de datos D1 y KV locales en el puerto `8787`.
  2. **`[ADMIN]`** — PWA Administrativa en el puerto `5174` (abierta a la red Wi-Fi).
  3. **`[CLIENTE]`** — PWA Pública de Clientes en el puerto `5175` (abierta a la red Wi-Fi).
- Detecta automáticamente tu **IP actual de Wi-Fi** y te imprime en pantalla los enlaces listos para la laptop y el móvil.

> [!TIP]
> **Recarga instantánea (Hot Reload):** Mientras esa ventana siga abierta, **no tienes que ejecutar ningún comando adicional** cuando hagamos cambios en el diseño o en la lógica. Todo se actualiza solo en segundos tanto en tu laptop como en tu móvil.
>
> Para apagar los servidores al terminar, cierra la ventana o presiona **`Ctrl + C`**.

_(Alternativa desde terminal dentro de `wcambios-app/`: ejecutar `npm run dev`)._

---

## 2. Cómo Ingresar en Local desde la PC (Laptop)

Con el ejecutable encendido, abre tu navegador en la laptop y usa estas direcciones:

| Aplicación           | URL en PC                      | Puerto | Para qué sirve en desarrollo                                                 |
| :------------------- | :----------------------------- | :----- | :--------------------------------------------------------------------------- |
| **PWA Admin**        | `http://localhost:5174`        | `5174` | Revisar y operar el panel completo del administrador en vivo.                |
| **PWA Cliente**      | `http://localhost:5175`        | `5175` | Probar el cotizador público tal como lo verá el cliente final.               |
| **API Worker Local** | `http://127.0.0.1:8787/health` | `8787` | Comprobar que el backend local (`D1` + `KV` + rutas) responde `{"ok":true}`. |

> [!NOTE]
> **¿Por qué Cliente usa el puerto `5175` y no `5173`?**
> Porque en tu laptop el puerto `5173` estaba siendo usado por otro servidor Laravel Vite. Dejar WCAMBIOS Cliente fijo en `5175` evita choques con tus otros proyectos.

### Cómo recorrer cada vista dentro de `http://localhost:5174` (Admin)

1. **Pantalla de acceso:** Ingresa tu **Clave Maestra de Administrador** (guardada de forma local y privada en `apps/api/.dev.vars`, nunca en el código fuente) y entra al panel.
2. **Barra inferior (5 botones principales):**
   - **Cotizar** → Calculadora Admin en 0 ms + botón **Calculadora** (pad matemático de 50 registros con `%`, `()`, `000` e inyección directa al monto).
   - **Actualizar** → Centro de control: _Sync Binance_ (`PIN General`), _Historial P2P_, _Precios USDT_, _Limpiar Manual_ (`PIN General`), _Tasas Inestables 5/10/15/30 min_ (`PIN General`), _Publicar Matriz Completa_ (`PIN General`) y tarjetas por país (`CHILE`, `VENEZUELA`, `COLOMBIA`, `PERU`, `ARGENTINA`, `ECUADOR`, `EEUU`, `PANAMA`; publicar Perú pide `PIN Perú`).
   - **Publicidad** → Renderiza con Canvas los 6 PNGs `1080×1080` sobre tus plantillas (`Generar y Guardar 6 PNGs` pide `PIN General`) con botones de descarga y compartir.
   - **Formatear** → Parser automático de cuentas Venezuela/Perú, copiado secuencial cada 300 ms para teclado móvil y agenda CRUD guardada en D1.
   - **Más** → Abre el menú modal con:
     - **Tasas del Día** (resumen por origen + envío a WhatsApp).
     - **Ajustes y Dólares** (BCV/Paralelo/TRM con override manual, Recargas Móviles Venezuela en CLP, notas de flyers y filtros P2P).
     - **Trading (`F_TRADING`)** (espacio reservado para el módulo futuro).

### Cómo usar `http://localhost:5175` (Cliente)

- No pide contraseña ni Clave Maestra.
- Selecciona **País Origen**, **País Destino**, **Tipo de Operación** (`Enviar`, `Recibir USD` o `Recibir Destino`), escribe el monto y prueba el switch **Dólar Paralelo / Dólar BCV**, el desglose **Pago Móvil 0,3%** y el botón **Enviar por WhatsApp**.
- Incluye también en la cabecera superior el botón de **Modo Claro / Modo Oscuro**.

---

## 3. Cómo Ingresar en Local desde el Móvil (Misma Red Wi-Fi)

Para probar la experiencia táctil real en tu teléfono Android o iPhone antes de subir cambios a Cloudflare:

1. Asegúrate de que tu **laptop** y tu **móvil** estén conectados a la **misma red Wi-Fi**.
2. En la consola del ejecutable [INICIAR_WCAMBIOS_LOCAL.bat](../INICIAR_WCAMBIOS_LOCAL.bat) verás impresa la IP de tu laptop (actualmente **`192.168.1.150`**).
3. Abre Chrome (Android) o Safari (iPhone) y entra a:
   - **PWA Admin en Móvil:** `http://192.168.1.150:5174`
   - **PWA Cliente en Móvil:** `http://192.168.1.150:5175`

### ¿Por qué el móvil funciona sin conectar el puerto `8787`?

Ambos servidores Vite tienen configurado un **proxy interno `/api` → `http://127.0.0.1:8787`**. Cuando tu teléfono pide cotizaciones o inicia sesión desde `http://192.168.1.150:5174` o `:5175`, Vite reenvía la petición internamente al backend local en tu laptop sin problemas de CORS ni configuración adicional.

### Si el móvil no logra abrir la página (`192.168.1.150`)

1. **Cambia la IP si reiniciaste el router:** Revisa la línea `=== WCAMBIOS 2.0 Dev Servers (Wi-Fi IP: ...) ===` al abrir el `.bat` y usa esa IP nueva si cambió.
2. **Firewall de Windows:** En Windows, verifica que tu conexión Wi-Fi actual esté marcada como **Red privada** (no Pública), o permite el tráfico entrante para los puertos **TCP `5174` y `5175`** en _Firewall de Windows Defender_.

---

## 4. Direcciones de Producción en Cloudflare (`workers.dev` y `pages.dev`)

Cuando desplegamos el sistema a internet usando Cloudflare, existen **3 direcciones permanentes con HTTPS gratuito**. Sirven para lo siguiente:

| Entorno / Servicio        | Dirección en Cloudflare                     | ¿Para qué sirve y quién la usa?                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| :------------------------ | :------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **API Worker (Backend)**  | `https://wcambios-api.wcambios.workers.dev` | Es el **cerebro único en la nube**. Atiende `/api/public/*` y `/api/admin/*`, lee/escribe la base real **D1 (`wcambios-db`)**, lee la caché rápida **KV (`wcambios-kv`)**, corre el Cron cada 5 minutos del _Modo Inestable_ y guarda encriptados los **4 secretos** (`MASTER_ADMIN_KEY`, `PIN_GENERAL`, `PIN_PERU`, `JWT_SECRET`) cargados desde `apps/api/.dev.vars`. **Los usuarios nunca abren esta URL directamente en el navegador**: las PWAs se conectan a ella por debajo. |
| **PWA Cliente (Pública)** | `https://wcambios-cliente.pages.dev`        | Es el **enlace público que compartes con tus clientes** para que coticen e instalen la app en Android e iPhone. Está compilada apuntando a `wcambios-api.wcambios.workers.dev` y jamás descarga ni ve tus márgenes, precios USDT ni matriz completa.                                                                                                                                                                                                                                |
| **PWA Admin (Privada)**   | `https://wcambios-admin.pages.dev`          | Es el **enlace privado para ti y tu equipo** para operar e instalar la app administrativa en el teléfono. Exige la **Clave Maestra** al entrar y los **PINes de 6 dígitos** en operaciones críticas.                                                                                                                                                                                                                                                                                |

### Diferencia entre Entorno Local y Entorno Cloudflare

- **En Local (`localhost` / `192.168.1.150`):** Todo corre dentro de tu laptop usando tu **D1 y KV locales de prueba** y tus secretos de `apps/api/.dev.vars`. Es ideal para probar diseños y cambios sin afectar a los clientes reales.
- **En Cloudflare (`*.workers.dev` y `*.pages.dev`):** Corre 24/7 en los servidores globales de Cloudflare con HTTPS real, obligatorio para poder **instalar las PWAs** en Android y iOS desde internet.

### Cómo subir tus cambios aprobados a Cloudflare y GitHub

Cuando terminemos de ajustar lo que quieras en local y des el visto bueno para publicar a producción, abre PowerShell dentro de `wcambios-app/` y ejecuta:

```powershell
.\scripts\deploy-cloudflare.ps1
git push -u origin main
```

1. [scripts/deploy-cloudflare.ps1](../scripts/deploy-cloudflare.ps1) autentica `wrangler` (si hace falta), sube el Worker `wcambios-api`, carga de forma silenciosa los 4 secretos de `apps/api/.dev.vars`, compila ambas PWAs apuntando a `https://wcambios-api.wcambios.workers.dev` y despliega `wcambios-cliente` y `wcambios-admin` en Pages.
2. `git push -u origin main` sincroniza todos tus commits locales con tu repositorio privado en GitHub (`https://github.com/wcambios/WCAMBIOS-APP.git`).

---

## 5. Mapa Rápido de Archivos Clave

- **Ejecutable local:** [INICIAR_WCAMBIOS_LOCAL.bat](../INICIAR_WCAMBIOS_LOCAL.bat)
- **Orquestador dev (`npm run dev`):** [scripts/dev-all.mjs](../scripts/dev-all.mjs)
- **Despliegue completo a Cloudflare:** [scripts/deploy-cloudflare.ps1](../scripts/deploy-cloudflare.ps1)
- **Vistas Cliente:** [apps/cliente/src/App.tsx](../apps/cliente/src/App.tsx)
- **Vistas Admin:** [apps/admin/src/App.tsx](../apps/admin/src/App.tsx) y `apps/admin/src/features/`
- **UI Compartida Tailwind v4:** [packages/ui/src/](../packages/ui/src)
- **Motor Financiero:** [packages/domain/src/](../packages/domain/src)
- **Backend API Worker:** [apps/api/src/index.ts](../apps/api/src/index.ts)
