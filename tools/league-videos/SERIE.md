# Serie de vídeos — Smash & Lob PRO League (Temporada 1)

Objetivo: informar a los 8 participantes antes del inicio (domingo 20-dic-2026) con vídeos cortos (30–45 s, 9:16)
para Instagram/WhatsApp. Estilo: tema "Competition" de la app + acento de la liga (`#d7a544`).

## Orden de envío a los jugadores (definitivo; el nº es el del archivo en `out/listos-para-subir/`)
Criterio: primero la visión general y la app; el **chat (03) es el punto de inflexión**: desde ahí los vídeos se publican en el chat de la app como "NOVEDAD" (hasta entonces el chat estará en desuso). Fechas orientativas.

| Nº | Fecha | Vídeo (composición) | Estado |
|---|---|---|---|
| 01 | Vie 20-nov | Bienvenida y formato (`BienvenidaV2`, `src/Bienvenida2.tsx`; voz `voice01b`, toma `assets/video1b/`): «Ya solo queda un mes… ¿sabes cómo funciona Smash and Lob?», con transición por elementos compartidos | **Aprobado (v2)**. La versión anterior queda en `01-bienvenida-anterior.mp4` y en `BienvenidaRapida` |
| 02 | Lun 23-nov | Presentación de la app (`PresentacionV3`, `src/Presentacion3.tsx`; voz `voice13c`, toma `assets/video13c/`): móvil con réplicas de las pantallas reales (datos ficticios), pelota dorada como guía, bolitas sueltas arriba a la derecha | **Aprobado (v3)**. Original en `02-presentacion-app-original.mp4` y en `PresentacionApp` |
| 03 | Jue 26-nov | **Chat de la liga**: activar notificaciones; avisos por el chat de la app (`ChatV2`, `src/Chat2.tsx`; voz `voice04c`, toma `assets/video04c/`): móvil con pantallas replicadas, tarjeta NOVEDAD con miniatura 16:9, bolitas de notificaciones/ajustes, grupos tachados con logo de WhatsApp | **Aprobado (v2)**. Original en `03-chat-liga-original.mp4` y en `ChatDeLaLiga` |
| 04 | Lun 30-nov | Para qué es la inscripción, sin cifras (`InscripcionV2`, `src/Inscripcion2.tsx`; voz `voiceInscripcion`, toma `assets/video-inscripcion/`): avatares → bote → pistas, bolas, detalle, premio → devolución → cuentas claras | **Aprobado (v2, 27 s)**. Original en `04-inscripcion-original.mp4` y `InscripcionSinCifras` |
| 04b | Mar 1-dic | **Confirmación de la reserva** (`ConfirmacionReserva`, por crear): pista reservada, domingo 20-dic a las 12:00 (hora estimada) en el Polideportivo Pando, Portugalete. El plan detallado del día va en otro vídeo posterior | **Hora confirmada el 1-dic: 13:00** (frase de la hora regenerada y empalmada en la toma aprobada, `assets/video-reserva-13h/`; `HORA = "13:00"`; también se rehízo el 09 porque muestra la hora). Antes: aprobado provisionalmente con 12:00 ( al confirmarla se regenera solo esa frase). Vídeo hecho (`ReservaConfirmada`, `src/Reserva.tsx`, voz `voiceReserva`, toma `assets/video-reserva/`; 20 s; cierre propio «Ya queda menos. Nos vemos en la pista»; la hora está en `HORA` y su frase se regenera aparte al confirmarla) (no decir «día entero» ni cerrar la puerta a la comida: «ve dejando libre el mediodía»). Al aprobarse se renumera (pasaría a 05 y los siguientes suben uno) |
| 05 | Vie 4-dic | Perfil y disponibilidad (`PerfilV2`, `src/Perfil2.tsx`; voz `voicePerfil`, toma `assets/video-perfil/`): móvil con réplicas (Ajustes → Mi perfil → Mi disponibilidad → horarios recomendados → disponibilidad total) | **Aprobado (v2b, 36 s)**. Original en `05-perfil-disponibilidad-original.mp4` y `PerfilDisponibilidad` |
| 06 | Lun 7-dic | Organiza tu próximo partido (`OrganizaV2`, `src/Organiza2.tsx`; voz `voiceOrganiza`, toma `assets/video-organiza/`): horarios recomendados → chat de la jornada → programar → calendario → recordatorios; sin pagos ni resultado | **Aprobado (v2, 27 s)**. La versión ampliada (36 s) queda guardada en `06-organiza-partido-v2b-extendida.mp4` y su código en `assets/video-organiza2-extendida/`. Original en `06-organiza-partido-original.mp4` y `OrganizaTuPartido` |
| 07 | Jue 10-dic | **Día de partido** (`DiaPartido`, `src/DiaPartido.tsx`; voz `voiceDiaPartido`, toma `assets/video-dia-partido/`): tarjeta de próximo partido, hora/lugar/cómo llegar, moneda 3D del saque, notificación «Falta el resultado», registrar resultado y clasificación | **Aprobado (v3, 37,6 s)**, `07-dia-de-partido.mp4` + miniatura |
| 08 | ~10-dic | Subir un resultado (`SubirResultado`) | Hecho y aprobado |
| 09 | ~13-dic | Cuenta atrás y desbloqueo del 20-dic (`Liga09Cuenta`, v3 del 2-dic): fase secretos ya activa en la app → Inicio con la tarjeta de la jornada de apertura fijada (fecha, 13:00–15:00, Portugalete-Pando, botón de calendario) y emparejamientos sorpresa hasta el 20; sin la tarjeta de «una semana antes»; voz nueva (`assets/liga09-v3/`) | Rehecho el 2-dic, pendiente de aprobar |
| 10 | ~16-dic | Clasificación, desempate y MVP (`ClasificacionMvp`) | Hecho y aprobado |
| 11 | ~18-dic | Partidos normales / amistosos (`PartidosNormales`) | Hecho y aprobado |


