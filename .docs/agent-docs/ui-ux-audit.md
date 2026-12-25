# AUDITORIA UI/UX DE GITDESKTOP-FORK

## RESUMEN

- **última revisión:** 2026-12-25 (sesión 2).
- **estado general:** el tema enki está aplicado y la interfaz es coherente. la sesión 2 ha corregido sobre todo un defecto transversal (la regla de minúsculas alteraba el contenido de la persona usuaria y de git), el contraste de los colores de estado y varios acabados. quedan pantallas que solo se han visto en parte y decisiones tuyas en «en duda».
- **referencias de diseño:** `.docs/tema-diseno-estilo-enki.md` (lenguaje visual), `gitdesktop-app/src/App.css` (tokens y utilidades), `gitdesktop-app/.claude/rules/frontend.md` y la skill `gd-conventions`. la carpeta `.docs/agent-skills/` no existe; las skills están en `.docs/skills/` y `gitdesktop-app/.claude/skills/`.
- **regla de mayúsculas vigente:** la interfaz propia va en minúsculas; el contenido (rutas, diffs, ramas, repositorios, títulos, comentarios, texto escrito y errores) se muestra tal cual. se marca con la clase `verbatim` o con `font-mono`.

### SKILLS DE LA SESION 2

| skill | uso | motivo |
| --- | --- | --- |
| `gd-conventions` | aplicada | invariantes de frontend, changelog y verificación |
| `impeccable` (registro *product* y *polish*) | aplicada | criterios de acabado; su script `context.mjs` no se ejecutó |
| `web-design-guidelines` | aplicada | accesibilidad, foco, texto largo; su *title case* cede ante la convención del proyecto |
| `frontend-design` | aplicada en parte | subordinada a enki (tipografía y estética ya fijadas) |
| `vercel-react-best-practices` | aplicada en parte | sin cambios de rendimiento de calado |
| `shadcn` | no aplica | no se añaden primitivas y las de `src/components/ui/` no se editan |
| `vercel-composition-patterns` | no aplica | no se refactorizan api de componentes |
| `vercel-react-view-transitions` | no aplica | no se añaden transiciones; se conserva la existente de 180 ms |
| `writing-guidelines` | aplicada en parte | solo microcopy y documentación; lo específico de vercel no aplica |

### METODO DE VERIFICACION

la ventana nativa de tauri no se puede manejar desde la sesión, así que la revisión visual usa la app de vite con la ipc de tauri simulada, en **firefox headless + webdriver bidi**. en la sesión 1 se usó además webkitgtk fuera de pantalla; en la sesión 2 no. los comandos sin fixture devuelven `null` o una lista vacía. el arnés vive en el scratchpad de la sesión, no en el repositorio.

## PENDIENTE

### SIN VERIFICAR

- **ventana real de tauri (webkitgtk) y zoom fraccionario:** no comprobados en la sesión 2.
- **foco visible en la vista de repositorio:** firefox sin ventana no entrega el foco al documento, así que `:focus-visible` no se pinta. el orden de tabulación sí se comprobó (cabecera, pestañas, filtro, filas y acciones) y en el código no se ha visto ningún control sin estilo de foco.
- **terminal integrado:** necesita un pty real.
- **ajustes de repositorio, conflictos y rebase interactivo:** no se han abierto.
- **discussions, projects y findings con datos:** solo se han visto vacíos, desactivados o plegados.
- **cuentas, explorar y *about* con datos reales del forge.**
- **tema claro y slate:** comprobados en una muestra de pantallas, no en todas.
- **pruebas de rust:** no se han ejecutado; la sesión 2 no toca rust.

### DEFECTOS ABIERTOS

- **baja — nombres dentro de frases de la app.** los avisos de éxito y algunos textos que intercalan una rama o un fichero en una frase propia los muestran en minúsculas. el cuerpo de las confirmaciones y el titular de los errores sí conservan el original.
- **baja — microcopy «could not» frente a «couldn't».** quedan textos del upstream con «could not». ver «en duda».
- **baja — orden de imports.** `biome check` señala `organizeImports` en `src/features/repository-folders/store.ts`, archivo no tocado en la sesión 2.
- **baja — consultas de ia que siguen activas.** `forge_gitlab_review_token_status` se consulta aunque el bloque no se muestra.
- **baja — terminal.** su paleta oscura es fija por decisión documentada; en slate no sigue el fondo azulado.

## EN DUDA

- **comprobación manual de actualizaciones.** *check for updates now* sigue consultando las releases de `theBGuy/GitDesktop` y ofrece instalarlas; ajustes lo advierte. recomendación: apuntar el actualizador al fork antes de distribuir binarios.
- **microcopy del upstream.** «could not» convive con «couldn't». recomendación ya adoptada: corregir solo al tocar cada archivo por otro motivo.
- **logotipo con esquinas redondeadas.** activo de marca; se mantiene salvo que quieras cambiar la identidad.

## HECHO

### SESION 2 — 2026-12-25, DECISIONES APROBADAS

