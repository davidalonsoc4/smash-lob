import { areTournamentsEnabled } from "./tournamentAvailability"
import type { Locale } from "@/i18n/translations"

export type SettingsSearchCapabilities = {
  isSpectator: boolean
  canAccessAdmin: boolean
  hasAdminRole: boolean
  canCreateLeague: boolean
  canSelfUnlink: boolean
  qaEnabled: boolean
  isSuperuser: boolean
  isAppAdmin?: boolean
  avatarLabEnabled: boolean
  availabilityRecommendationsEnabled?: boolean
  /** The account organises or administers some tournament; without it they are never mentioned. */
  tournamentsVisible?: boolean
  canCreateTournaments?: boolean
  /** Only follows tournaments run by others, so their sounds are not offered. */
  tournamentsPlayerOnly?: boolean
  /** Settings opened from Mis Competiciones: no league is selected, so only personal and global tools apply. */
  competitionContext?: boolean
}

export type SettingsSearchEntry = {
  id: string
  title: string
  description: string
  section: string
  href: string
  keywords: string[]
  suggested?: boolean
}

type SearchCopy = {
  title: string
  description: string
  placeholder: string
  clear: string
  results: string
  suggested: string
  recent: string
  noResultsTitle: string
  noResultsDescription: string
  open: string
  sections: {
    preferences: string
    account: string
    league: string
    season: string
    admin: string
    help: string
    testing: string
  }
}

type EntryCopy = Omit<SettingsSearchEntry, "id" | "href" | "section" | "suggested"> & {
  section: keyof SearchCopy["sections"]
}

const copyByLocale: Record<Locale, SearchCopy> = {
  es: {
    title: "Buscar ajustes",
    description: "Encuentra opciones personales, de liga y de temporada.",
    placeholder: "Buscar notificaciones, MVP, margen...",
    clear: "Limpiar búsqueda",
    results: "Resultados",
    suggested: "Accesos rápidos",
    recent: "Usados recientemente",
    noResultsTitle: "No se ha encontrado ninguna opción",
    noResultsDescription: "Prueba con otro término o un sinónimo.",
    open: "Abrir",
    sections: {
      preferences: "Preferencias",
      account: "Cuenta",
      league: "Liga",
      season: "Temporada",
      admin: "Administración",
      help: "Ayuda",
      testing: "Pruebas",
    },
  },
  en: {
    title: "Search settings",
    description: "Find personal, league and season options.",
    placeholder: "Search notifications, MVP, round window...",
    clear: "Clear search",
    results: "Results",
    suggested: "Quick access",
    recent: "Recently used",
    noResultsTitle: "No setting was found",
    noResultsDescription: "Try another term or a synonym.",
    open: "Open",
    sections: {
      preferences: "Preferences",
      account: "Account",
      league: "League",
      season: "Season",
      admin: "Administration",
      help: "Help",
      testing: "Testing",
    },
  },
  eu: {
    title: "Ezarpenak bilatu",
    description: "Bilatu kontu, liga eta denboraldiko aukerak.",
    placeholder: "Bilatu jakinarazpenak, MVP, jardunaldi-marjina...",
    clear: "Bilaketa garbitu",
    results: "Emaitzak",
    suggested: "Sarbide azkarrak",
    recent: "Duela gutxi erabilitakoak",
    noResultsTitle: "Ez da aukerarik aurkitu",
    noResultsDescription: "Saiatu beste termino edo sinonimo batekin.",
    open: "Ireki",
    sections: {
      preferences: "Hobespenak",
      account: "Kontua",
      league: "Liga",
      season: "Denboraldia",
      admin: "Administrazioa",
      help: "Laguntza",
      testing: "Probak",
    },
  },
}