Previstos y NO hechos todavía:
| Cuándo | Vídeo | Estado |
|---|---|---|
| Tras confirmar pista/hora (reserva 1-dic) | Jornada de apertura + plan del día (fusión de los antiguos 2 y 5: hora, quedada, comida/planes, cómo se desbloquean los enfrentamientos) | STAND BY hasta tener la reserva confirmada |
| Por decidir | Suplentes e incidencias (vídeo corto) | APARCADO hasta decidir el sistema de suplentes |
| Dom 20-dic | ¡Hoy empieza! | Pendiente (guion) |
| Opcional | Aviso de liga bloqueada (reutiliza escenas de la presentación) | Idea |
| Opcional | Vídeos de la serie "dentro de la liga" (jornada nueva desbloqueada, MVP de jornada, etc.) | Ideas, sin guion |

Instagram @smashandlob (genérico): `ig1-reel-liguilla` hecho (pendiente de aprobación final); `ig2-reel-pareja-nueva` hecho (guion v3: «¿Y si tu compañero no puede jugar?», voz `voiceApp2.ts`, toma `assets/app-reel2/`; pendiente de aprobación); `ig3-reel-gente-y-ganas` hecho (guion v6: «¿Quieres jugar más al pádel? Solo necesitas gente y ganas…», voz `voiceApp3.ts`, toma `assets/app-reel3/`; pendiente de aprobación; sustituye en la práctica a ig2 como Reel 2, que queda guardado como alternativa); ideas de vídeos genéricos de la app (instalar y notificaciones, crear una liga, unirse con invitación, torneos rápidos, espectadores, estadísticas).

Nota: los números reflejan el orden de envío (07 = Día de partido, insertado tras Organiza tu partido); al hacer el vídeo de apertura habrá que renumerar de nuevo. Las miniaturas de 08, 10 y 11 llevan aún el número antiguo grabado: se regeneran al rehacer cada vídeo. Las miniaturas son 16:9 (`Miniatura`); las 9:16 están en `miniaturas-9x16/`.