- **barras espurias con zoom (alta).** `ScrollBar` oculta la barra de un eje que desborda 1 px o menos; delta anotado en `src/components/ui/README.md`. reproducido y verificado en webkitgtk fuera de pantalla al 120 %: las de 1 px quedan ocultas y las de desbordamiento real (74-75 px) siguen visibles.
- **actualizador.** la comprobación automática queda apagada. la clave pasa a `autoCheckUpstreamUpdates` para que un `true` guardado por una compilación anterior no se arrastre. guía de usuario y ajustes actualizados.
- **analítica sin clave.** sin `VITE_POSTHOG_KEY` y `VITE_POSTHOG_HOST` no aparecen el aviso ni los ajustes. verificado.
- **minúsculas.** la guía enki recoge la decisión (secciones 2 y 4.3).
- **submódulos.** se quita el botón del pie; el del cuerpo se muestra siempre, también con submódulos en la lista, para no perder la acción. verificado con lista vacía y con una entrada.
- **fallo de la primera lectura del estado.** el panel del diff dice «couldn't read the changes»; prueba actualizada. verificado con un fallo simulado.
- **comprobaciones:** `tsc -b --noEmit` sin errores y `node --test scripts/*.test.mjs` 1745 de 1745.

### SESION 2 — 2026-12-25

- **contenido con sus mayúsculas originales (transversal, alta).** la regla `text-transform: lowercase` alcanzaba rutas, diffs, ramas, títulos, comentarios y texto escrito, y falseaba datos de git. `App.css` exime editores, código, `.font-mono` y `.verbatim`; se han marcado los elementos de contenido. verificado en diff, rutas, título de commit, listas y detalles.
- **titular de errores sin alterar (alta).** los avisos de error y su diálogo mostraban en minúsculas las rutas de git. verificado con un fallo simulado de `git_stage`: `/home/dev/Projects/App/.git/index.lock` se ve tal cual.
- **contraste de colores de estado.** `--success`, `--warning` y `--destructive` se oscurecen en claro, y slate recibe `--success` y `--destructive` propios. `theme-contrast.test.mjs` pasa 6/6.
- **rutas truncadas.** `PathText` mantiene los puntos suspensivos del directorio.
- **atajos.** las etiquetas de teclas siguen en minúsculas aunque usen monoespaciada.
- **pantalla global de error.** añade explicación y el botón *back to repositories*, con el mensaje técnico aparte. verificado que vuelve a la bienvenida.
- **ajustes.** editor externo y terminal usan el mismo ancho de selector que el resto. sin captura posterior al cambio.
- **bienvenida y my work.** el encabezado «repositories» usa `section-title`; los comandos `gh auth login` y `glab auth login` van en monoespaciada; el vacío de la lista menciona abrir, clonar o crear. captura del encabezado en oscuro y claro a 980×620.
- **avisos rectos.** los botones de sonner pierden el redondeo.
- **html no válido en insights.** dos esqueletos metían un `div` dentro de un `p`; la advertencia de react ha desaparecido.
- **raíl de iconos plegado:** capturado.
- **nombres accesibles.** sin controles sin nombre en cambios, historial, pull requests e insights.
- **recorrido visual:** bienvenida, cambios, diff, historial, detalle de commit, selector de rama, menú de repositorio, notificaciones, paleta, diálogo de commit, stashes, pull requests e issues (lista y detalle), actions, tags, insights, projects, code todos, findings, tasks, compare, las 11 secciones de ajustes, diálogos de clonar, crear, carpetas, publicar, reglas de rama, hooks, submódulos, worktrees, remoto, alias, archivos, fork y limpieza de ramas, guía, explorar, my work, errores y confirmación de descarte.
- **comprobaciones:** `tsc -b --noEmit` sin errores; `node --test scripts/*.test.mjs` 1744 de 1744; `changelog-draft.mjs --check` con 14 fragmentos válidos; `vite build` completado; `git diff --check` limpio. de las guardas, `check-rule-mirrors` falla sobre `agents.md` (previo), y `check-built-whitespace` y `check-changelog-fragment` son de ci y no se aplican a una ejecución local sin argumentos.

### SESION 1 — 2026-11-18