const entryCopyByLocale: Record<Locale, Record<string, EntryCopy>> = {
  es: {
    language: { title: "Idioma", description: "Cambia el idioma de la aplicación.", section: "preferences", keywords: ["lenguaje", "español", "inglés", "euskera"] },
    appearance: { title: "Temas y apariencia", description: "Combina tema claro, oscuro o del sistema con estilo Clásico o Competition.", section: "preferences", keywords: ["tema", "modo oscuro", "dark", "claro", "sistema", "clásico", "clasico", "plano", "colorido", "competition", "estilo", "colores", "diseño", "paleta", "índigo", "violeta", "azul noche", "celeste", "salvia", "bosque", "borgoña", "rosa empolvado", "arena", "terracota", "grafito", "azul hielo"] },
    sounds: { title: "Sonidos y avisos", description: "Personaliza y prueba los avisos de tus torneos.", section: "preferences", keywords: ["sonido", "torneos", "volumen", "voz", "silbato", "cuenta atrás torneo", "audio", "bocina"] },
    notifications: { title: "Notificaciones", description: "Activa push y elige los avisos personales.", section: "preferences", keywords: ["push", "avisos", "recordatorios", "alertas", "partidos", "resultados", "jornadas", "MVP", "pagos", "recordatorio de partido"] },
    payments: { title: "Mis pagos", description: "Consulta deudas, cobros y reservas.", section: "account", keywords: ["dinero", "deuda", "pista", "cuota", "inscripción", "pago de pista", "reserva", "transferencia"] },
    availability: { title: "Mi disponibilidad", description: "Define cuándo puedes jugar.", section: "preferences", keywords: ["horarios", "días", "jugar", "franjas"] },
    avatarLab: { title: "Laboratorio de avatares", description: "Prueba Big Smile y Notion Avatar sin cambiar tu perfil.", section: "testing", keywords: ["avatar", "avatares", "dicebear", "big smile", "notion", "experimental", "laboratorio"] },
    help: { title: "Ayuda", description: "Consulta reglas y conceptos de la aplicación.", section: "help", keywords: ["reglas", "star point", "tie break", "tutorial"] },
    tutorialVideos: { title: "Vídeos tutoriales", description: "Mira vídeos cortos para aprender a usar la aplicación.", section: "help", keywords: ["vídeos", "videos", "tutorial", "tutoriales", "aprender", "cómo se usa", "guía", "ayuda"] },
    tutorialAdmin: { title: "Gestionar tutoriales", description: "Sube vídeos tutoriales y elige quién los ve.", section: "admin", keywords: ["vídeos", "videos", "tutorial", "tutoriales", "subir vídeo", "audiencia", "público", "ligas"] },
    changelog: { title: "Registro de cambios", description: "Consulta novedades y correcciones por versión.", section: "help", keywords: ["versiones", "novedades", "cambios", "actualizaciones", "changelog", "log"] },
    aboutApp: { title: "Sobre Smash & Lob", description: "Consulta la descripción pública y las funciones principales de la aplicación.", section: "help", keywords: ["sobre", "información pública", "funciones", "qué es", "aplicación"] },
    privacy: { title: "Política de privacidad", description: "Consulta qué datos se utilizan y cómo ejercer tus derechos.", section: "help", keywords: ["privacidad", "datos", "rgpd", "protección de datos", "google", "derechos"] },
    terms: { title: "Condiciones de uso", description: "Consulta las normas y responsabilidades de uso de la aplicación.", section: "help", keywords: ["condiciones", "términos", "legal", "normas", "responsabilidad"] },
    activity: { title: "Actividad de la liga", description: "Consulta el historial de cambios y acciones.", section: "league", keywords: ["historial", "auditoría", "eventos", "cambios"] },
    adminView: { title: "Modo de experiencia", description: "Cambia entre Administrador, Jugador y Experiencia jugador sin alterar tus permisos reales.", section: "preferences", keywords: ["administrador", "modo jugador", "experiencia jugador", "vista jugador", "vista admin", "vista administrador", "simular jugador", "permisos admin"] },
    leagues: { title: "Mis Competiciones", description: "Accede a tus ligas y amistosos. Torneos próximamente.", section: "league", keywords: ["cambiar liga", "selector", "espectador", "competiciones", "amistosos", "torneos", "mis partidos"] },
    account: { title: "Mi perfil", description: "Edita tu nombre y tu imagen de perfil.", section: "account", keywords: ["foto", "avatar", "google", "email", "perfil", "nombre"] },
    joinLeague: { title: "Unirme a una liga", description: "Entra mediante un código o enlace de invitación.", section: "account", keywords: ["invitación", "código", "entrar", "vincular"] },
    createLeague: { title: "Crear nueva liga", description: "Crea una competición desde cero.", section: "league", keywords: ["nueva", "crear", "competición", "crear liga", "nueva liga", "alta liga"] },
    unlink: { title: "Desvincularme de esta liga", description: "Libera tu jugador sin borrar el historial.", section: "account", keywords: ["salir", "abandonar", "desvincular", "salir de la liga", "dejar liga", "liberar jugador"] },
    adminPanel: { title: "Panel de administrador", description: "Accede a toda la gestión de la liga.", section: "admin", keywords: ["admin", "gestión", "configurar", "administración liga"] }, organizeTournament: { title: "Organizar torneo", description: "Elige una temporada y crea un torneo con sus jugadores.", section: "admin", keywords: ["torneo", "crear torneo", "jugadores de temporada", "torneo desde liga", "organizar competición"] },
    deleteLeague: { title: "Eliminar liga", description: "Abre la zona sensible para borrar la liga.", section: "admin", keywords: ["borrar liga", "eliminar liga", "zona sensible", "cerrar liga definitivamente"] },
    leagueIdentity: { title: "Identidad de la liga", description: "Edita nombre, descripción, logotipo y recomendaciones.", section: "league", keywords: ["logo", "nombre", "descripción", "imagen", "cambiar nombre liga", "editar liga", "logotipo liga", "recomendaciones"] },
    leagueRecommendations: { title: "Recomendaciones de la liga", description: "Edita las bolas, pistas, equipamiento y consejos recomendados para los jugadores.", section: "league", keywords: ["recomendación", "recomendaciones", "bolas", "pelotas", "pistas", "clubes", "equipamiento", "material", "consejos", "guía liga"] },
    leaguePlaces: { title: "Lugares habituales", description: "Gestiona pistas y ubicaciones.", section: "league", keywords: ["pistas", "ubicaciones", "dirección", "club"] },
    profileHistory: { title: "Estadísticas históricas", description: "Permite consultar temporadas anteriores desde los perfiles.", section: "league", keywords: ["perfil", "estadísticas", "historial", "temporadas", "temporada actual"] },
    statusColors: { title: "Código de color", description: "Activa o desactiva colores en estados y etiquetas.", section: "league", keywords: ["colores", "etiquetas", "estados", "gris"] },
    playerInvites: { title: "Invitaciones de jugadores", description: "Comparte o regenera el acceso de jugadores.", section: "league", keywords: ["invitar", "código", "enlace", "jugadores", "código invitación", "enlace de invitación", "regenerar código"] },
    users: { title: "Jugadores y usuarios", description: "Gestiona cuentas vinculadas y permisos.", section: "league", keywords: ["cuentas", "roles", "administradores", "vinculados", "jugadores liga", "usuarios liga", "permisos"] },
    spectators: { title: "Espectadores", description: "Consulta y retira accesos de solo lectura.", section: "league", keywords: ["público", "solo lectura", "invitación espectador"] },
    rankingAvatars: { title: "Fotos en la clasificación", description: "Muestra u oculta avatares en Ranking y Home.", section: "league", keywords: ["fotos", "imágenes", "avatares", "ranking", "home"] },
    audit: { title: "Historial y auditoría", description: "Revisa toda la actividad administrativa.", section: "admin", keywords: ["actividad", "registro", "eventos", "logs"] },
    leagueNotifications: { title: "Notificaciones de la liga", description: "Activa o desactiva cada tipo de aviso general.", section: "admin", keywords: ["push", "tipos", "avisos", "recordatorios", "notificaciones de partidos", "resultados", "jornadas", "MVP", "pagos"] },
    seasonAdmin: { title: "Administrar temporada", description: "Gestiona calendario, reglas y estado.", section: "season", keywords: ["temporada", "jornadas", "configuración", "configurar temporada", "ajustes temporada", "reglas temporada"] },
    startSeason: { title: "Iniciar temporada", description: "Revisa los requisitos y comienza la competición.", section: "season", keywords: ["empezar temporada", "comenzar temporada", "activar temporada", "inicio"] },
    scheduledStart: { title: "Inicio programado", description: "Programa, cambia o desactiva la fecha y hora de inicio de una temporada pendiente.", section: "season", keywords: ["inicio programado", "temporada programada", "fecha de inicio", "hora de inicio", "programar inicio", "cuenta atrás", "cuenta atras", "countdown"] },
    preseasonSecrets: { title: "Fase secreta", description: "Configura cuándo se publica la información segura de la Jornada 1 antes de comenzar la temporada.", section: "season", keywords: ["fase secreta", "fase secretos", "secretos", "pretemporada", "emparejamientos", "novedades", "inicio programado"] },
    openingRound: { title: "Jornada de Apertura", description: "Configura fecha, hora y ubicación común de la Jornada 1 especial.", section: "season", keywords: ["jornada de apertura", "apertura", "fecha apertura", "hora apertura", "ubicación apertura", "lugar apertura", "jornada 1"] },
    organizationBalls: { title: "Bolas asignadas por la organización", description: "Elige el orden de prioridad o selecciona qué jugadores pueden ser custodios y consulta quién lleva las bolas en cada partido.", section: "season", keywords: ["bolas asignadas", "bolas de la organización", "bolas organizacion", "botes asignados", "reparto de botes", "custodio de bolas", "custodios", "seleccionar custodios", "encargado de las bolas"] },
    calendarVisibility: { title: "Visibilidad del calendario", description: "Elige calendario completo o desbloqueo progresivo de emparejamientos.", section: "season", keywords: ["calendario progresivo", "desbloqueo progresivo", "emparejamientos secretos", "secretos", "revelar jornada", "visibilidad"] },
    rerollCalendar: { title: "REROLL del calendario", description: "Genera otro calendario equilibrado antes de iniciar la temporada.", section: "season", keywords: ["reroll", "regenerar calendario", "otro calendario", "calendario nuevo", "spoiler", "equilibrado"] },
    rounds: { title: "Gestión y orden de jornadas", description: "Reordena, activa y finaliza jornadas.", section: "season", keywords: ["orden", "jornadas", "rondas", "calendario", "orden calendario", "reordenar jornadas", "activar jornada"] },
    roundWindow: { title: "Margen de jornadas", description: "Configura fechas y días disponibles por jornada.", section: "season", keywords: ["margen", "fechas", "plazo", "fuera de plazo", "ventana"] },
    calendarAudit: { title: "Equilibrio del calendario", description: "Comprueba compañeros, rivales y partidos.", section: "season", keywords: ["auditoría calendario", "equilibrado", "parejas", "rivales", "whist"] },
    mvp: { title: "Sistema MVP", description: "Configura MVP automático, votación o desactivado.", section: "season", keywords: ["votación", "mejor jugador", "estrella"] },
    confirmations: { title: "Confirmación de resultados", description: "Configura confirmaciones opcionales u obligatorias.", section: "season", keywords: ["resultado", "confirmar", "impugnar", "fijar", "resultado obligatorio", "confirmación obligatoria", "validar resultado"] },
    registration: { title: "Inscripción", description: "Activa, desactiva y modifica la cuota de una temporada pendiente.", section: "season", keywords: ["cuota", "pago", "importe", "dinero", "activar inscripción", "desactivar inscripción", "sin inscripción", "cuota temporada", "precio inscripción", "concepto inscripción"] },
    seasonFinances: { title: "Economía de temporada", description: "Consulta lo cobrado por inscripciones, registra gastos y controla el saldo disponible.", section: "admin", keywords: ["gastos temporada", "gastos", "dinero inscripción", "saldo", "caja", "cuentas", "ingresos", "dinero restante", "economía", "contabilidad"] },
    seasonPlayers: { title: "Jugadores de la temporada", description: "Revisa los participantes de la temporada.", section: "season", keywords: ["plantilla", "participantes", "jugadores"] },
    closeSeason: { title: "Cerrar o reabrir temporada", description: "Gestiona el estado final de la competición.", section: "season", keywords: ["terminar", "finalizar", "reabrir", "cerrar temporada", "finalizar temporada", "reabrir temporada"] },
    deleteSeason: { title: "Eliminar temporada", description: "Abre la zona sensible para borrar la temporada.", section: "admin", keywords: ["borrar temporada", "eliminar temporada", "zona sensible", "borrar calendario"] },
    newSeason: { title: "Crear siguiente temporada", description: "Prepara una nueva temporada para la liga.", section: "season", keywords: ["nueva temporada", "siguiente", "crear"] },
    suggestions: { title: "Buzón de sugerencias", description: "Propón mejoras y nuevas funciones para la aplicación.", section: "help", keywords: ["sugerencia", "idea", "propuesta", "mejora app", "feedback", "buzón", "nueva función"] },
    notificationDevice: { title: "Push en este dispositivo", description: "Activa o desactiva las notificaciones en el dispositivo actual.", section: "preferences", keywords: ["activar push", "desactivar push", "permiso navegador", "dispositivo", "suscripción"] },
    notificationBeforePlay: { title: "Avisos antes de jugar", description: "Recordatorio del próximo partido, bolas y sorteo del saque.", section: "preferences", keywords: ["notificaciones partidos","próximo partido","recordatorio partido","bolas","sorteo","saque","moneda"] },
    notificationMatchChanges: { title: "Avisos de cambios en tus partidos", description: "Fecha, hora, pista, reservas e incidencias.", section: "preferences", keywords: ["programación partido","cambio horario","incidencia","reserva pista","aplazado"] },
    notificationResults: { title: "Avisos de resultados y MVP", description: "Resultados, confirmaciones, votación y premios MVP.", section: "preferences", keywords: ["notificaciones resultados","resultado","confirmación","mvp","votación"] },
    notificationChat: { title: "Avisos del chat", description: "Mensajes de los chats de tus partidos y de tu liga.", section: "preferences", keywords: ["notificaciones chat","mensajes","chat","mención"] },
    notificationLeagueUpdates: { title: "Avisos de actualizaciones de liga", description: "Jornadas, temporadas, jugadores, comunicados y cuentas.", section: "preferences", keywords: ["notificaciones liga","jornada","temporada","plantilla","comunicado","anuncio","cuenta","jugador"] },
    notificationPayments: { title: "Avisos de pagos", description: "Pagos de pista recibidos y recordatorios de pago.", section: "preferences", keywords: ["notificaciones pagos","pago","cobro","recordatorio pago","reserva pista"] },
    threeSets: { title: "Regla de tres sets", description: "Configura si todos los partidos deben completar tres sets.", section: "season", keywords: ["tres sets", "3 sets", "sets completos", "regla partido"] },
    matchActions: { title: "Acciones de partido", description: "Permite incidencias y gestión de suplentes durante la temporada.", section: "season", keywords: ["incidencias", "suplentes", "acciones jugadores", "permisos partido"] },
    incidents: { title: "Buzón de incidencias", description: "Revisa y resuelve incidencias comunicadas en partidos.", section: "admin", keywords: ["incidencias", "problemas partido", "resolver", "buzón incidencias"] },
    announcements: { title: "Comunicados", description: "Publica avisos para toda la liga, una temporada o jugadores concretos.", section: "admin", keywords: ["anuncios", "comunicados", "mensaje liga", "avisar jugadores"] },
    mediaKit: { title: "Centro de difusión", description: "Genera imágenes de reglas, inscripciones, calendario, inicio y cuenta atrás para compartir.", section: "admin", keywords: ["centro de difusión", "centro de difusion", "media kit", "compartir imagen", "reglas", "inscripciones", "calendario", "imagen cuenta atrás", "imagen cuenta atras", "pieza cuenta atrás"] },
    substitutes: { title: "Suplentes y reemplazos", description: "Gestiona la bolsa, sustituciones puntuales y reemplazos permanentes.", section: "admin", keywords: ["suplente", "sustitución", "reemplazo", "ausencia"] },
    adminMvp: { title: "Administrar MVP", description: "Consulta y gestiona los MVP de jornadas y temporada.", section: "admin", keywords: ["mvp jornada", "mvp temporada", "mejor jugador"] },
    exports: { title: "Exportar datos", description: "Descarga clasificaciones y resultados en CSV.", section: "admin", keywords: ["exportar", "csv", "descargar datos", "clasificación", "resultados"] },
    applicationAdmin: { title: "Gestión de la app", description: "Administra usuarios, ubicaciones y controles globales.", section: "admin", keywords: ["superusuario", "usuarios globales", "ubicaciones", "lugares", "aplicación"] },
    competitivePlayerImages: { title: "Imágenes competitivas de jugadores", description: "Gestiona la imagen competitiva que prevalece en las ligas sin modificar la imagen global de la cuenta.", section: "admin", keywords: ["imagen competitiva", "foto competitiva", "foto jugador", "imagen jugador", "avatar competitivo", "override imagen", "usar global"] },
    applicationSuggestions: { title: "Sugerencias recibidas", description: "Revisa y clasifica las propuestas enviadas por los usuarios.", section: "admin", keywords: ["buzón sugerencias", "feedback usuarios", "ideas recibidas", "propuestas"] },
    qa: { title: "Herramientas de prueba", description: "Simula resultados, votos y confirmaciones.", section: "testing", keywords: ["qa", "test", "simular", "pruebas"] },
  },
  en: {
    language: { title: "Language", description: "Change the application language.", section: "preferences", keywords: ["english", "spanish", "basque", "locale"] },
    appearance: { title: "Themes and appearance", description: "Combine a light, dark or system theme with Classic or Competition styling.", section: "preferences", keywords: ["theme", "dark mode", "light", "system", "classic", "plain", "flat", "colorful", "competition", "style", "colors", "design", "palette", "indigo", "violet", "midnight blue", "sky blue", "sage", "forest", "burgundy", "dusty pink", "sand", "terracotta", "graphite", "ice blue"] },
    sounds: { title: "Sounds and alerts", description: "Customize and test tournament alerts.", section: "preferences", keywords: ["sound", "tournaments", "volume", "voice", "whistle", "countdown", "audio", "horn"] },
    notifications: { title: "Notifications", description: "Enable push and choose personal alerts.", section: "preferences", keywords: ["push", "alerts", "reminders", "matches", "results", "rounds", "MVP", "payments", "match reminder"] },
    payments: { title: "My payments", description: "Review debts, collections and bookings.", section: "account", keywords: ["money", "debt", "court", "fee", "registration", "court payment", "booking", "transfer"] },
    availability: { title: "My availability", description: "Define when you can play.", section: "preferences", keywords: ["schedule", "days", "time slots"] },
    avatarLab: { title: "Avatar lab", description: "Try Big Smile and Notion Avatar without changing your profile.", section: "testing", keywords: ["avatar", "avatars", "dicebear", "big smile", "notion", "experimental", "lab"] },
    help: { title: "Help", description: "Review rules and application concepts.", section: "help", keywords: ["rules", "star point", "tie break", "tutorial"] },
    tutorialVideos: { title: "Tutorial videos", description: "Watch short videos to learn how to use the app.", section: "help", keywords: ["videos", "tutorial", "tutorials", "learn", "how to use", "guide", "help"] },
    tutorialAdmin: { title: "Manage tutorials", description: "Upload tutorial videos and choose who sees them.", section: "admin", keywords: ["videos", "tutorial", "tutorials", "upload video", "audience", "public", "leagues"] },
    changelog: { title: "Change log", description: "Review updates and fixes by version.", section: "help", keywords: ["versions", "updates", "changes", "releases", "changelog", "log"] },
    aboutApp: { title: "About Smash & Lob", description: "View the public description and the application's main features.", section: "help", keywords: ["about", "public information", "features", "what is", "application"] },
    privacy: { title: "Privacy policy", description: "Review what data is used and how to exercise your rights.", section: "help", keywords: ["privacy", "data", "gdpr", "data protection", "google", "rights"] },
    terms: { title: "Terms of use", description: "Review the rules and responsibilities for using the application.", section: "help", keywords: ["terms", "legal", "rules", "responsibility", "conditions"] },
    activity: { title: "League activity", description: "Review the history of changes and actions.", section: "league", keywords: ["history", "audit", "events", "changes"] },
    adminView: { title: "Experience mode", description: "Switch between Administrator, Player and Player experience without changing your real permissions.", section: "preferences", keywords: ["administrator", "admin view", "player mode", "player experience", "simulate player", "admin permissions"] },
    leagues: { title: "My Competitions", description: "Access your leagues and friendlies. Tournaments coming soon.", section: "league", keywords: ["switch league", "selector", "spectator", "competitions", "friendlies", "tournaments", "my matches"] },
    account: { title: "My profile", description: "Edit your name and profile image.", section: "account", keywords: ["photo", "avatar", "google", "email", "profile", "name"] },
    joinLeague: { title: "Join a league", description: "Enter with an invitation code or link.", section: "account", keywords: ["invitation", "code", "join", "link"] },
    createLeague: { title: "Create a new league", description: "Create a competition from scratch.", section: "league", keywords: ["new", "create", "competition", "create league", "new league", "add league"] },
    unlink: { title: "Unlink from this league", description: "Release your player without deleting history.", section: "account", keywords: ["leave", "unlink", "exit", "leave league", "release player"] },
    adminPanel: { title: "Admin panel", description: "Open all league management tools.", section: "admin", keywords: ["admin", "management", "configure", "league administration"] }, organizeTournament: { title: "Organize a tournament", description: "Choose a season and create a tournament with its players.", section: "admin", keywords: ["tournament", "create tournament", "season players", "tournament from league", "organize competition"] },
    deleteLeague: { title: "Delete league", description: "Open the danger zone to delete the league.", section: "admin", keywords: ["delete league", "remove league", "danger zone", "close league permanently"] },
    leagueIdentity: { title: "League identity", description: "Edit name, description, logo and recommendations.", section: "league", keywords: ["logo", "name", "description", "image", "change league name", "edit league", "league logo", "recommendations"] },
    leagueRecommendations: { title: "League recommendations", description: "Edit the balls, courts, equipment and practical advice recommended for players.", section: "league", keywords: ["recommendation", "recommendations", "balls", "courts", "clubs", "equipment", "gear", "advice", "league guide"] },
    leaguePlaces: { title: "Regular venues", description: "Manage courts and locations.", section: "league", keywords: ["courts", "locations", "address", "club"] },
    profileHistory: { title: "Historical statistics", description: "Allow previous seasons to be viewed from player profiles.", section: "league", keywords: ["profile", "statistics", "history", "seasons", "current season"] },
    statusColors: { title: "Status colours", description: "Enable or disable colours in labels.", section: "league", keywords: ["colors", "labels", "status", "grey"] },
    playerInvites: { title: "Player invitations", description: "Share or regenerate player access.", section: "league", keywords: ["invite", "code", "link", "players", "invitation code", "invitation link", "regenerate code"] },
    users: { title: "Players and users", description: "Manage linked accounts and permissions.", section: "league", keywords: ["accounts", "roles", "admins", "linked", "league players", "league users", "permissions"] },
    spectators: { title: "Spectators", description: "Review and remove read-only access.", section: "league", keywords: ["audience", "read only", "spectator invite"] },
    rankingAvatars: { title: "Photos in standings", description: "Show or hide avatars in Ranking and Home.", section: "league", keywords: ["photos", "images", "avatars", "ranking", "home"] },
    audit: { title: "History and audit", description: "Review all administrative activity.", section: "admin", keywords: ["activity", "log", "events"] },
    leagueNotifications: { title: "League notifications", description: "Enable or disable each general alert type.", section: "admin", keywords: ["push", "types", "alerts", "reminders", "match notifications", "results", "rounds", "MVP", "payments"] },
    seasonAdmin: { title: "Manage season", description: "Manage calendar, rules and status.", section: "season", keywords: ["season", "rounds", "configuration", "configure season", "season settings", "season rules"] },
    startSeason: { title: "Start season", description: "Review requirements and start the competition.", section: "season", keywords: ["begin season", "start season", "activate season", "kick off"] },
    scheduledStart: { title: "Scheduled start", description: "Schedule, change or disable the start date and time of a pending season.", section: "season", keywords: ["scheduled start", "scheduled season", "start date", "start time", "schedule start", "countdown"] },
    preseasonSecrets: { title: "Secret phase", description: "Choose when safe Round 1 information becomes visible before the season starts.", section: "season", keywords: ["secret phase", "preseason", "pairings", "updates", "scheduled start"] },
    openingRound: { title: "Opening Round", description: "Set the shared date, time and location for the special Round 1 event.", section: "season", keywords: ["opening round", "opening day", "opening date", "opening time", "opening location", "round 1"] },
    organizationBalls: { title: "Organisation-assigned balls", description: "Set custodian priority or choose eligible players and see who brings balls to each match.", section: "season", keywords: ["organization-assigned balls", "organisation-assigned balls", "ball allocation", "ball distribution", "ball custodian", "custodian priority", "select custodians", "who brings balls"] },
    calendarVisibility: { title: "Calendar visibility", description: "Choose a full calendar or progressive pairing reveals.", section: "season", keywords: ["progressive calendar", "progressive reveal", "secret pairings", "reveal round", "visibility"] },
    rerollCalendar: { title: "Calendar REROLL", description: "Generate another balanced calendar before the season starts.", section: "season", keywords: ["reroll", "regenerate calendar", "new calendar", "spoiler", "balanced"] },
    rounds: { title: "Round management and order", description: "Reorder, activate and finish rounds.", section: "season", keywords: ["order", "rounds", "calendar", "calendar order", "reorder rounds", "activate round"] },
    roundWindow: { title: "Round window", description: "Configure dates and days available per round.", section: "season", keywords: ["window", "dates", "deadline", "overdue"] },
    calendarAudit: { title: "Calendar balance", description: "Check teammates, opponents and matches.", section: "season", keywords: ["calendar audit", "balanced", "pairs", "opponents"] },
    mvp: { title: "MVP system", description: "Configure automatic, voting or disabled MVP.", section: "season", keywords: ["voting", "best player", "star"] },
    confirmations: { title: "Result confirmations", description: "Configure optional or required confirmations.", section: "season", keywords: ["result", "confirm", "dispute", "lock", "mandatory result", "required confirmation", "validate result"] },
    registration: { title: "Registration fee", description: "Enable, disable and edit the fee for a pending season.", section: "season", keywords: ["fee", "payment", "amount", "money", "enable registration", "disable registration", "no registration fee", "season fee", "registration price", "registration purpose"] },
    seasonFinances: { title: "Season finances", description: "Review registration income, record expenses and track the available balance.", section: "admin", keywords: ["season expenses", "expenses", "registration money", "balance", "cash", "accounts", "income", "money left", "finances", "accounting"] },
    seasonPlayers: { title: "Season players", description: "Review season participants.", section: "season", keywords: ["roster", "participants", "players"] },
    closeSeason: { title: "Close or reopen season", description: "Manage the final competition status.", section: "season", keywords: ["finish", "close", "reopen", "close season", "finish season", "reopen season"] },
    deleteSeason: { title: "Delete season", description: "Open the danger zone to delete the season.", section: "admin", keywords: ["delete season", "remove season", "danger zone", "delete calendar"] },
    newSeason: { title: "Create next season", description: "Prepare a new season for the league.", section: "season", keywords: ["new season", "next", "create"] },
    suggestions: { title: "Suggestion box", description: "Propose improvements and new features for the application.", section: "help", keywords: ["suggestion", "idea", "proposal", "app improvement", "feedback", "new feature"] },
    notificationDevice: { title: "Push on this device", description: "Enable or disable notifications on the current device.", section: "preferences", keywords: ["enable push", "disable push", "browser permission", "device", "subscription"] },
    notificationBeforePlay: { title: "Before-you-play alerts", description: "Upcoming-match reminder, ball duty and coin toss.", section: "preferences", keywords: ["upcoming match","match reminder","balls","coin toss","serve"] },
    notificationMatchChanges: { title: "Match change alerts", description: "Date, time, court, bookings and incidents.", section: "preferences", keywords: ["match schedule","schedule change","incident","court booking","postponed"] },
    notificationResults: { title: "Results and MVP alerts", description: "Results, confirmations, voting and MVP awards.", section: "preferences", keywords: ["result","confirmation","mvp","vote"] },
    notificationChat: { title: "Chat alerts", description: "Messages in your match and league chats.", section: "preferences", keywords: ["chat","messages","mention"] },
    notificationLeagueUpdates: { title: "League update alerts", description: "Rounds, seasons, players, announcements and accounts.", section: "preferences", keywords: ["round","season","roster","announcement","account","player"] },
    notificationPayments: { title: "Payment alerts", description: "Court payments received and payment reminders.", section: "preferences", keywords: ["payment","collection","payment reminder","court booking"] },
    threeSets: { title: "Three-set rule", description: "Choose whether every match must complete three sets.", section: "season", keywords: ["three sets", "3 sets", "complete sets", "match rule"] },
    matchActions: { title: "Match actions", description: "Allow incidents and substitute management during the season.", section: "season", keywords: ["incidents", "substitutes", "player actions", "match permissions"] },
    incidents: { title: "Incident inbox", description: "Review and resolve incidents reported in matches.", section: "admin", keywords: ["incidents", "match problem", "resolve", "incident inbox"] },
    announcements: { title: "Announcements", description: "Publish messages for the league, a season or selected players.", section: "admin", keywords: ["announcements", "league message", "notify players"] },
    mediaKit: { title: "Media center", description: "Generate shareable images for rules, registration, calendar, season start and countdown.", section: "admin", keywords: ["media center", "media kit", "share image", "rules", "registration", "calendar", "season start", "countdown image", "countdown post"] },
    substitutes: { title: "Substitutes and replacements", description: "Manage the pool, one-off substitutions and permanent replacements.", section: "admin", keywords: ["substitute", "substitution", "replacement", "absence"] },
    adminMvp: { title: "Manage MVP", description: "Review and manage round and season MVP awards.", section: "admin", keywords: ["round mvp", "season mvp", "best player"] },
    exports: { title: "Export data", description: "Download standings and results as CSV.", section: "admin", keywords: ["export", "csv", "download data", "standings", "results"] },
    applicationAdmin: { title: "App management", description: "Manage users, locations and global controls.", section: "admin", keywords: ["superuser", "global users", "locations", "venues", "application"] },
    competitivePlayerImages: { title: "Competitive player images", description: "Manage the competitive image used in leagues without changing the global account image.", section: "admin", keywords: ["competitive image", "competitive photo", "player photo", "player image", "competitive avatar", "image override", "use global"] },
    applicationSuggestions: { title: "Received suggestions", description: "Review and classify proposals sent by users.", section: "admin", keywords: ["suggestion inbox", "user feedback", "received ideas", "proposals"] },
    qa: { title: "Testing tools", description: "Simulate results, votes and confirmations.", section: "testing", keywords: ["qa", "test", "simulate", "testing"] },
  },
  eu: {
    language: { title: "Hizkuntza", description: "Aldatu aplikazioaren hizkuntza.", section: "preferences", keywords: ["euskara", "gaztelania", "ingelesa"] },
    appearance: { title: "Gaiak eta itxura", description: "Konbinatu gai argia, iluna edo sistemakoa Klasikoa edo Competition estiloarekin.", section: "preferences", keywords: ["gaia", "modu iluna", "argia", "sistema", "klasikoa", "laua", "koloretsua", "competition", "estiloa", "koloreak", "diseinua", "paleta", "indigoa", "bioleta", "gau-urdina", "zeru-urdina", "salbia", "basoa", "borgoina", "arrosa hautseztatua", "harea", "terrakota", "grafitoa", "izotz-urdina"] },
    sounds: { title: "Soinuak eta abisuak", description: "Pertsonalizatu eta probatu txapelketen abisuak.", section: "preferences", keywords: ["soinua", "txapelketak", "bolumena", "ahotsa", "txistua", "atzerako kontaketa", "audioa"] },
    notifications: { title: "Jakinarazpenak", description: "Aktibatu push eta aukeratu abisu pertsonalak.", section: "preferences", keywords: ["push", "abisuak", "oroigarriak", "partidak", "emaitzak", "jardunaldiak", "MVP", "ordainketak", "partida oroigarria"] },
    payments: { title: "Nire ordainketak", description: "Ikusi zorrak, kobrantzak eta erreserbak.", section: "account", keywords: ["dirua", "zor", "pista", "kuota", "izen-ematea", "pista ordainketa", "erreserba", "transferentzia"] },
    availability: { title: "Nire erabilgarritasuna", description: "Adierazi noiz joka dezakezun.", section: "preferences", keywords: ["ordutegiak", "egunak", "tarteak"] },
    avatarLab: { title: "Avatar laborategia", description: "Probatu Big Smile eta Notion Avatar zure profila aldatu gabe.", section: "testing", keywords: ["avatar", "avatarrak", "dicebear", "big smile", "notion", "esperimentala", "laborategia"] },
    help: { title: "Laguntza", description: "Ikusi arauak eta aplikazioaren kontzeptuak.", section: "help", keywords: ["arauak", "star point", "tie break", "tutoriala"] },
    tutorialVideos: { title: "Tutorial bideoak", description: "Ikusi bideo laburrak aplikazioa erabiltzen ikasteko.", section: "help", keywords: ["bideoak", "tutoriala", "tutorialak", "ikasi", "nola erabili", "gida", "laguntza"] },
    tutorialAdmin: { title: "Tutorialak kudeatu", description: "Igo tutorial bideoak eta aukeratu nork ikusten dituen.", section: "admin", keywords: ["bideoak", "tutoriala", "tutorialak", "bideoa igo", "hartzaileak", "publikoa", "ligak"] },
    changelog: { title: "Aldaketen erregistroa", description: "Ikusi bertsio bakoitzeko berritasunak eta zuzenketak.", section: "help", keywords: ["bertsioak", "berritasunak", "aldaketak", "eguneraketak", "changelog", "log"] },
    aboutApp: { title: "Smash & Lob-i buruz", description: "Ikusi aplikazioaren deskribapen publikoa eta funtzio nagusiak.", section: "help", keywords: ["buruz", "informazio publikoa", "funtzioak", "zer da", "aplikazioa"] },
    privacy: { title: "Pribatutasun politika", description: "Ikusi zer datu erabiltzen diren eta nola erabili zure eskubideak.", section: "help", keywords: ["pribatutasuna", "datuak", "rgpd", "datu babesa", "google", "eskubideak"] },
    terms: { title: "Erabilera baldintzak", description: "Ikusi aplikazioa erabiltzeko arauak eta erantzukizunak.", section: "help", keywords: ["baldintzak", "legal", "arauak", "erantzukizuna", "terminoak"] },
    activity: { title: "Ligako jarduera", description: "Ikusi aldaketen eta ekintzen historia.", section: "league", keywords: ["historia", "auditoria", "gertaerak", "aldaketak"] },
    adminView: { title: "Esperientzia modua", description: "Aldatu Administratzaile, Jokalari eta Jokalari esperientzia moduen artean benetako baimenak aldatu gabe.", section: "preferences", keywords: ["administratzailea", "admin ikuspegia", "jokalari modua", "jokalari esperientzia", "jokalaria simulatu", "admin baimenak"] },
    leagues: { title: "Nire lehiaketak", description: "Sartu zure ligetara eta lagunartekoetara. Txapelketak laster.", section: "league", keywords: ["liga aldatu", "hautatzailea", "ikuslea", "lehiaketak", "lagunartekoak", "txapelketak", "nire partidak"] },
    account: { title: "Nire profila", description: "Editatu izena eta profileko irudia.", section: "account", keywords: ["argazkia", "avatarra", "google", "emaila", "profila", "izena"] },
    joinLeague: { title: "Liga batera sartu", description: "Sartu gonbidapen kode edo esteka batekin.", section: "account", keywords: ["gonbidapena", "kodea", "sartu", "lotu"] },
    createLeague: { title: "Liga berria sortu", description: "Sortu lehiaketa hutsetik.", section: "league", keywords: ["berria", "sortu", "lehiaketa", "liga sortu", "liga berria", "liga gehitu"] },
    unlink: { title: "Liga honetatik deslotu", description: "Askatu jokalaria historia ezabatu gabe.", section: "account", keywords: ["irten", "utzi", "deslotu", "ligatik irten", "jokalaria askatu"] },
    adminPanel: { title: "Administratzaile panela", description: "Ireki ligaren kudeaketa tresna guztiak.", section: "admin", keywords: ["admin", "kudeaketa", "konfiguratu", "ligaren administrazioa"] }, organizeTournament: { title: "Txapelketa antolatu", description: "Aukeratu denboraldia eta sortu txapelketa bertako jokalariekin.", section: "admin", keywords: ["txapelketa", "txapelketa sortu", "denboraldiko jokalariak", "ligatik txapelketa", "lehiaketa antolatu"] },
    deleteLeague: { title: "Liga ezabatu", description: "Ireki arrisku-eremua liga ezabatzeko.", section: "admin", keywords: ["liga ezabatu", "liga kendu", "arrisku eremua", "liga behin betiko itxi"] },
    leagueIdentity: { title: "Ligaren identitatea", description: "Editatu izena, deskribapena, logotipoa eta gomendioak.", section: "league", keywords: ["logoa", "izena", "deskribapena", "irudia", "ligaren izena aldatu", "liga editatu", "ligaren logoa", "gomendioak"] },
    leagueRecommendations: { title: "Ligaren gomendioak", description: "Editatu jokalarientzako gomendatutako pilotak, pistak, ekipamendua eta aholkuak.", section: "league", keywords: ["gomendioa", "gomendioak", "pilotak", "pistak", "klubak", "ekipamendua", "materiala", "aholkuak", "liga gida"] },
    leaguePlaces: { title: "Ohiko lekuak", description: "Kudeatu pistak eta kokapenak.", section: "league", keywords: ["pistak", "kokapenak", "helbidea", "kluba"] },
    profileHistory: { title: "Estatistika historikoak", description: "Aurreko denboraldiak jokalarien profiletan ikusteko aukera ematen du.", section: "league", keywords: ["profila", "estatistikak", "historikoa", "denboraldiak", "uneko denboraldia"] },
    statusColors: { title: "Kolore-kodea", description: "Aktibatu edo desaktibatu etiketen koloreak.", section: "league", keywords: ["koloreak", "etiketak", "egoerak", "grisa"] },
    playerInvites: { title: "Jokalarien gonbidapenak", description: "Partekatu edo berritu jokalarien sarbidea.", section: "league", keywords: ["gonbidatu", "kodea", "esteka", "jokalariak", "gonbidapen kodea", "gonbidapen esteka", "kodea berritu"] },
    users: { title: "Jokalariak eta erabiltzaileak", description: "Kudeatu lotutako kontuak eta baimenak.", section: "league", keywords: ["kontuak", "rolak", "administratzaileak", "lotuta", "ligako jokalariak", "ligako erabiltzaileak", "baimenak"] },
    spectators: { title: "Ikusleak", description: "Ikusi eta kendu irakurketa hutseko sarbideak.", section: "league", keywords: ["publikoa", "irakurketa hutsa", "ikusle gonbidapena"] },
    rankingAvatars: { title: "Argazkiak sailkapenean", description: "Erakutsi edo ezkutatu avatarrak Ranking eta Homen.", section: "league", keywords: ["argazkiak", "irudiak", "avatarrak", "ranking", "home"] },
    audit: { title: "Historia eta auditoria", description: "Ikusi administrazio jarduera osoa.", section: "admin", keywords: ["jarduera", "erregistroa", "gertaerak"] },
    leagueNotifications: { title: "Ligako jakinarazpenak", description: "Aktibatu edo desaktibatu abisu mota bakoitza.", section: "admin", keywords: ["push", "motak", "abisuak", "oroigarriak", "partiden jakinarazpenak", "emaitzak", "jardunaldiak", "MVP", "ordainketak"] },
    seasonAdmin: { title: "Denboraldia administratu", description: "Kudeatu egutegia, arauak eta egoera.", section: "season", keywords: ["denboraldia", "jardunaldiak", "konfigurazioa", "denboraldia konfiguratu", "denboraldi ezarpenak", "denboraldi arauak"] },
    startSeason: { title: "Denboraldia hasi", description: "Egiaztatu baldintzak eta hasi lehiaketa.", section: "season", keywords: ["denboraldia hasi", "denboraldia abiatu", "denboraldia aktibatu", "hasiera"] },
    scheduledStart: { title: "Programatutako hasiera", description: "Programatu, aldatu edo desaktibatu hasi gabeko denboraldiaren hasiera-data eta ordua.", section: "season", keywords: ["programatutako hasiera", "programatutako denboraldia", "hasiera data", "hasiera ordua", "hasiera programatu", "atzerako kontaketa", "countdown"] },
    preseasonSecrets: { title: "Fase sekretua", description: "Aukeratu noiz erakutsi 1. jardunaldiko informazio segurua denboraldia hasi aurretik.", section: "season", keywords: ["fase sekretua", "sekretuak", "denboraldi-aurrea", "parekatzeak", "berriak", "programatutako hasiera"] },
    openingRound: { title: "Irekiera-jardunaldia", description: "Ezarri 1. jardunaldi bereziaren data, ordua eta kokapen komuna.", section: "season", keywords: ["irekiera jardunaldia", "irekiera", "irekiera data", "irekiera ordua", "irekiera kokapena", "1 jardunaldia"] },
    organizationBalls: { title: "Antolakuntzak esleitutako pilotak", description: "Ezarri zaindarien lehentasuna edo aukeratu zaindari izan daitezkeen jokalariak.", section: "season", keywords: ["antolakuntzak esleitutako pilotak", "pilota banaketa", "pilotak banatu", "piloten zaindaria", "zaindarien lehentasuna", "zaindariak aukeratu", "pilotak nork eraman"] },
    calendarVisibility: { title: "Egutegiaren ikusgarritasuna", description: "Aukeratu egutegi osoa edo parekatzeen desblokeo progresiboa.", section: "season", keywords: ["egutegi progresiboa", "desblokeo progresiboa", "parekatze sekretuak", "jardunaldia erakutsi", "ikusgarritasuna"] },
    rerollCalendar: { title: "Egutegiaren REROLL", description: "Sortu beste egutegi orekatu bat denboraldia hasi aurretik.", section: "season", keywords: ["reroll", "egutegia birsortu", "beste egutegi bat", "spoiler", "orekatua"] },
    rounds: { title: "Jardunaldien kudeaketa eta ordena", description: "Berrantolatu, aktibatu eta amaitu jardunaldiak.", section: "season", keywords: ["ordena", "jardunaldiak", "egutegia", "egutegi ordena", "jardunaldiak berrantolatu", "jardunaldia aktibatu"] },
    roundWindow: { title: "Jardunaldi-marjina", description: "Konfiguratu jardunaldi bakoitzeko datak eta egunak.", section: "season", keywords: ["marjina", "datak", "epea", "epez kanpo"] },
    calendarAudit: { title: "Egutegiaren oreka", description: "Egiaztatu bikotekideak, aurkariak eta partidak.", section: "season", keywords: ["egutegi auditoria", "orekatua", "bikoteak", "aurkariak"] },
    mvp: { title: "MVP sistema", description: "Konfiguratu MVP automatikoa, bozketa edo desaktibatua.", section: "season", keywords: ["bozketa", "jokalari onena", "izarra"] },
    confirmations: { title: "Emaitzen baieztapena", description: "Konfiguratu aukerako edo nahitaezko baieztapenak.", section: "season", keywords: ["emaitza", "baieztatu", "eztabaidatu", "finkatu", "nahitaezko emaitza", "nahitaezko baieztapena", "emaitza baliozkotu"] },
    registration: { title: "Izen-ematea", description: "Aktibatu, desaktibatu eta aldatu hasi gabeko denboraldiko kuota.", section: "season", keywords: ["kuota", "ordainketa", "zenbatekoa", "dirua", "izen-ematea aktibatu", "izen-ematea desaktibatu", "izen-ematerik gabe", "denboraldi kuota", "izen-emate prezioa", "izen-emate kontzeptua"] },
    seasonFinances: { title: "Denboraldiko ekonomia", description: "Ikusi izen-emateetatik jasotakoa, erregistratu gastuak eta kontrolatu saldo erabilgarria.", section: "admin", keywords: ["denboraldiko gastuak", "gastuak", "izen-emate dirua", "saldoa", "kutxa", "kontuak", "diru-sarrerak", "geratzen den dirua", "ekonomia", "kontabilitatea"] },
    seasonPlayers: { title: "Denboraldiko jokalariak", description: "Ikusi denboraldiko parte-hartzaileak.", section: "season", keywords: ["zerrenda", "parte-hartzaileak", "jokalariak"] },
    closeSeason: { title: "Denboraldia itxi edo berrireki", description: "Kudeatu lehiaketaren amaierako egoera.", section: "season", keywords: ["amaitu", "itxi", "berrireki", "denboraldia itxi", "denboraldia amaitu", "denboraldia berrireki"] },
    deleteSeason: { title: "Denboraldia ezabatu", description: "Ireki arrisku-eremua denboraldia ezabatzeko.", section: "admin", keywords: ["denboraldia ezabatu", "denboraldia kendu", "arrisku eremua", "egutegia ezabatu"] },
    newSeason: { title: "Hurrengo denboraldia sortu", description: "Prestatu ligaren denboraldi berria.", section: "season", keywords: ["denboraldi berria", "hurrengoa", "sortu"] },
    suggestions: { title: "Iradokizun-postontzia", description: "Proposatu aplikaziorako hobekuntzak eta funtzio berriak.", section: "help", keywords: ["iradokizuna", "ideia", "proposamena", "hobekuntza", "feedback", "funtzio berria"] },
    notificationDevice: { title: "Push gailu honetan", description: "Aktibatu edo desaktibatu jakinarazpenak uneko gailuan.", section: "preferences", keywords: ["push aktibatu", "push desaktibatu", "nabigatzaile baimena", "gailua", "harpidetza"] },
    notificationBeforePlay: { title: "Jokatu aurreko abisuak", description: "Hurrengo partidaren oroigarria, baloiak eta zerbitzuaren zozketa.", section: "preferences", keywords: ["hurrengo partida","partida oroigarria","baloiak","zozketa","zerbitzua"] },
    notificationMatchChanges: { title: "Zure partidetako aldaketen abisuak", description: "Data, ordua, pista, erreserbak eta gorabeherak.", section: "preferences", keywords: ["partida programazioa","ordutegi aldaketa","gorabehera","pista erreserba"] },
    notificationResults: { title: "Emaitza eta MVP abisuak", description: "Emaitzak, baieztapenak, bozketa eta MVP sariak.", section: "preferences", keywords: ["emaitza","baieztapena","mvp","bozketa"] },
    notificationChat: { title: "Txataren abisuak", description: "Zure partiden eta ligako txatetako mezuak.", section: "preferences", keywords: ["txata","mezuak","aipamena"] },
    notificationLeagueUpdates: { title: "Ligaren eguneratzeen abisuak", description: "Jardunaldiak, denboraldiak, jokalariak, komunikatuak eta kontuak.", section: "preferences", keywords: ["jardunaldia","denboraldia","zerrenda","komunikatua","kontua","jokalaria"] },
    notificationPayments: { title: "Ordainketen abisuak", description: "Jasotako pista ordainketak eta ordainketa oroigarriak.", section: "preferences", keywords: ["ordainketa","kobrantza","ordainketa oroigarria","pista erreserba"] },
    threeSets: { title: "Hiru seteko araua", description: "Konfiguratu partida guztiek hiru set osatu behar dituzten.", section: "season", keywords: ["hiru set", "3 set", "set osoak", "partida araua"] },
    matchActions: { title: "Partidako ekintzak", description: "Baimendu gorabeherak eta ordezkoen kudeaketa denboraldian.", section: "season", keywords: ["gorabeherak", "ordezkoak", "jokalari ekintzak", "partida baimenak"] },
    incidents: { title: "Gorabeheren postontzia", description: "Berrikusi eta konpondu partidetan jakinarazitako gorabeherak.", section: "admin", keywords: ["gorabeherak", "partida arazoa", "konpondu", "postontzia"] },
    announcements: { title: "Komunikatuak", description: "Argitaratu mezuak liga, denboraldi edo jokalari jakinentzat.", section: "admin", keywords: ["iragarkiak", "komunikatuak", "liga mezua", "jokalariak abisatu"] },
    mediaKit: { title: "Hedapen-zentroa", description: "Sortu partekatzeko irudiak arauentzat, izen-emateentzat, egutegiarentzat, hasierarentzat eta atzerako kontaketarentzat.", section: "admin", keywords: ["hedapen zentroa", "media kit", "irudia partekatu", "arauak", "izen-ematea", "egutegia", "atzerako kontaketa irudia", "atzerako kontaketa pieza"] },
    substitutes: { title: "Ordezkoak eta ordezkapenak", description: "Kudeatu poltsa, behin-behineko ordezkapenak eta behin betiko aldaketak.", section: "admin", keywords: ["ordezkoa", "ordezkapena", "aldaketa", "hutsegitea"] },
    adminMvp: { title: "MVP administratu", description: "Berrikusi eta kudeatu jardunaldi eta denboraldiko MVP sariak.", section: "admin", keywords: ["jardunaldi mvp", "denboraldi mvp", "jokalari onena"] },
    exports: { title: "Datuak esportatu", description: "Deskargatu sailkapenak eta emaitzak CSV formatuan.", section: "admin", keywords: ["esportatu", "csv", "datuak deskargatu", "sailkapena", "emaitzak"] },
    applicationAdmin: { title: "App-aren kudeaketa", description: "Kudeatu erabiltzaileak, kokapenak eta kontrol orokorrak.", section: "admin", keywords: ["supererabiltzailea", "erabiltzaile orokorrak", "kokapenak", "lekuak", "aplikazioa"] },
    competitivePlayerImages: { title: "Jokalarien lehia-irudiak", description: "Kudeatu ligetan erabiltzen den lehia-irudia kontuaren irudi globala aldatu gabe.", section: "admin", keywords: ["lehia irudia", "lehia argazkia", "jokalari argazkia", "jokalari irudia", "lehia avatarra", "irudi override", "globala erabili"] },
    applicationSuggestions: { title: "Jasotako iradokizunak", description: "Berrikusi eta sailkatu erabiltzaileek bidalitako proposamenak.", section: "admin", keywords: ["iradokizun postontzia", "erabiltzaile feedback", "jasotako ideiak", "proposamenak"] },
    qa: { title: "Proba tresnak", description: "Simulatu emaitzak, botoak eta baieztapenak.", section: "testing", keywords: ["qa", "test", "simulatu", "probak"] },
  },
}