## Reglas de contenido
- Escenas con datos de ejemplo llevan la etiqueta **"EJEMPLO · DATOS FICTICIOS"**.
- Se usan **solo nombres de pila** de los jugadores (sin apellidos ni iniciales; hay dos Álvaros y dos Andonis a propósito).
- Los cuadros de ejemplo **no deben coincidir con ningún enfrentamiento real** de la liga: se comprueba a nivel de persona y de
  nombre de pila con una consulta que solo devuelve un cuadro válido (nunca se muestran los emparejamientos reales).
- La hora de la jornada de apertura es **"por confirmar"** hasta reservar pista (1-dic).
- Vídeo de la inscripción: versión **sin cifras** (publicable siempre). El contenido del welcome pack es sorpresa y no se muestra.
  Las cuentas **no se publican en la app**: la pantalla de economía es privada (solo organizador, con exportación a Excel/imagen por si
  alguien las pide). No se muestra esa pantalla en ningún vídeo. La versión con cifras queda en espera (incierta).
- El dinero sobrante de la inscripción **se devuelve** (si se decidiera otro uso, se comunicaría aparte). **No se anuncian** premios
  ni comida de cierre (aún sin decidir).
- Se destina una parte fija a **premios** (sin decir cuáles). En el vídeo aparece como fila "Premios". La lista de cuentas muestra los
  importes cifrados (`•••• €`) y se titula "Cuentas de la liga" (sin cabecera/pestañas de la app).
- Cierre de todos los vídeos: "Nos vemos en la pista" (decidido por el organizador; no cambiar). Desde el vídeo de presentación se antepone "Así que recuerda," (con 0,7 s de pausa) salvo que choque con el contenido; el cierre entra palabra a palabra con golpe de sonido y destello del logo.
- Usar siempre "inscripción", nunca "fianza".

## Composiciones (Remotion)
`BienvenidaRapida` (vídeo 1, con voz), `Bienvenida` (versión lenta sin voz), `InscripcionSinCifras`, `LigaFormato` (explicativo genérico).
Colores y datos de liga: objeto `LeagueConfig` (`src/Bienvenida.tsx`); el acento y el contraste se derivan en `src/kit.tsx`.

- Nunca consultar ni mostrar emparejamientos reales: ni el organizador ni yo los vemos. Solo nombres de pila de la liga con emparejamientos ficticios y etiqueta de ejemplo (o signos de interrogación).

## Instagram @smashandlob · Reel 1 (genérico, sin PRO League)
- `InstagramReel1` (`src/Reel1.tsx`, voz `voiceApp1.ts`, toma `assets/app-reel1b/`): guión 8 aprobado. Avatares ficticios, réplicas simplificadas, logo de la app al final, eslogan «Para los que nunca tienen suficiente pádel», sin «Nos vemos en la pista». Salida: `out/listos-para-subir/ig1-reel-liguilla.mp4` (pendiente de aprobación del usuario).
- Pendiente: guiones de los reels 2 y 3 (aprobar antes de generar voz).


## Instagram: numeración actual
- `ig1-reel-liguilla` (Reel 1), `ig2-reel-gente-y-ganas` (Reel 2, antes `ig3`), `ig-alt-pareja-nueva` (alternativa guardada: «¿Y si tu compañero no puede jugar?»).

## Idea provisional del plan del día de apertura (NO es plan fijo; no se publica aún)
(Idea anterior, con reserva a las 12:00; la hora real es 13:00, hay que rehacer el plan.) Idea del organizador: quedar sobre las 11:00 (desayuno/café), reunirse en la entrada del polideportivo hacia las 11:30–11:40, cambiarse y pistas a las 12:00; partido de 2 h (hasta ~14:00); ducha; comida sobre las 15:00 (intentar reservar mesa para 8; si no se puede, buscar sitio); tarde libre (opcional: tomar algo, bolera…). Plan fijo: 11:00 quedada · 12:00 partido · ~14:00 ducha · ~15:00 comida. Welcome pack (bote de bolas, 2 overgrips, chuches): decidir momento (recomendado: en la quedada de las 11:00). No revelar su contenido en los vídeos.

