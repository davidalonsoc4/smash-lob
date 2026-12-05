# Inventario de seguridad de API

Generado por `npm run api-security:check`. Cualquier ruta o método nuevo debe quedar inventariado como público o protegido por uno de los guardas compartidos.

| Ruta | Método | Exposición | Guarda detectada |
| --- | --- | --- | --- |
| `/api/access` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/access-intent` | GET | Público explícito | Allowlist revisada |
| `/api/access-intent` | DELETE | Público explícito | Allowlist revisada |
| `/api/account/availability` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/account/delete` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/account/export` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/account/handle` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/account/handle` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/account/privacy` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/account/privacy` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/account/profile` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/account/profile` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/account/profile` | PATCH | Protegido | requireAuthenticatedAppUser |
| `/api/app-user` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/application-admin/leagues/[leagueId]/transfer` | POST | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/locations` | GET | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/locations` | POST | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/locations` | PATCH | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/locations` | DELETE | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/players/[playerId]/avatar` | PATCH | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/suggestions` | GET | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/suggestions` | PATCH | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/tutorials` | GET | Protegido | requireTutorialAdmin (authenticated application superuser) |
| `/api/application-admin/tutorials` | POST | Protegido | requireTutorialAdmin (authenticated application superuser) |
| `/api/application-admin/tutorials` | PUT | Protegido | requireTutorialAdmin (authenticated application superuser) |
| `/api/application-admin/tutorials/[tutorialId]` | PATCH | Protegido | requireTutorialAdmin (authenticated application superuser) |
| `/api/application-admin/tutorials/[tutorialId]` | DELETE | Protegido | requireTutorialAdmin (authenticated application superuser) |
| `/api/application-admin/tutorials/upload` | POST | Protegido | requireTutorialAdmin (authenticated application superuser) |
| `/api/application-admin/users` | GET | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/users/[userId]` | PATCH | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/users/[userId]` | DELETE | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/application-admin/users/[userId]/actions` | POST | Protegido | requireAuthenticatedAppUser + isSuperuser |
| `/api/auth/[...nextauth]` | GET | Público explícito | Allowlist revisada |
| `/api/auth/[...nextauth]` | POST | Público explícito | Allowlist revisada |
| `/api/chats` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/console` | GET | Protegido | requireConsoleAdmin (allowlist of console administrator accounts) |
| `/api/console` | POST | Protegido | requireConsoleAdmin (allowlist of console administrator accounts) |
| `/api/experimental/avatar-lab/dicebear-big-smile` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/experimental/avatar-lab/notion-avatar` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/friends` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/friends` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/friends/[userId]` | PATCH | Protegido | requireAuthenticatedAppUser |
| `/api/friends/[userId]` | DELETE | Protegido | requireAuthenticatedAppUser |
| `/api/health` | GET | Público explícito | Allowlist revisada |
| `/api/invites/[code]` | GET | Público explícito | Allowlist revisada |
| `/api/invites/[code]/claim` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/league-season-chats/[seasonId]` | GET | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]` | POST | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]` | PATCH | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]/media` | POST | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]/poll` | POST | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]/reaction` | POST | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]/tutorial` | GET | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/league-season-chats/[seasonId]/tutorial` | POST | Protegido | getLeagueSeasonChatActor (authenticated season participant) |
| `/api/leagues` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/leagues/[id]` | PATCH | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]` | DELETE | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/activity` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/activity-settings` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/activity-settings` | PUT | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/announcements` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/announcements` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/announcements/[announcementId]` | DELETE | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/experience-mode` | PUT | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/invite` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/matches/[matchId]/availability` | GET | Protegido | getServerMatchActor |
| `/api/leagues/[id]/members/[playerId]` | PATCH | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/members/[playerId]` | DELETE | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/player-directory` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/players/[playerId]` | PATCH | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/players/[playerId]/rating` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]` | DELETE | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/duplicate` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/expenses` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/expenses` | DELETE | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/finish` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/mvp-selection` | PUT | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/pairs` | PATCH | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/registration` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/registration` | DELETE | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/registration-payment` | PUT | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/registration-reminder` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/repair-calendar` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/reveal-round` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/round-order` | PUT | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/rounds/[round]/matches` | DELETE | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/settings` | PUT | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/start` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/leagues/[id]/seasons/[seasonId]/waitlist` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/waitlist` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/waitlist` | PUT | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/waitlist` | DELETE | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/seasons/[seasonId]/waitlist/confirm` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/spectator-invite` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/spectator-self` | DELETE | Protegido | requireAuthenticatedAppUser |
| `/api/leagues/[id]/spectators` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/spectators` | DELETE | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/leagues/[id]/users` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/locations` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/locations` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/matches/[matchId]/chat` | GET | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/chat` | POST | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/chat` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/chat` | PATCH | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/coin-toss` | GET | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/coin-toss` | POST | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/coordination` | GET | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/court-booking` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/court-booking` | DELETE | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/court-booking/payment-reminder` | POST | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/court-booking/transfers/[transferId]` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/incident` | POST | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/incident` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/incident` | DELETE | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/mvp-vote` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/mvp-votes` | DELETE | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/postpone` | POST | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/reservation-confirmation` | POST | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/result` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/result` | DELETE | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/result-lock` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/schedule` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/schedule` | DELETE | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/substitution` | GET | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/substitution` | PUT | Protegido | getServerMatchActor |
| `/api/matches/[matchId]/substitution` | DELETE | Protegido | getServerMatchActor |
| `/api/mvp` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/notifications/dispatch` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/notifications/preferences` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/notifications/preferences` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/notifications/read-state` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/notifications/read-state` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/notifications/scheduled-check` | GET | Protegido | CRON_SECRET |
| `/api/notifications/subscribe` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/notifications/unsubscribe` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/observability/client-error` | POST | Público explícito | Allowlist revisada |
| `/api/onboarding/progress` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/onboarding/progress` | PATCH | Protegido | requireAuthenticatedAppUser |
| `/api/onboarding/progress` | DELETE | Protegido | requireAuthenticatedAppUser |
| `/api/payments/ledger` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/people/search` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-match-invites/[token]` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-match-invites/[token]/claim` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]` | PATCH | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]` | DELETE | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/chat` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/chat` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/chat` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/coin-toss` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/coin-toss` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/court-booking` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/court-booking` | DELETE | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/court-booking/transfers/[transferId]` | PUT | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/invites` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/pairing-stats` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/[id]/share-link` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/chats` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/personal-matches/people` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/players/[userId]/card` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/public-personal-match/[code]` | GET | Público explícito | Allowlist revisada |
| `/api/public-spectator/[code]` | GET | Público explícito | Allowlist revisada |
| `/api/qa` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/qa` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/rating/me` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/result-confirmations` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/result-confirmations/[matchId]` | PUT | Protegido | getServerMatchActor |
| `/api/result-confirmations/[matchId]` | DELETE | Protegido | getServerMatchActor |
| `/api/seasons/[seasonId]/replacements` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/seasons/[seasonId]/substitutes` | GET | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/seasons/[seasonId]/substitutes` | POST | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/seasons/[seasonId]/substitutes/[substituteId]` | DELETE | Protegido | getServerSeasonAdmin / requireSeasonAdmin |
| `/api/spectator-access` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/spectator-invites/[code]` | GET | Público explícito | Allowlist revisada |
| `/api/spectator-invites/[code]` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/suggestions` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/suggestions` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/tournament-invites/[code]` | GET | Público explícito | Allowlist revisada |
| `/api/tournament-invites/[code]/claim` | POST | Protegido | requireAuthenticatedAppUser |
| `/api/tournaments` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/tournaments` | POST | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/tournaments/[id]` | GET | Protegido | requireRapidTournamentCreator (authenticated creator) |
| `/api/tournaments/[id]` | DELETE | Protegido | requireRapidTournamentCreator (authenticated creator) |
| `/api/tournaments/[id]/draw` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/finish` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/finish-empty` | POST | Protegido | requireRapidTournamentCreator (authenticated creator) |
| `/api/tournaments/[id]/invite` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/invites/[playerId]` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/matches/[matchId]/result` | PUT | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/members` | GET | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/members/[playerId]` | PATCH | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/next-round` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/restart` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/start` | POST | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/traditional` | PATCH | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/[id]/visibility` | PATCH | Protegido | requireRapidTournamentManager (authenticated creator or tournament admin) |
| `/api/tournaments/people` | GET | Protegido | getServerLeagueActor / getServerLeagueViewer |
| `/api/tournaments/sources` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/tutorials` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/tutorials/[tutorialId]` | GET | Protegido | requireAuthenticatedAppUser |
| `/api/tutorials/[tutorialId]/view` | POST | Protegido | requireAuthenticatedAppUser |

## Reglas

- Solo las combinaciones ruta/método de la allowlist pueden ser públicas.
- Las demás deben utilizar autenticación, política de liga/partido/temporada, superusuario o secreto de cron.
- La validación es deliberadamente conservadora: además de esta comprobación estática, la matriz de autorización y las pruebas E2E validan comportamiento.