const routeById: Record<string, string> = {
  language: "/settings#language",
  appearance: "/settings/appearance",
  sounds: "/settings/sounds",
  notifications: "/settings/notifications",
  payments: "/payments",
  availability: "/settings/profile#availability",
  avatarLab: "/experimental/avatar-lab",
  help: "/help",
  tutorialVideos: "/help#videos-tutoriales",
  tutorialAdmin: "/admin/tutorials",
  changelog: "/changelog",
  aboutApp: "/about",
  privacy: "/privacy",
  terms: "/terms",
  suggestions: "/settings/suggestions",
  notificationDevice: "/settings/notifications#device",
  notificationBeforePlay: "/settings/notifications#before-play",
  notificationMatchChanges: "/settings/notifications#match-changes",
  notificationResults: "/settings/notifications#results",
  notificationChat: "/settings/notifications#chat",
  notificationLeagueUpdates: "/settings/notifications#league-updates",
  notificationPayments: "/settings/notifications#payments",
  activity: "/activity?scope=all",
  adminView: "/settings#admin-view",
  leagues: "/leagues",
  account: "/settings/profile",
  joinLeague: "/invite",
  createLeague: "/league/new",
  unlink: "/settings#unlink",
  adminPanel: "/admin", organizeTournament: "/admin#organize-tournament",
  deleteLeague: "/admin/league#zona-sensible",
  leagueIdentity: "/admin/league#identidad",
  leagueRecommendations: "/admin/league#recomendaciones",
  leaguePlaces: "/admin/league#lugares",
  profileHistory: "/admin/league#estadisticas-perfil",
  statusColors: "/admin#status-colors",
  playerInvites: "/admin#invitations",
  users: "/admin/users#users",
  spectators: "/admin/users#spectators",
  rankingAvatars: "/admin/users#ranking-avatars",
  audit: "/activity?scope=admin",
  leagueNotifications: "/activity?scope=admin#notification-settings",
  seasonAdmin: "/admin/season",
  startSeason: "/admin/season#inicio-temporada",
  scheduledStart: "/admin/season#inicio-programado",
  preseasonSecrets: "/admin/season#fase-secreta",
  openingRound: "/admin/season#margen-jornadas",
  organizationBalls: "/admin/season#bolas-organizacion",
  calendarVisibility: "/admin/season#visibilidad-calendario",
  rerollCalendar: "/admin/season#equilibrio-calendario",
  rounds: "/admin/season#jornadas",
  roundWindow: "/admin/season#margen-jornadas",
  calendarAudit: "/admin/season#equilibrio-calendario",
  mvp: "/admin/season#mvp",
  confirmations: "/admin/season#confirmaciones",
  threeSets: "/admin/season#regla-tres-sets",
  matchActions: "/admin/season#acciones-partido",
  registration: "/admin/season#inscripcion",
  seasonFinances: "/admin/season/finances",
  seasonPlayers: "/admin/season#jugadores",
  closeSeason: "/admin/season#cierre",
  deleteSeason: "/admin/season#zona-sensible",
  newSeason: "/admin/season#nueva-temporada",
  incidents: "/admin/incidents",
  announcements: "/admin/announcements",
  mediaKit: "/admin/media-kit",
  substitutes: "/admin/substitutes",
  adminMvp: "/admin/mvp",
  exports: "/admin/exports",
  applicationAdmin: "/application-admin",
  competitivePlayerImages: "/application-admin/users",
  applicationSuggestions: "/application-admin/suggestions",
  qa: "/admin/qa",
}

