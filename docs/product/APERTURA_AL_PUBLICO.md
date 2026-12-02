# Apertura al público: plan de trabajo

Decisiones del usuario (02/12/2026) y fases. Todo va primero a PRE; PROD solo con autorización explícita.

## Decisiones cerradas
1. **Identificador:** `@usuario` único por jugador, además de nombre y apellido. Al publicar, **todas las cuentas existentes deben elegir su `@usuario` la primera vez que abran la app** (pantalla obligatoria, con sugerencia a partir del nombre).
2. **Búsqueda:** solo se encuentra a alguien escribiendo su `@usuario` exacto. Cada persona puede ocultarse; solo el superusuario ve a los ocultos (necesita acceso a todo por si pasa algo).
3. **Privacidad por usuario, no fija:** cada persona decide si son visibles sus amistosos, sus partidos de liga, las ligas a las que pertenece y su historial. Por defecto todo privado, como ahora.
4. **Creador ligero (`light creator`):** crea y gestiona sus ligas con las opciones que decidamos desbloquear. El creador oficial (el usuario) conserva todas.
5. **Créditos:** de momento solo regulan quién puede crear ligas, temporadas y torneos, además de tener el rol. Se conceden a mano (base de datos o una pantalla mínima solo para el superusuario). **Compra aparcada.**
6. **Registro:** abierto. Hoy ya lo es de hecho (cualquier cuenta de Google puede entrar; no hay lista de permitidos en `src/auth.ts`). Hace falta controlarlo desde el panel de administración.

## Estado actual relevante (auditado)
- `app_users` tiene `is_superuser`, `is_app_admin`, `can_create_leagues`, `suspended_at`; existe auditoría de administración (`application_admin_audit_log`).
- Las sugerencias de jugadores en un amistoso (`loadAccessiblePersonalMatchPeople`) salen solo de las ligas donde eres miembro o espectador. Una cuenta sin ligas solo se ve a sí misma en la lista.
- `/admin/*` es la administración de una liga (liga, usuarios, suplentes, temporada, MVP, incidencias, comunicados, difusión, exportaciones). `/application-admin` y `/admin/tutorials` son de la aplicación (superusuario / admin de app).
- El perfil de cuenta se completa en `ProfileCompletionGate` (nombre, lado, mano); es el sitio natural para pedir el `@usuario`.

## Fases
1. **`@usuario`** (base de todo y del amistoso del martes 08/12). Columna única sin distinguir mayúsculas, formato 3-20 de letras, números y `_`, palabras reservadas, cambio como mucho cada 30 días, pantalla obligatoria para quien no lo tenga, visible en perfiles.
2. **Privacidad y búsqueda.** Tabla de ajustes de privacidad por usuario (por defecto privado), búsqueda por `@` exacto con opción de ocultarse, perfil ajeno que respeta esos ajustes, superusuario ve todo.
3. **Amigos.** Solicitud, aceptación, bloqueo; enlace/QR de perfil; sugerencias en amistosos: amigos, compañeros recientes y ligas, y el resto por `@`. Comprobar que una cuenta sin liga puede usar amistosos.
4. **Creador ligero y créditos.** Perfil de límites (una liga, una temporada, máximo de jugadores, solo formato individual de Smash & Lob, sin parejas fijas ni márgenes de fechas ni torneos al principio), auditoría de qué ve hoy un creador (separar lo de la liga de lo de la aplicación), libro de créditos solo-escritura y pantalla mínima del superusuario.
5. **Panel de superusuario de escritorio.** Usuarios registrados y altas, consumo, estado de la base de datos, accesos rápidos a consultas concretas, control de registros, moderación.
6. **Cambio rápido de cuenta** (jugador ↔ superusuario).
7. **Legales y moderación.** Privacidad y condiciones con identificadores y amigos, bloquear y denunciar, límites anti-abuso en búsquedas y solicitudes.

## Ideas sueltas a recordar
- Cambio rápido entre la cuenta de juego y la de superusuario. Opción segura: botón «Cambiar de cuenta» que cierra sesión y abre el selector de cuentas de Google. No recomiendo «ver como» otra persona sin auditoría estricta.
- Panel de escritorio con métricas de consumo, base de datos, usuarios y consultas rápidas.
- Pantalla pequeña de créditos solo para el superusuario.
- Aviso/alerta de altas nuevas y modo de cerrar o limitar el registro si hace falta.
- Revisar qué puede hacer un creador que sea de la aplicación y no de su liga, y quitarlo.
- Usuario oculto visible solo para el superusuario.
- Ranking global por Elo solo con consentimiento, cuando haya desconocidos.
- Compra de créditos y Vercel Pro: solo si se abre un modelo de pago.
- Amistoso del martes 08/12 con una persona nueva sin liga: debe poder entrar, ver el amistoso y registrar partidos.
