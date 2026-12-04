/**
 * Extra words that find an admin section or entry even when its title does not contain them.
 * Keyed by section id (season/league screens) or by link href (admin panel). Spanish only,
 * matched without accents next to the visible, translated title and description.
 */
export const ADMIN_SEARCH_KEYWORDS: Record<string, string> = {
  // Administrar temporada
  "inicio-programado": "fecha hora empezar arrancar",
  "inicio-temporada": "empezar arrancar iniciar comenzar",
  "plantilla-temporada": "inscritos apuntados sala espera",
  inscripcion: "cuota pago precio dinero euros",
  jugadores: "plantilla nombres participantes",
  jornadas: "rondas orden calendario activar",
  "margen-jornadas": "plazo fechas dias limite apertura",
  "visibilidad-calendario": "emparejamientos secretos progresivo desbloqueo",
  "equilibrio-calendario": "companeros rivales auditoria",
  mvp: "mejor jugador votacion votos premio",
  confirmaciones: "resultados validar aprobar",
  "regla-tres-sets": "sets partido formato",
  "disponibilidad-recomendaciones": "horarios huecos sugerencias",
  "acciones-partido": "incidencias suplentes sustituciones",
  "bolas-organizacion": "pelotas material custodio bote",
  cierre: "finalizar terminar acabar",
  "zona-sensible": "borrar eliminar peligro",
  // Administrar liga
  identidad: "nombre descripcion logo color recomendaciones",
  lugares: "clubes pistas municipios ubicaciones",
  "estadisticas-perfil": "historico perfiles temporadas anteriores",
  // Panel de administrador (por enlace)
  "/admin/league": "nombre descripcion logo lugares clubes estadisticas historico eliminar liga",
  "/admin/season": "mvp margen bolas inscripcion cuota jornadas calendario reglas confirmacion sets cerrar finalizar iniciar empezar borrar",
  "/admin/users": "jugadores cuentas vinculaciones permisos espectadores roles",
  "/admin/substitutes": "suplentes bolsa bajas reemplazos",
  "/admin/mvp": "premios votos jornada",
  "/admin/incidents": "problemas quejas partidos",
  "/admin/announcements": "avisos notificaciones home comunicar",
  "/admin/media-kit": "imagenes compartir difusion cartel",
  "/admin/exports": "csv descargar excel datos",
  "/activity?scope=admin": "auditoria registro actividad avisos",
  "/admin/season/finances": "economia dinero gastos ingresos saldo",
  "/admin/tutorials": "videos ayuda",
}