## Tutoriales genéricos (vídeos de ayuda para todos los usuarios, no de la liga) — primera tanda de `docs/PLAN_VIDEOS_Y_GUIAS.md` (en `origin/staging`)
Nombre de catálogo: «Tutoriales genéricos» (pídelos así). Reglas: sin PRO League ni nombres reales; avatares y nombres genéricos; cierre propio (llamada a la acción, sin «Nos vemos en la pista»); guiones con las variables de configuración de ligas/temporadas y sus alternativas. Salida: `out/listos-para-subir/ayuda/`.
Orden aprobado de guiones: 12, 13, 1, 3, 5, 6, 18, 21, 22a, 22b (guiones en la conversación; el 5: lo puede lanzar cualquiera de los cuatro jugadores; no hay ligas por parejas fijas activas).
- 12 Instalar la app y activar los avisos: **hecho, en revisión** (`Gen12Instalar`, `src/Gen12.tsx`, voz `voiceGen12`, toma `assets/gen12-instalar/`, 31 s).
- Por verificar antes de hacerlos: 22a calendario manual activo; 22b «todo se puede cambiar después».

### Estado de los Tutoriales genéricos (prioridad A) — ver también `out/tutoriales-genericos-A.zip`
Hechos (en revisión): 12 Instalar la app y avisos (31 s), 13 Configurar notificaciones (40 s, `Gen13Notificaciones`), 1 Cómo funciona una liga (35 s, `Gen01ComoFunciona`), 3 Tu primera jornada (47 s, `Gen03Primera`), 5 Sorteo del saque (31 s, `Gen05Sorteo`), 6 Subir el resultado (47 s, `Gen06Resultado`), 18 Partidos amistosos (29 s, `Gen18Amistosos`). Prioridad C (cierre del catálogo genérico): 10 Quién lleva las bolas (`Gen10Bolas`, ~32 s) y 15 Apariencia e idioma (`Gen15Apariencia`, ~29 s), ambos con cola silenciosa y sin escena final. Administración (solo para rol creador, la app ya los filtra): 17 Compartir con espectadores, 21 Crear tu liga, 22 Crear una temporada, 23 Gestionar la temporada, 24 Economía, 25 Comunicados y chat, 26 Roles, 27 Cerrar la temporada, 28 Kit de medios (`Gen17…Gen28` con marco `src/GenAdmin.tsx`, datos por vídeo; 31-41 s). 19 Liguilla = reel `ig1` (no es función de la app); 20 Torneos pendiente hasta que sean públicos. Novedad: 29 Nuevo: tu Nivel (Elo) (`Gen29Nivel`, ~41 s; réplicas de Perfil global, diálogo «Nivel» y «Gestionar jugadores» a partir de capturas; el guion dice «los amistosos cuentan menos» sin cifra, pero la app aún dice «valen la mitad»). Código en `src/Gen*.tsx` + `src/GenKit.tsx`; voces en `assets/gen*/` y `src/voice_gen*.ts`.
Hecho también: 2 Cómo se puntúa (34 s, `Gen02Puntuacion`; guion aprobado). Con él, **toda la prioridad A está hecha** (8 tutoriales; en revisión). Miniaturas «TUTORIAL NN» (16:9). Los de «Crear…» (21, 22a, 22b) y todo el bloque de administración quedan aparcados (solo hay un usuario con rol de creador).

Norma de los Tutoriales genéricos: **sin escena de cierre con logo y frase**; la última frase de la locución va dentro del vídeo (etiqueta/texto en pantalla) y el vídeo acaba con una cola corta sin voz (logo + pelota), igual que 3, 5 y 6. Aplicado a 2, 12, 13 y 18.

Preferencia de entrega: **no enviar zips** (el usuario los ve desde el móvil): enviar vídeos y miniaturas como archivos sueltos.

Fix (24-nov): la transcripción de ElevenLabs convierte «and» en «&» en `VOICE`; las animaciones deben buscar «&», no «and» (afectó a 1, 2 y 12). Pendiente: el 13 dice «eme-uve-pe» en vez de «Em-Bi-Pi» (regenerar solo las 2 frases con MVP y empalmar; la cuenta de ElevenLabs tenía 344 créditos restantes al intentarlo con la toma completa de 534).