const suggestedIds = new Set(["notifications", "appearance", "leagues", "suggestions", "seasonAdmin", "users"])

const stopWordsByLocale: Record<Locale, Set<string>> = {
  es: new Set([
    "a",
    "al",
    "de",
    "del",
    "el",
    "en",
    "esta",
    "este",
    "la",
    "las",
    "lo",
    "los",
    "mi",
    "mis",
    "o",
    "para",
    "por",
    "un",
    "una",
    "y",
    "como",
    "puedo",
    "quiero",
    "necesito",
    "opcion",
    "opciones",
    "ajuste",
    "ajustes",
  ]),
  en: new Set([
    "a",
    "an",
    "and",
    "for",
    "in",
    "my",
    "of",
    "on",
    "or",
    "the",
    "this",
    "to",
    "how",
    "can",
    "want",
    "setting",
    "settings",
    "option",
    "options",
  ]),
  eu: new Set([
    "bat",
    "batera",
    "da",
    "edo",
    "eta",
    "hau",
    "nire",
    "nola",
    "aukera",
    "ezarpen",
    "ezarpenak",
  ]),
}

function normalizeSearchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

function tokenizeSearchText(value: string, locale: Locale) {
  const tokens = normalizeSearchText(value).split(" ").filter(Boolean)
  const meaningfulTokens = tokens.filter(
    (token) => token.length > 1 && !stopWordsByLocale[locale].has(token),
  )

  return meaningfulTokens.length > 0 ? meaningfulTokens : tokens
}

