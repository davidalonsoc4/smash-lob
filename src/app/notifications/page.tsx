"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useMemo, useState } from "react";
import { AppCard } from "@/components/ui/AppCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { BackButton } from "@/components/ui/BackButton";
import { ClickableChevron } from "@/components/ui/ClickableChevron";
import { useSeasonSettings } from "@/context/SeasonSettingsProvider";
import { useAccountProfile } from "@/context/AccountProfileProvider";
import { useSessionResource } from "@/hooks/useSessionResource";
import { useCurrentUser } from "@/context/CurrentUserProvider";
import { useLeagueAccess } from "@/context/LeagueAccessProvider";
import { useCurrentLeagueData } from "@/hooks/useCurrentLeagueData";
import { useI18n } from "@/i18n/I18nProvider";
import { getIntlLocale } from "@/i18n/localeFormatting";
import type { Locale } from "@/i18n/translations";
import {
  isTargetedCustodianActivityType,
  isTargetedCustodianActivityVisibleToPlayer,
  type ActivityEvent,
} from "@/lib/activity";
import { formatMoney } from "@/lib/courtBooking";
import { buildLeagueNavigationUrl } from "@/lib/leagueNavigation";
import { getScheduleLocationDisplayText } from "@/lib/leagueLocations";
import {
  getNotificationPreferenceKeyForEvent,
  isAlwaysEnabledNotificationEvent,
} from "@/lib/notificationSettings";

type TransferLike = {
  fromPlayerId: string;
  toPlayerId: string;
  amount: number;
  isPaid: boolean;
};

function normalizeEmail(value: string | null | undefined) {
  return value?.trim().toLowerCase() ?? "";
}

function toRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return {};
}

function toStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

function toTransfers(value: unknown): TransferLike[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      const transfer = toRecord(item);
      const fromPlayerId = String(transfer.fromPlayerId ?? "");
      const toPlayerId = String(transfer.toPlayerId ?? "");
      const amount = Number(transfer.amount);

      if (!fromPlayerId || !toPlayerId || !Number.isFinite(amount)) {
        return null;
      }

      return {
        fromPlayerId,
        toPlayerId,
        amount,
        isPaid: Boolean(transfer.isPaid),
      };
    })
    .filter((item): item is TransferLike => Boolean(item));
}