- **lista de repositorios recortada (bienvenida y selector).** la barra recent / folders que añadió el fork medía 37 px y no estaba en `REPO_LIST_MAX_HEIGHT_PX`, mientras `RepoList` seguía limitado a `max-h-[428px]` con `overflow-hidden`: con muchos repositorios, la última fila (`billing` en la prueba) quedaba inaccesible. la barra pasa a `TOOLBAR_CLASS` con `h-9` en `repo-list-sizes.ts`, se suma a la altura máxima, se quita el tope del contenedor (cada parte interna ya se limita) y `scripts/repo-list-sizes.test.mjs` refleja la barra (25/25). verificado: el borde inferior del viewport coincide con el de la caja (668 = 668) y `billing` es visible al final.
- **foco invisible en los raíles de secciones (accesibilidad).** con tailwind 4, `outline-none` fija `--tw-outline-style: none` y `focus-visible:outline-1` solo cambia el grosor: el foco computado era `outline-style: none`. se añade `focus-visible:outline-solid` en `NavRail.tsx` (ajustes, ajustes de repositorio, guía) y en el raíl de `RepositoryView.tsx`. verificado en `NavRail`: `outline-style` pasa de `none` a `solid`.
- **foco por defecto con la tinta del tema (transversal).** los elementos enfocables sin estilo propio (filas de repositorio, nodos del árbol) mostraban el anillo azul del navegador (`#0060df` en firefox). `App.css` define en `@layer base` un `:focus-visible` con contorno de tinta de 1 px hacia dentro; los componentes con foco propio lo siguen sustituyendo desde la capa de utilidades. verificado en oscuro y claro.
- **canal de números de los diffs en oscuro.** la regla del tema y la oscura de `@git-diff-view` empataban en especificidad (0,3,0) y la librería se importa después, así que en oscuro se veía `#161b22`, el gris azulado de github. el selector pasa a `:root .diff-tailwindcss-wrapper[data-theme] .diff-style-root`. verificado: contexto a `#0d0d0d` y contenido a `#0a0a0a` en oscuro; el claro no cambia (`#f1f1f1` / `#f8f8f8`).
- **bot de revisiones con ia visible con la ia desactivada.** ajustes → accounts → gitlab mostraba «ai review bot» con su formulario de token. se oculta con `useAiEnabled()`, como el resto de superficies de ia. verificado con una búsqueda de textos «ai» en jsx: no quedan otros.
- **logotipo invisible en el tema claro.** el icono es una baldosa clara que desaparecía sobre `#f4f4f4`. `BrandMark` lo invierte en claro (la misma inversión de tinta que la acción principal). verificado en claro, oscuro y slate.
- **iconos duplicados en la bienvenida.** «create repository» e «import / manage folders» compartían `FolderPlusIcon`; la segunda pasa a `FoldersIcon`.
- **atajos literales en tooltips.** «user guide (f1)» estaba escrito a mano; los tooltips de guía y ajustes usan ahora el atajo vigente con `formatBinding`, como exige la convención.
- **árbol de carpetas desalineado.** las filas de repositorio no reservaban el hueco del chevron y su icono y nombre quedaban desplazados respecto a las carpetas del mismo nivel. se reserva el hueco y los iconos decorativos pasan a `aria-hidden`.
- **error del árbol de carpetas sin salida.** «could not load your folders. try refreshing.» no ofrecía cómo refrescar; ahora dice «couldn't load your folders.» con un botón *retry*.
- **botones deshabilitados sin motivo.** *fetch all* y *pull all* usaban `disabled` sin explicación; pasan a `DisabledReasonButton` con el motivo «open or import a repository first», tamaño `icon-sm` cuadrado y el mismo texto en `title` y `aria-label`.
- **terminología de carpetas.** la acción se llamaba «manage repository folders / import folder» en la paleta y en keyboard; ahora es «import / manage repository folders», en línea con la bienvenida. verificado en la paleta.
- **mensajes de zoom.** los dos «could not … interface zoom» del fork pasan a «couldn't», el tono del resto de la app.
- **perfil de movimiento (transversal).** `lib/motion.ts` usaba 200 ms con `easeOut` genérico, mientras el css usa la curva `cubic-bezier(0.33, 1, 0.68, 1)` y 180 ms de entrada. ahora comparten curva y duración.

### COMPROBACIONES EJECUTADAS

- `tsc -b --noEmit`: sin errores.
- `biome check --vcs-enabled=false` sobre los 13 archivos tocados: sin errores. la forma normal falla por configuración: biome busca un `.gitignore` en `gitdesktop-app/` y el repositorio git empieza en la carpeta superior; es previo.
- guardas de `pnpm run checks` (ejecutadas con `node`): 9 de 10 pasan; `check-rule-mirrors` falla sobre `agents.md` (faltan dos centinelas), que no se ha tocado.
- `node --test scripts/*.test.mjs`: 1763 de 1769; los 6 fallos son los de `theme-contrast.test.mjs` descritos en «pendiente», previos a esta sesión.
- `changelog-draft.mjs --check`: 11 fragmentos válidos.

## INVENTARIO DE PANTALLAS Y COMPONENTES

| pantalla o componente | estado | nota |
| --- | --- | --- |
| bienvenida, lista y árbol de carpetas | pulido | barras espurias en duda |
| diálogos de carpetas, clonar y crear | revisado | fixtures vacíos |
| paleta de comandos y hoja de atajos | revisado | |
| ajustes (11 secciones) | pulido | selectores sin captura final |
| guía de usuario | revisado | |
| explorar y my work | en parte | falta datos reales |
| cambios, diff e historial | pulido | mayúsculas originales |
| selector de rama, menú de repositorio y raíl plegado | pulido | |
| pull requests, issues, actions, tags, code todos | pulido | contenido sin transformar |
| insights | pulido | html corregido; solo estado vacío |
| discussions, projects, findings | en parte | sin datos |
| diálogos de commit, stashes, worktrees, submódulos, hooks y reglas de rama | revisado | botón duplicado de submódulos en duda |
| avisos, confirmaciones y pantalla de error | pulido | |
| ajustes de repositorio, conflictos, rebase interactivo, terminal | pendiente | sin abrir |