function getTokenVariants(token: string) {
  const variants = new Set([token])

  if (token.length > 4 && token.endsWith("es")) variants.add(token.slice(0, -2))
  if (token.length > 3 && token.endsWith("s")) variants.add(token.slice(0, -1))
  if (token.length > 7 && token.endsWith("ciones")) {
    variants.add(`${token.slice(0, -6)}cion`)
  }
  if (token.length > 6 && token.endsWith("tion")) variants.add(token.slice(0, -4))

  return Array.from(variants)
}

function isAdjacentTransposition(left: string, right: string) {
  if (left.length !== right.length) return false
  const differences: number[] = []

  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) differences.push(index)
    if (differences.length > 2) return false
  }

  return (
    differences.length === 2 &&
    differences[1] === differences[0] + 1 &&
    left[differences[0]] === right[differences[1]] &&
    left[differences[1]] === right[differences[0]]
  )
}

function boundedEditDistance(left: string, right: string, maximum: number) {
  if (Math.abs(left.length - right.length) > maximum) return maximum + 1

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex]

    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost =
        left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1
      const value = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + substitutionCost,
      )

      current.push(value)
    }

    previous = current
  }

  return previous[right.length]
}

function scoreTokenMatch(queryToken: string, candidateToken: string) {
  let bestScore = -1

  for (const queryVariant of getTokenVariants(queryToken)) {
    for (const candidateVariant of getTokenVariants(candidateToken)) {
      if (queryVariant === candidateVariant) bestScore = Math.max(bestScore, 1)
      else if (queryVariant.length >= 2 && candidateVariant.startsWith(queryVariant)) {
        bestScore = Math.max(bestScore, 0.9)
      } else if (candidateVariant.length >= 4 && queryVariant.startsWith(candidateVariant)) {
        bestScore = Math.max(bestScore, 0.78)
      } else if (
        queryVariant.length >= 4 &&
        candidateVariant.length >= 4 &&
        candidateVariant.includes(queryVariant)
      ) {
        bestScore = Math.max(bestScore, 0.68)
      } else if (
        queryVariant.length >= 4 &&
        candidateVariant.length >= 4 &&
        isAdjacentTransposition(queryVariant, candidateVariant)
      ) {
        bestScore = Math.max(bestScore, 0.74)
      } else if (
        queryVariant.length >= 5 &&
        candidateVariant.length >= 5 &&
        queryVariant[0] === candidateVariant[0]
      ) {
        const maximumDistance =
          queryVariant.length >= 9 &&
          candidateVariant.length >= 9 &&
          queryVariant.slice(0, 3) === candidateVariant.slice(0, 3)
            ? 2
            : 1
        const distance = boundedEditDistance(
          queryVariant,
          candidateVariant,
          maximumDistance,
        )

        if (distance === 1) bestScore = Math.max(bestScore, 0.72)
        if (maximumDistance === 2 && distance === 2) {
          bestScore = Math.max(bestScore, 0.5)
        }
      }
    }
  }

  return bestScore
}