Actualización: cuenta ElevenLabs ampliada a Creator (121.344 créditos/mes, reinicio ~24-dic). El 13 rehecho con «Em-Bi-Pi» (534 créditos); los subtítulos muestran «MVP».

### Serie de la liga: 08–11 rehechos (24-nov)
08 Subir un resultado (`Liga08Resultado`, 30 s), 09 Cuenta atrás y desbloqueo (`Liga09Cuenta`, 42 s), 10 Clasificación y MVP (`Liga10Clasificacion`, 44 s), 11 Partidos normales (`Liga11Amistosos`, 36 s). Voces nuevas (`assets/liga08..11/`, `src/voice_liga*.ts`), cierre estándar «Así que recuerda, nos vemos en la pista», móvil con réplicas y pausas por bloques. Miniaturas 16:9 regeneradas con su número. En revisión.
Entregas (zips, a petición): `out/videos-liga-pro.zip` (01–11 + 04b), `out/tutoriales-genericos.zip` (1, 2, 3, 5, 6, 12, 13, 18), `out/reels-instagram.zip`.

### Tutoriales genéricos · prioridad B hecha (24-nov)
4 Estados de un partido, 7 Confirmar un resultado, 8 MVP: votar y premios, 9 Aplazar, lesión y suplentes, 11 Pagos de pista, 14 Perfil y disponibilidad, 16 Estadísticas y récords (`Gen04…Gen16`, voces en `assets/gen04..16/`, `src/voice_gen*.ts`). Aparcado: 17 Compartir con espectadores (solo lo hace la administración). En revisión.

## Calendario de publicación propuesto (30-nov-2026) — hora de Madrid, 19:30
Orden de entrega (renumerado: 04b pasa a 05). Margen: último vídeo hecho el 16-dic; 17-19 quedan libres para el plan y la hora de quedada y el 20 para «¡Hoy empieza!». El 09 se mantiene el 13-dic porque avisa del desbloqueo a 7 días.
| Entrega | Vídeo | Fecha |
|---|---|---|
| 05 | Reserva confirmada (04b; hora confirmada: 13:00) | Mar 1-dic |
| 06 | Perfil y disponibilidad | Jue 3-dic |
| 07 | Organiza tu próximo partido | Lun 7-dic |
| 08 | Día de partido | Mié 9-dic |
| 09 | Subir un resultado | Vie 11-dic |
| 10 | Cuenta atrás y desbloqueo | Dom 13-dic |
| 11 | Clasificación, desempate y MVP | Mar 15-dic |
| 12 | Partidos normales | Mié 16-dic |
Zip: `scripts/build_zip_liga.py` → `out/videos-liga-pro.zip` (01-12, manifest con destino «genérico» y todos en borrador, sin liga ni fecha; NO usar destino «ligas» sin liga: bloquea la subida y los publica visibles. Después se edita cada vídeo: quién lo ve = ligas + liga, y se programa la publicación según esta tabla).

## Reel 4 · Presentación «¿Conoces Smash & Lob?» (2-dic-2026, genérico, para compartir)
`Reel4Presentacion` (`src/Reel4.tsx`, voz `voiceApp4.ts`, toma `assets/app-reel4/`, 40 s) → `out/listos-para-subir/ig3-presentacion-conoces-smash-lob.mp4` + miniatura. Guion aprobado: presenta la app para organizar una liga con tu grupo, el formato individual con parejas que rotan, la clasificación personal y lo que automatiza la app; cierre «Síguenos en Instagram para saber más» (@smashandlob en pantalla) y el eslogan con el logo. Sin mención al Nivel ni a «Próximamente». Para quien quiera una liga: de momento la monta el administrador (no se ofrece «crea tu liga»).

Nota de ritmo (2-dic): en los vídeos con la pista de parejas rotativas, cada jornada se queda quieta muy poco: ig1 (Reel1) ~0,33 s, ig2 (Reel3) ~0,37 s, 01 Bienvenida PRO ~0,62 s. Reel 4 rehecho con solo J1→J2, sin círculo de «con todos», y cada paso quieto ≥1,2 s. Pendiente decidir si se rehacen los otros.