function formatNotificationDate(value: string, locale: Locale) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(getIntlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getNotificationUrl(event: ActivityEvent) {
  let targetPath = "/activity?scope=mine";

  if (event.matchId) {
    targetPath = event.type === "match_chat_message" ? `/match/${event.matchId}/chat` : `/match/${event.matchId}`;
  } else if (
    event.type === "season_created" ||
    event.type === "season_duplicated" ||
    event.type === "season_started" ||
    event.type === "season_opening_announced" ||
    event.type === "season_finished" ||
    event.type === "round_in_play" ||
    event.type === "round_pairings_revealed" ||
    event.type === "round_mvp_awarded" ||
    event.type === "season_registration_payment_reminder" ||
    event.type === "league_announcement_published"
  ) {
    targetPath = "/league/home";
  }

  if ((event.type === "league_chat_announcement" || event.type === "league_chat_message") && event.seasonId) {
    targetPath = `/league-chat/${event.seasonId}`;
  }

  return buildLeagueNavigationUrl({
    leagueId: event.leagueId,
    targetPath,
  });
}

function isMatchParticipantNotification(event: ActivityEvent) {
  return (
    event.type === "match_scheduled" ||
    event.type === "match_schedule_updated" ||
    event.type === "match_upcoming_reminder" ||
    event.type === "match_coin_toss_open" ||
    event.type === "match_postponed" ||
    event.type === "match_incident_reported" ||
    event.type === "match_incident_resolved" ||
    event.type === "match_incident_cleared" ||
    event.type === "match_result_saved" ||
    event.type === "match_result_updated" ||
    event.type === "match_result_cleared" ||
    event.type === "match_result_missing_reminder" ||
    event.type === "match_result_confirmation_reminder" ||
    event.type === "match_mvp_vote_reminder" ||
    event.type === "match_mvp_awarded" ||
    event.type === "match_chat_message"
  );
}

function isLeagueWideNotification(event: ActivityEvent) {
  return (
    event.type === "season_created" ||
    event.type === "season_duplicated" ||
    event.type === "season_started" ||
    event.type === "season_opening_announced" ||
    event.type === "season_finished" ||
    event.type === "round_pairings_revealed"
  );
}

function isNotificationForCurrentUser({
  event,
  currentUserId,
  currentUserMatchIds,
  currentUserEmail,
  isAdmin,
}: {
  event: ActivityEvent;
  currentUserId: string;
  currentUserMatchIds: Set<string>;
  currentUserEmail: string;
  isAdmin: boolean;
}) {
  if (
    !getNotificationPreferenceKeyForEvent(event.type) &&
    !isAlwaysEnabledNotificationEvent(event.type)
  ) {
    return false;
  }

  if (
    currentUserEmail &&
    normalizeEmail(event.actorEmail) === currentUserEmail &&
    event.metadata.includeActor !== true
  ) {
    return false;
  }

  const metadata = event.metadata;
  const participantIds = toStringArray(metadata.participantIds);
  const targetPlayerIds = toStringArray(metadata.targetPlayerIds);

  if (event.type === "match_incident_reported" && isAdmin) {
    return true;
  }

  if (event.type === "league_announcement_published") {
    return targetPlayerIds.length === 0 || targetPlayerIds.includes(currentUserId);
  }

  if (event.type === "league_chat_announcement" || event.type === "league_chat_message") {
    return targetPlayerIds.includes(currentUserId);
  }

  if (isLeagueWideNotification(event)) {
    return true;
  }

  if (event.type === "round_in_play") {
    return !participantIds.includes(currentUserId);
  }

  if (
    event.type === "match_mvp_vote_reminder" ||
    event.type === "match_mvp_awarded" ||
    event.type === "match_result_confirmation_reminder" ||
    event.type === "match_result_disputed" ||
    event.type === "round_mvp_awarded"
  ) {
    return toStringArray(metadata.targetPlayerIds).includes(currentUserId);
  }

  if (isTargetedCustodianActivityType(event.type, metadata)) {
    return isTargetedCustodianActivityVisibleToPlayer(event.type, metadata, currentUserId);
  }

  if (isMatchParticipantNotification(event)) {
    return (
      Boolean(event.matchId && currentUserMatchIds.has(event.matchId)) ||
      participantIds.includes(currentUserId)
    );
  }

  if (event.type === "season_registration_payment_reminder") {
    return toStringArray(metadata.pendingPlayerIds).includes(currentUserId);
  }

  if (
    event.type === "court_booking_updated" ||
    event.type === "court_booking_payment_reminder"
  ) {
    return toTransfers(metadata.transfers).some(
      (transfer) =>
        transfer.fromPlayerId === currentUserId &&
        !transfer.isPaid &&
        transfer.amount > 0,
    );
  }

  if (event.type === "court_booking_payment_paid") {
    const paidTransfer = toRecord(metadata.paidTransfer);
    return String(paidTransfer.toPlayerId ?? "") === currentUserId;
  }

  return false;
}

function getPlayerName(
  playerId: string,
  players: { id: string; displayName: string }[],
) {
  return (
    players.find((player) => player.id === playerId)?.displayName ??
    "otro jugador"
  );
}

function getResultText(event: ActivityEvent) {
  const metadata = event.metadata;
  const pointsA = Number(metadata.pointsA);
  const pointsB = Number(metadata.pointsB);

  if (!Number.isFinite(pointsA) || !Number.isFinite(pointsB)) {
    return null;
  }

  const sets = Array.isArray(metadata.sets)
    ? metadata.sets
        .map((item) => {
          const set = toRecord(item);
          const a = Number(set.a);
          const b = Number(set.b);

          if (!Number.isFinite(a) || !Number.isFinite(b)) {
            return null;
          }

          return `${a}-${b}`;
        })
        .filter((item): item is string => Boolean(item))
    : [];
  const round = metadata.round;
  const roundText =
    typeof round === "number" || typeof round === "string"
      ? `Jornada ${round}`
      : null;
  const setText = sets.length > 0 ? ` · ${sets.join(", ")}` : "";

  return [roundText, `${pointsA}-${pointsB}${setText}`]
    .filter((item): item is string => Boolean(item))
    .join(": ");
}

function getNotificationTitle(event: ActivityEvent, currentUserId: string) {
  if (event.type === "match_ball_custodian_assigned") {
    return "Te encargas de las bolas"
  }

  if (event.type === "match_ball_custodian_reminder") {
    return "Recuerda llevar las bolas"
  }

  if (event.type === "season_finished") {
    return "TEMPORADA FINALIZADA";
  }

  if (event.type === "court_booking_updated") {
    return "Tienes pagos pendientes";
  }

  if (event.type === "court_booking_payment_reminder") {
    return "Recordatorio de pago";
  }

  if (event.type === "court_booking_payment_paid") {
    return "Pago de pista recibido";
  }

  if (event.type === "season_opening_announced") {
    return "¡Novedades!";
  }

  if (event.type === "season_registration_payment_reminder") {
    return "Recordatorio de inscripción";
  }

  if (event.type === "match_result_missing_reminder") {
    return "Falta el resultado";
  }

  if (event.type === "match_result_confirmation_reminder") {
    return "Confirma el resultado";
  }

  if (event.type === "match_result_disputed") {
    return "Resultado incorrecto";
  }

  if (event.type === "match_mvp_vote_reminder") {
    return "Falta tu voto MVP";
  }

  if (event.type === "match_mvp_awarded") {
    return toStringArray(event.metadata.playerIds).includes(currentUserId)
      ? "¡MVP del partido!"
      : "MVP del partido";
  }

  if (event.type === "round_mvp_awarded") {
    return toStringArray(event.metadata.playerIds).includes(currentUserId)
      ? "¡MVP de la jornada!"
      : "MVP de la jornada";
  }

  if (event.type === "match_chat_message") {
    const round = Number(event.metadata.round);
    if (toStringArray(event.metadata.mentionedPlayerIds).includes(currentUserId)) {
      const actor = event.actorDisplayName || event.actorEmail || "Un jugador";
      return Number.isFinite(round) && round > 0 ? `${actor} te ha mencionado · Jornada ${round}` : `${actor} te ha mencionado`;
    }
    return Number.isFinite(round) && round > 0 ? `Chat · Jornada ${round}` : "Nuevo mensaje en el chat";
  }

  if (event.type === "league_chat_message" && toStringArray(event.metadata.mentionedPlayerIds).includes(currentUserId)) {
    return `${event.actorDisplayName || event.actorEmail || "Un jugador"} te ha mencionado`;
  }

  if (event.type === "round_in_play") {
    return "Jornada en juego";
  }

  if (event.type === "round_pairings_revealed") {
    return "Nueva jornada desbloqueada";
  }

  if (
    event.type === "match_result_updated" &&
    event.metadata.resultLockOnly === true
  ) {
    return event.metadata.resultLocked === true
      ? "Resultado definitivo"
      : "Resultado desbloqueado";
  }

  return event.title || "Smash & Lob";
}

function getNotificationBody({
  event,
  currentUserId,
  players,
  locale,
}: {
  event: ActivityEvent;
  currentUserId: string;
  players: { id: string; displayName: string }[];
  locale: Locale;
}) {
  const metadata = event.metadata;

  if (
    event.type === "match_scheduled" ||
    event.type === "match_schedule_updated"
  ) {
    const round = metadata.round;
    const roundText =
      typeof round === "number" || typeof round === "string"
        ? `Jornada ${round}`
        : null;
    const dateText =
      typeof metadata.dateLabel === "string" && metadata.dateLabel.trim()
        ? metadata.dateLabel.trim()
        : typeof metadata.scheduledAt === "string"
          ? formatNotificationDate(metadata.scheduledAt, locale)
          : null;
    const locationText =
      getScheduleLocationDisplayText(metadata.locationText) ??
      getScheduleLocationDisplayText(metadata.location);

    return (
      [roundText, dateText, locationText]
        .filter((item): item is string => Boolean(item?.trim()))
        .join(" · ") ||
      "Consulta la fecha, hora y ubicación del partido."
    );
  }

  if (event.type === "match_chat_message") {
    const preview = String(metadata.messagePreview ?? "").trim();
    const actor = event.actorDisplayName || event.actorEmail || "Un jugador";
    const cleanPreview = preview.length > 120 ? `${preview.slice(0, 117)}...` : preview;
    return cleanPreview ? `${actor}: ${cleanPreview}` : `${actor} ha escrito en el chat del partido.`;
  }

  if (event.type === "match_coin_toss_open") return "¡Ya puedes sortear el saque de tu partido!";

  if (event.type === "match_upcoming_reminder") {
    const locationText =
      getScheduleLocationDisplayText(metadata.locationText) ??
      getScheduleLocationDisplayText(metadata.location);

    return locationText
      ? `Prepárate para tu partido en ${locationText}.`
      : "Prepárate para tu partido.";
  }

  if (
    event.type === "match_ball_custodian_assigned" ||
    event.type === "match_ball_custodian_reminder"
  ) {
    return event.description?.trim() || "Te corresponde llevar los botes de bolas a este partido.";
  }

  if (event.type === "season_created") {
    const playerCount = Number(metadata.playerCount);
    const totalRounds = Number(metadata.totalRounds);

    if (Number.isFinite(playerCount) && Number.isFinite(totalRounds)) {
      return `${playerCount} jugadores · ${totalRounds} jornadas.`;
    }
  }

  if (event.type === "season_finished") {
    const winnerPlayerIds = toStringArray(metadata.winnerPlayerIds);
    const winnerNames = toStringArray(metadata.winnerNames);
    const mvpPlayerIds = toStringArray(metadata.mvpPlayerIds);
    const mvpNames = toStringArray(metadata.mvpNames);
    const winnerText = winnerNames.join(" / ");
    const mvpText = mvpNames.join(" / ");
    const isWinner = winnerPlayerIds.includes(currentUserId);
    const isMvp = mvpPlayerIds.includes(currentUserId);

    if (isWinner && isMvp) {
      return "¡Enhorabuena! Has ganado la temporada y eres el MVP.";
    }

    if (isWinner) {
      return `¡Enhorabuena! Has ganado la temporada.${mvpText ? ` MVP: ${mvpText}.` : ""}`;
    }

    if (isMvp) {
      return `¡Enhorabuena! Eres el MVP de la temporada.${winnerText ? ` Ganador: ${winnerText}.` : ""}`;
    }

    if (winnerText && mvpText) {
      return `Ganador: ${winnerText}. MVP: ${mvpText}.`;
    }

    if (winnerText) {
      return `Ganador: ${winnerText}.`;
    }

    if (mvpText) {
      return `MVP: ${mvpText}.`;
    }

    return "La temporada ha finalizado.";
  }

  if (
    event.type === "court_booking_updated" ||
    event.type === "court_booking_payment_reminder"
  ) {
    const pendingText = toTransfers(metadata.transfers)
      .filter(
        (transfer) =>
          transfer.fromPlayerId === currentUserId &&
          !transfer.isPaid &&
          transfer.amount > 0,
      )
      .map(
        (transfer) =>
          `${formatMoney(transfer.amount)} a ${getPlayerName(transfer.toPlayerId, players)}`,
      )
      .join(" y ");

    if (pendingText) {
      return `Debes ${pendingText} por la reserva de pista.`;
    }
  }

  if (event.type === "court_booking_payment_paid") {
    const paidTransfer = toRecord(metadata.paidTransfer);
    const fromPlayerId = String(paidTransfer.fromPlayerId ?? "");
    const amount = Number(paidTransfer.amount);

    if (fromPlayerId && Number.isFinite(amount) && amount > 0) {
      return `${getPlayerName(fromPlayerId, players)} ha pagado ${formatMoney(amount)} de la reserva de pista.`;
    }
  }

  if (event.type === "season_registration_payment_reminder") {
    const amount = Number(metadata.amount);
    const organizerName =
      typeof metadata.organizerName === "string" &&
      metadata.organizerName.trim()
        ? metadata.organizerName.trim()
        : "el organizador";

    return Number.isFinite(amount) && amount > 0
      ? `Recuerda saldar tu inscripción de ${formatMoney(amount)} con ${organizerName}.`
      : `Recuerda saldar tu inscripción con ${organizerName}.`;
  }

  if (
    event.type === "match_result_saved" ||
    event.type === "match_result_updated"
  ) {
    if (
      event.type === "match_result_updated" &&
      metadata.resultLockOnly === true
    ) {
      return metadata.resultLocked === true
        ? "La administración ha fijado el resultado como definitivo."
        : "La administración ha desbloqueado el resultado para permitir correcciones.";
    }

    const resultText = getResultText(event);

    if (resultText) {
      const confirmationText =
        metadata.resultConfirmationMode === "none"
          ? ""
          : " Entra para confirmarlo.";

      return event.type === "match_result_updated"
        ? `Nuevo resultado: ${resultText}.${confirmationText}`
        : `Resultado: ${resultText}.${confirmationText}`;
    }
  }

  if (event.type === "match_result_missing_reminder") {
    const round = metadata.round;

    return typeof round === "number" || typeof round === "string"
      ? `No olvides registrar el resultado de tu partido de la Jornada ${round}.`
      : "No olvides registrar el resultado de tu partido.";
  }

  if (event.type === "match_result_confirmation_reminder") {
    const round = metadata.round;

    return typeof round === "number" || typeof round === "string"
      ? `Revisa y confirma el resultado de tu partido de la Jornada ${round}.`
      : "Revisa y confirma el resultado de tu último encuentro.";
  }

  if (event.type === "match_result_disputed") {
    return "Un jugador ha marcado el resultado como incorrecto. Entra para revisarlo o corregirlo.";
  }

  if (event.type === "match_mvp_vote_reminder") {
    const round = metadata.round;

    return typeof round === "number" || typeof round === "string"
      ? `Vota al MVP de tu partido de la Jornada ${round}.`
      : "Vota al MVP de tu último encuentro.";
  }

  if (event.type === "match_mvp_awarded") {
    const playerIds = toStringArray(metadata.playerIds);
    const playerNames = toStringArray(metadata.playerNames);
    const round = metadata.round;
    const winnerText = playerNames.join(" / ");
    const isWinner = playerIds.includes(currentUserId);

    if (isWinner) {
      return playerNames.length > 1
        ? `Enhorabuena, eres MVP compartido del partido de la Jornada ${round}.`
        : `Enhorabuena, eres el MVP del partido de la Jornada ${round}.`;
    }

    if (winnerText) {
      return `${winnerText} ${playerNames.length > 1 ? "son" : "es"} el MVP del partido de la Jornada ${round}.`;
    }

    return event.description || "Ya se ha decidido el MVP del partido.";
  }

  if (event.type === "round_mvp_awarded") {
    const playerIds = toStringArray(metadata.playerIds);
    const playerNames = toStringArray(metadata.playerNames);
    const round = metadata.round;
    const winnerText = playerNames.join(" / ");
    const isWinner = playerIds.includes(currentUserId);

    if (isWinner) {
      return playerNames.length > 1
        ? `Enhorabuena, eres MVP compartido de la Jornada ${round}.`
        : `Enhorabuena, eres el MVP de la Jornada ${round}.`;
    }

    if (
      winnerText &&
      (typeof round === "number" || typeof round === "string")
    ) {
      return `${winnerText} ${playerNames.length > 1 ? "son" : "es"} el MVP de la Jornada ${round}.`;
    }

    return event.description || "Ya se ha decidido el MVP de la jornada.";
  }

  if (event.type === "season_opening_announced") {
    return event.description || "Entra en Smash & Lob para descubrir la nueva información de la Jornada 1.";
  }

  if (event.type === "round_in_play") {
    const round = metadata.round;

    return typeof round === "number" || typeof round === "string"
      ? `La Jornada ${round} ya está en juego.`
      : "Hay una jornada en juego ahora mismo.";
  }

  if (event.type === "round_pairings_revealed") {
    const round = metadata.round;
    return typeof round === "number" || typeof round === "string"
      ? `Ya puedes consultar los emparejamientos de la Jornada ${round} y empezar a organizar el partido.`
      : "Ya puedes consultar los nuevos emparejamientos y empezar a organizar el partido.";
  }

  return event.description || "Nueva actividad en tu liga.";
}

function NotificationCard({
  event,
  currentUserId,
  players,
  isRead,
  onOpen,
}: {
  event: ActivityEvent;
  currentUserId: string;
  players: { id: string; displayName: string }[];
  isRead: boolean;
  onOpen: () => void;
}) {
  const { tx, locale } = useI18n();
  const { seasons } = useSeasonSettings();
  const seasonName = seasons.find(season => season.id === event.seasonId)?.name;
  const href = getNotificationUrl(event);

  return (
    <Link href={href} className="block" onClick={onOpen}>
      <AppCard className={`app-notification-card p-3 transition active:scale-[0.99] ${isRead ? "opacity-70" : "border-l-4 border-l-[var(--app-accent)] bg-white"}`}>
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 text-sm font-black text-neutral-950">
            {tx(getNotificationTitle(event, currentUserId))}
          </p>
          <p className="shrink-0 type-caption font-semibold text-neutral-400">
            {formatNotificationDate(event.createdAt, locale)}
          </p>
        </div>

        {seasonName ? <p className="mt-1 type-caption font-semibold text-neutral-500">{seasonName}</p> : null}
        <p className="mt-1 text-xs font-semibold leading-5 text-neutral-600">
          {tx(getNotificationBody({ event, currentUserId, players, locale }))}
        </p>
      </AppCard>
    </Link>
  );
}

export default function NotificationsPage() {
  const { tx, locale } = useI18n()
  const { t } = useI18n();
  const { data: session } = useSession();
  const { currentUserId } = useCurrentUser();
  const { isLeagueAdmin } = useLeagueAccess();
  const { activeLeague, matches, players } = useCurrentLeagueData();
  const isAdmin = isLeagueAdmin(activeLeague.id);
  const { leagueScreenData } = useAccountProfile();
  const activity = leagueScreenData.activity.get(JSON.stringify([currentUserId, isAdmin]), activeLeague.id, "notifications");
  const { notificationReads } = leagueScreenData;
  const feed = useSessionResource(activity);
  const reads = useSessionResource(notificationReads);
  const events = useMemo(() => feed.data ?? [], [feed.data]);
  const isLoading = (!feed.data && !feed.failed) || (!reads.data && !reads.failed);
  const error = feed.failed ? tx("No se han podido cargar las notificaciones.") : null;
  const [pendingReads, setPendingReads] = useState<Set<string>>(new Set());
  const readIds = new Set([...(reads.data ?? []), ...pendingReads]);
  const currentUserEmail = normalizeEmail(session?.user?.email);

  const currentUserMatchIds = useMemo(
    () =>
      new Set(
        matches
          .filter(
            (match) =>
              match.teamA.includes(currentUserId) ||
              match.teamB.includes(currentUserId),
          )
          .map((match) => match.id),
      ),
    [currentUserId, matches],
  );

  const notifications = useMemo(
    () =>
      events.filter((event) =>
        isNotificationForCurrentUser({
          event,
          currentUserId,
          currentUserMatchIds,
          currentUserEmail,
          isAdmin,
        }),
      ),
    [currentUserEmail, currentUserId, currentUserMatchIds, events, isAdmin],
  );
  const unreadNotifications = notifications.filter((event) => !readIds.has(event.id));
  async function markReadIds(ids: string[]) {
    if (!ids.length) return;
    setPendingReads(current => new Set([...current, ...ids]));
    try {
      const response = await fetch("/api/notifications/read-state", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ eventIds: ids }),
      });
      if (response.ok) {
        notificationReads.update(current => new Set([...(current ?? []), ...ids]));
        void notificationReads.invalidate();
      }
    } catch {
      // A failed write leaves the notifications unread.
    } finally {
      setPendingReads(current => new Set([...current].filter(id => !ids.includes(id))));
    }
  }
  const markRead = (eventId: string) => void markReadIds([eventId]);
  const markAllRead = () => void markReadIds(unreadNotifications.map(event => event.id));

  return (
    <div className="compact-page space-y-3">
      <header className="app-page-header">
        <BackButton fallbackHref="/" label={t.common.back} />

        <div className="mt-0.5 space-y-2">
          <h1 className="type-page-title text-xl font-black tracking-tight">{tx("Notificaciones")}</h1>
          <div className="flex items-center justify-end gap-2">
            {unreadNotifications.length > 0 ? <button type="button" onClick={markAllRead} className="inline-flex min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-[var(--app-accent)] px-3 py-1.5 text-center text-xs font-black text-white">{tx("Marcar todas como leídas")}</button> : null}
            <button
              type="button"
              onClick={() => { activity.invalidate(); notificationReads.invalidate(); }}
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-neutral-100 px-3 py-1.5 text-center text-xs font-black text-neutral-700"
            >
              {tx("Actualizar")}
            </button>
          </div>
        </div>

      </header>

      <Link href="/settings/notifications" className="block">
        <AppCard className="p-2.5 transition active:scale-[0.99]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-black text-neutral-950">
                {tx("Ajustes de notificaciones")}{" "}</p>
              <p className="mt-0.5 text-xs font-semibold text-neutral-500">
                {tx("Activa push y elige qué tipos de aviso quieres recibir.")}{" "}</p>
            </div>
            <ClickableChevron className="shrink-0" />
          </div>
        </AppCard>
      </Link>

      {isLoading ? (
        <AppCard>
          <p className="text-sm font-semibold text-neutral-500">
            {tx("Cargando notificaciones...")}{" "}</p>
        </AppCard>
      ) : null}

      {error ? (
        <AppCard>
          <p className="font-bold text-red-700">{tx("No se han podido cargar")}</p>
          <p className="mt-2 text-sm text-neutral-500">{tx(error)}</p>
        </AppCard>
      ) : null}

      {!isLoading && !error && notifications.length === 0 ? (
        <EmptyState
          title={tx("Estás al día")}
          description={tx("No tienes notificaciones pendientes de leer. Los próximos partidos, resultados, pagos y comunicados aparecerán aquí.")}
          action={{
            label: "Configurar avisos",
            href: "/settings/notifications",
          }}
        />
      ) : null}

      {notifications.length > 0 ? (
        <div className="space-y-2">
          {notifications.map((event, index) => (
            <div key={event.id} className="space-y-2">
            {index === 0 || new Date(event.createdAt).toDateString() !== new Date(notifications[index - 1].createdAt).toDateString() ? <h2 className="pt-2 text-sm font-semibold text-neutral-500">{new Date(event.createdAt).toLocaleDateString(getIntlLocale(locale), { day: "numeric", month: "long", year: "numeric" })}</h2> : null}
            <NotificationCard
              event={event}
              currentUserId={currentUserId}
              players={players}
              isRead={readIds.has(event.id)}
              onOpen={() => markRead(event.id)}
            /></div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