function scoreSettingsSearchEntry(
  entry: SettingsSearchEntry,
  rawQuery: string,
  locale: Locale,
) {
  const normalizedQuery = normalizeSearchText(rawQuery)
  const queryTokens = tokenizeSearchText(rawQuery, locale)

  if (!normalizedQuery || queryTokens.length === 0) return 0

  const title = normalizeSearchText(entry.title)
  const description = normalizeSearchText(entry.description)
  const section = normalizeSearchText(entry.section)
  const keywords = entry.keywords.map(normalizeSearchText)
  const fields = [
    { tokens: tokenizeSearchText(entry.title, locale), weight: 42 },
    { tokens: tokenizeSearchText(entry.keywords.join(" "), locale), weight: 28 },
    { tokens: tokenizeSearchText(entry.description, locale), weight: 15 },
    { tokens: tokenizeSearchText(entry.section, locale), weight: 7 },
  ]

  let score = 0
  let matchedTokenCount = 0

  for (const queryToken of queryTokens) {
    let bestTokenScore = -1

    for (const field of fields) {
      for (const candidateToken of field.tokens) {
        const matchScore = scoreTokenMatch(queryToken, candidateToken)
        if (matchScore < 0) continue
        bestTokenScore = Math.max(bestTokenScore, matchScore * field.weight)
      }
    }

    if (bestTokenScore >= 0) {
      matchedTokenCount += 1
      score += bestTokenScore
    }
  }

  if (matchedTokenCount === 0) return -1

  const coverage = matchedTokenCount / queryTokens.length
  if (coverage < 1) {
    if (queryTokens.length <= 2 || coverage < 0.66) return -1
    score -= (queryTokens.length - matchedTokenCount) * 20
  }
  score += coverage * 60

  if (title === normalizedQuery) score += 600
  else if (title.startsWith(normalizedQuery)) score += 320
  else if (title.includes(normalizedQuery)) score += 220

  if (keywords.some((keyword) => keyword === normalizedQuery)) score += 420
  else if (keywords.some((keyword) => keyword.startsWith(normalizedQuery))) {
    score += 230
  } else if (keywords.some((keyword) => keyword.includes(normalizedQuery))) {
    score += 150
  }

  if (description.includes(normalizedQuery)) score += 80
  if (section === normalizedQuery) score += 35

  return score
}

