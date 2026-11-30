// Release switch, open in every environment since v1.22.16. What each account sees of
// tournaments is decided by its permissions.
const TOURNAMENTS_ENABLED = true

export function areTournamentsEnabled() {
  return TOURNAMENTS_ENABLED
}
