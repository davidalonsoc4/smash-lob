-- Deleting a fixed-pairs league failed: the cascade clears season_players.replaces_player_id / replaced_by_player_id
-- (ON DELETE SET NULL) and guard_season_pair_number() took that update, on a row whose pair number is still empty,
-- for an invalid roster ('invalid_fixed_pairs'). An update that leaves the identity of the row untouched (same season,
-- same player, same pair number, same status) and only clears or changes those two links cannot break the rule, so it
-- passes. Creating rows and every other update keep the same checks as before.
CREATE OR REPLACE FUNCTION public.guard_season_pair_number() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE v_mode text; v_pending boolean;
BEGIN
  IF TG_OP='UPDATE'
    AND NEW.season_id IS NOT DISTINCT FROM OLD.season_id
    AND NEW.player_id IS NOT DISTINCT FROM OLD.player_id
    AND NEW.pair_number IS NOT DISTINCT FROM OLD.pair_number
    AND NEW.status IS NOT DISTINCT FROM OLD.status
    AND (NEW.replaces_player_id IS DISTINCT FROM OLD.replaces_player_id OR NEW.replaced_by_player_id IS DISTINCT FROM OLD.replaced_by_player_id)
  THEN
    RETURN NEW;
  END IF;
  SELECT l.modality, s.status = 'upcoming' AND EXISTS (
    SELECT 1 FROM public.season_settings ss WHERE ss.season_id=s.id AND ss.roster_mode='self_registration'
  ) AND NOT EXISTS (SELECT 1 FROM public.matches m WHERE m.season_id=s.id)
    INTO v_mode, v_pending FROM public.seasons s JOIN public.leagues l ON l.id=s.league_id WHERE s.id=NEW.season_id;
  IF v_mode <> 'fixed_pairs' THEN
    IF NEW.pair_number IS NOT NULL THEN RAISE EXCEPTION 'individual_league_has_no_fixed_pairs'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.pair_number IS NULL AND NEW.replaces_player_id IS NOT NULL AND NOT COALESCE(v_pending,false) THEN
    SELECT pair_number INTO NEW.pair_number FROM public.season_players WHERE season_id=NEW.season_id AND player_id=NEW.replaces_player_id;
  END IF;
  IF NEW.pair_number IS NULL AND NOT COALESCE(v_pending,false) THEN RAISE EXCEPTION 'invalid_fixed_pairs'; END IF;
  IF TG_OP='UPDATE' AND (NEW.season_id<>OLD.season_id OR NEW.player_id<>OLD.player_id OR
    (NEW.pair_number IS DISTINCT FROM OLD.pair_number AND NOT COALESCE(v_pending,false))) THEN
    RAISE EXCEPTION 'season_pair_identity_immutable';
  END IF;
  RETURN NEW;
END;
$$;