export function searchSettingsEntries(
  entries: SettingsSearchEntry[],
  query: string,
  locale: Locale,
  limit = 16,
) {
  return entries
    .map((entry) => ({
      entry,
      score: scoreSettingsSearchEntry(entry, query, locale),
    }))
    .filter(({ score }) => score >= 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.entry.title.localeCompare(right.entry.title, locale),
    )
    .slice(0, limit)
    .map(({ entry }) => entry)
}

export function getSettingsSearchCopy(locale: Locale) {
  return copyByLocale[locale]
}

export function buildSettingsSearchEntries(
  locale: Locale,
  capabilities: SettingsSearchCapabilities,
): SettingsSearchEntry[] {
  const source = entryCopyByLocale[locale]
  const avatarLabIds = capabilities.avatarLabEnabled ? ["avatarLab"] : []
  const appAdminIds = capabilities.isSuperuser || capabilities.isAppAdmin ? ["tutorialAdmin"] : []
  const superuserIds = capabilities.isSuperuser
    ? ["applicationAdmin", "competitivePlayerImages", "applicationSuggestions"]
    : []
  const ids = capabilities.competitionContext
    ? [
        "language",
        "appearance",
        "sounds",
        "notifications",
        "notificationDevice",
        "notificationBeforePlay",
        "notificationMatchChanges",
        "notificationResults",
        "notificationChat",
        "notificationLeagueUpdates",
        "notificationPayments",
        "payments",
        ...avatarLabIds,
        "help",
        "tutorialVideos",
        "aboutApp",
        "privacy",
        "terms",
        "suggestions",
        "changelog",
        "leagues",
        "account",
        "joinLeague",
        ...(capabilities.canCreateLeague ? ["createLeague"] : []),
        ...appAdminIds,
        ...superuserIds,
      ]
    : capabilities.isSpectator
    ? [
        "language",
        "appearance",
        "sounds",
        "leagues",
        "account",
        ...avatarLabIds,
        "help",
        "tutorialVideos",
        "aboutApp",
        "privacy",
        "terms",
        "suggestions",
        "changelog",
      ]
    : [
        "language",
        "appearance",
        "sounds",
        "notifications",
        "notificationDevice",
        "notificationBeforePlay",
        "notificationMatchChanges",
        "notificationResults",
        "notificationChat",
        "notificationLeagueUpdates",
        "notificationPayments",
        "payments",
        "availability",
        ...avatarLabIds,
        "help",
        "tutorialVideos",
        "aboutApp",
        "privacy",
        "terms",
        "suggestions",
        "changelog",
        "activity",
        ...(capabilities.hasAdminRole ? ["adminView"] : []),
        "leagues",
        "account",
        "joinLeague",
        ...(capabilities.canCreateLeague ? ["createLeague"] : []),
        ...(capabilities.canSelfUnlink ? ["unlink"] : []),
        ...(capabilities.canAccessAdmin
          ? [
              "adminPanel", "organizeTournament",
              "deleteLeague",
              "leagueIdentity",
              "leagueRecommendations",
              "leaguePlaces",
              "profileHistory",
              "statusColors",
              "playerInvites",
              "users",
              "spectators",
              "rankingAvatars",
              "audit",
              "leagueNotifications",
              "seasonAdmin",
              "startSeason",
              "scheduledStart",
              "preseasonSecrets",
              "openingRound",
              "organizationBalls",
              "calendarVisibility",
              "rounds",
              "roundWindow",
              "calendarAudit",
              "rerollCalendar",
              "mvp",
              "confirmations",
              "threeSets",
              "matchActions",
              "registration",
              "seasonFinances",
              "seasonPlayers",
              "closeSeason",
              "deleteSeason",
              "newSeason",
              "incidents",
              "announcements",
              "mediaKit",
              "substitutes",
              "adminMvp",
              "exports",
              ...(capabilities.qaEnabled ? ["qa"] : []),
            ]
          : []),
        ...appAdminIds,
        ...superuserIds,
      ]

  const showTournaments = areTournamentsEnabled() && Boolean(capabilities.tournamentsVisible || capabilities.canCreateTournaments)
  return Array.from(new Set(ids)).filter(id => id === "sounds" ? showTournaments && !capabilities.tournamentsPlayerOnly : id !== "organizeTournament" || showTournaments && Boolean(capabilities.canCreateTournaments)).map((id) => {
    const item = source[id]

    return {
      id,
      title: item.title,
      description: !showTournaments && id === "leagues" ? "" : item.description,
      section: copyByLocale[locale].sections[item.section],
      href: routeById[id],
      keywords: !showTournaments && id === "leagues" ? item.keywords.filter(word => !/torneo|tournament|txapelket/i.test(word)) : item.keywords,
      suggested: suggestedIds.has(id),
    }
  })
}
