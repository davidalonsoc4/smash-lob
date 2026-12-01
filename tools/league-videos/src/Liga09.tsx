// Vídeo 09 (v3, 2-dic: fase secretos ya activa) · Cuenta atrás y desbloqueo del 20-dic: Inicio con la tarjeta de la jornada de apertura ya fijada (día, hora, lugar, botón de calendario) → emparejamientos sorpresa
// → el 20-dic la liga se desbloquea y llega una notificación → Jornada 1 y las siguientes según se completen → candados en calendario y chats → notificaciones.
import React from "react";
import { Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Frame, TimedWord, pop, sfx, useTheme } from "./kit";
import { NATIVE_W, TAB_ITEMS, TabIcon } from "./appUi";
import { LeagueConfig, PRO_LEAGUE } from "./Bienvenida";
import { Icon } from "./Presentacion";
import { ease } from "./Presentacion2";
import { BAR_TOP, Card, HeaderCard, PairBox, Ripple, Vs, W } from "./Presentacion3";
import { OutroSync, SyncWords } from "./SyncWords";
import { ExampleLabel, PhoneWin, Switch, Tags, mkGen, mkTiming, slideIn, win } from "./GenKit";
import { BOUNDS_01 as BOUNDS, VOICE_01 as VOICE } from "./voice_liga09";

const tm = mkTiming(BOUNDS, VOICE);
const { at, B30 } = tm;
const league: LeagueConfig = PRO_LEAGUE;
const Q = league.exampleQuartet;

const BASE_SECS = 19 * 86400 + 1 * 3600 + 21 * 60 + 34; // como en la app: faltan 19 días y pico para el 20-dic a las 13:00

/** Barra inferior como la de la app con la liga aún bloqueada: Ranking, Calendario, Chats y Perfil con candado. */
const LockTabBar: React.FC<{ active: number; locked: number }> = ({ active, locked }) => {
  const t = useTheme();
  return (
    <div style={{ width: NATIVE_W, boxSizing: "border-box", background: t.bg, border: `1px solid ${t.border}`, borderRadius: 22, padding: 8, display: "flex", gap: 4 }}>
      {TAB_ITEMS.map(([icon, label], i) => {
        const on = i === active, lk = i > 0 && locked > 0.01;
        const col = on ? t.accentContrast : t.textMuted;
        return (
          <div key={label} style={{ flex: 1, position: "relative", borderRadius: 16, padding: "9px 0 8px", textAlign: "center", background: on ? t.accent : lk ? t.mutedSurface : "transparent", color: col, opacity: lk ? 0.75 + 0.25 * (1 - locked) : 1 }}>
            <div style={{ display: "flex", justifyContent: "center" }}><TabIcon name={icon} color={col} /></div>
            {lk && <div style={{ position: "absolute", top: 4, right: "18%", opacity: locked }}><Icon name="lock" color={t.textMuted} size={13} /></div>}
            <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>{label}</div>
          </div>
        );
      })}
    </div>
  );
};

/** Tarjeta dorada del Inicio de la liga con la jornada de apertura (como la app: fecha, hora y lugar, cuenta atrás y botón de calendario). */
const OpeningHome: React.FC<{ secs: number; unlockedP: number; dayHl: number; timeHl: number; placeHl: number; btnHl: number; tilesHl: number; fixedP: number; mode: "full" | "tiles" }> = ({ secs, unlockedP, dayHl, timeHl, placeHl, btnHl, tilesHl, fixedP, mode }) => {
  const t = useTheme();
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), sc = secs % 60;
  const pill = (k: number): React.CSSProperties => ({ background: `rgba(26,26,26,${0.14 * k})`, borderRadius: 8, padding: "1px 7px", boxShadow: k > 0.05 ? `0 0 0 1.5px rgba(26,26,26,${0.55 * k})` : "none" });
  const tile = (v: number, label: string) => (
    <div style={{ flex: 1, background: "rgba(255,255,255,.17)", borderRadius: 12, padding: "9px 0 7px", textAlign: "center", boxShadow: tilesHl > 0.05 ? `0 0 0 2px rgba(26,26,26,${0.55 * tilesHl})` : "none" }}>
      <div style={{ fontSize: 28, fontWeight: 900, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{String(v).padStart(2, "0")}</div>
      <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: 1.4, marginTop: 5 }}>{label}</div>
    </div>
  );
  return (
    <div style={{ width: W, boxSizing: "border-box", background: t.accent, color: t.accentContrast, borderRadius: 26, padding: mode === "full" ? "14px 14px 12px" : "16px 14px 14px", textAlign: "center" }}>
      {unlockedP > 0.5 ? (
        <div style={{ padding: mode === "full" ? "58px 0 62px" : "50px 0",}}>
          <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 4 }}>20 DE DICIEMBRE</div>
          <div style={{ fontSize: 40, fontWeight: 900, marginTop: 10 }}>Liga desbloqueada</div>
        </div>
      ) : (
        <>
          {mode === "full" && (
            <>
              <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 3.5 }}>JORNADA DE APERTURA</div>
              <div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.12, marginTop: 6 }}><span style={pill(dayHl)}>Domingo, 20 de diciembre de 2026</span></div>
              <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 6, opacity: Math.min(1, fixedP * 2) }}><span style={pill(timeHl)}>13:00 – 15:00</span> · <span style={pill(placeHl)}>Portugalete - Pando</span></div>
              <div style={{ height: 1, background: "rgba(26,26,26,.18)", margin: "9px 0 8px" }} />
            </>
          )}
          <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: 2 }}>LOS EMPAREJAMIENTOS SE DESVELAN EN</div>
          <div style={{ display: "flex", gap: 6, margin: "8px 0 8px" }}>{tile(d, "DÍAS")}{tile(h, "HORAS")}{tile(m, "MIN")}{tile(sc, "SEG")}</div>
          {mode === "full" && (
            <>
              <div style={{ fontSize: 12.5, fontWeight: 900, opacity: Math.min(1, fixedP * 2) }}>¡Ya puedes guardar la fecha!</div>
              <div style={{ margin: "7px 0 6px", background: "#1c1d22", color: "#fff", borderRadius: 12, padding: "9px 0", fontSize: 13, fontWeight: 800, opacity: Math.min(1, fixedP * 2), boxShadow: btnHl > 0.05 ? `0 0 0 2.5px rgba(255,255,255,${0.85 * btnHl}), 0 0 14px rgba(0,0,0,.5)` : "none" }}><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Icon name="cal" color="#fff" size={16} />Añadir Jornada 1 al calendario</span></div>
              <div style={{ fontSize: 10.5, fontWeight: 600, opacity: 0.85 }}>El resto de la liga se activa al comenzar.</div>
            </>
          )}
        </>
      )}
    </div>
  );
};

const Stage: React.FC<{ ws: TimedWord[] }> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const S1 = B30(1), S2 = B30(2), S3 = B30(3), S4 = B30(4), S5 = B30(5), S6 = B30(6), S7 = B30(7), END = B30(8);
  const hookW = ["Qué", "pasa", "hasta", "el", "20", "de", "diciembre"].map((w) => at(0, w));
  const cuentaF = at(1, "cuenta");
  const fijF = at(2, "fijado"), diaF = at(2, "día"), horaF = at(2, "hora"), lugarF = at(2, "lugar"), guardarF = at(2, "guardar"), calF = at(2, "calendario");
  const empF = at(3, "emparejamientos"), sorpF = at(3, "sorpresa"), desvF = at(3, "desvelarán");
  const desbF = at(4, "desbloquea"), notiF = at(4, "notificación");
  const entF = at(5, "Entonces"), sigF = at(5, "siguientes"), antF = at(5, "anteriores");
  const candF = at(6, "candado"), chatsF = at(6, "chats");
  const actF = at(7, "Activa"), partF = at(7, "partido");
  const hookO = 1 - ease((f - (S1 - 16)) / 12);
  const pulse = (a: number, len = 46) => Math.max(0, Math.min(ease((f - (a - 4)) / 8), 1 - ease((f - (a + len)) / 10)));
  const homeO = win(f, S1 - 10, S3 - 8), pairsO = win(f, S3 - 8, S4 - 8), unlO = win(f, S4 - 8, S5 - 8), jorO = win(f, S5 - 8, S6 - 8), lockO = win(f, S6 - 8, S7 - 8), setO = win(f, S7 - 8, END - 12);
  const base = { position: "absolute" as const, left: 12, top: 12, width: NATIVE_W - 24 };
  /* cuenta atrás: baja un segundo cada ~15 cuadros; al desbloquear va a cero */
  const toZero = Math.min(1, Math.max(0, (f - (desbF - 4)) / 36));
  const secs = Math.max(0, Math.round((BASE_SECS - Math.floor((f - S1) / 15)) * (1 - ease(toZero))));
  const unlocked = f >= desbF + 34;
  const fixedP = pop(f, fps, fijF - 4, 14);
  const lockedP = unlocked ? Math.max(0, 1 - (f - (desbF + 34)) / 10) : 1;
  const leagueHead = (
    <div style={{ width: W, boxSizing: "border-box", background: t.surface, border: `1px solid ${t.border}`, borderLeft: `5px solid ${t.accent}`, borderRadius: 16, padding: "7px 12px", display: "flex", alignItems: "center", gap: 10 }}>
      <Img src={staticFile(league.logo)} style={{ width: 38, height: 38, objectFit: "contain", flexShrink: 0 }} />
      <div style={{ minWidth: 0 }}><div style={{ fontSize: 17.5, fontWeight: 800, lineHeight: 1.1, letterSpacing: -0.2 }}>{league.name}</div><div style={{ fontSize: 12, color: t.textMuted, marginTop: 2 }}>{league.season} · Próxima</div></div>
    </div>
  );
  const home = (
    <div style={{ ...base, display: "flex", flexDirection: "column", gap: 7, opacity: homeO, transform: `translateX(${-(1 - homeO) * 20}px)` }}>
      {leagueHead}
      <OpeningHome mode="full" secs={secs} unlockedP={0} fixedP={fixedP} dayHl={pulse(diaF)} timeHl={pulse(horaF)} placeHl={pulse(lugarF)} btnHl={Math.max(pulse(guardarF, 70), 0)} tilesHl={Math.max(pulse(cuentaF, 60), 0)} />
    </div>
  );
  const sorK = pop(f, fps, sorpF - 6, 12);
  const pairs = (
    <div style={{ ...base, display: "flex", flexDirection: "column", gap: 7, opacity: pairsO, transform: `translateX(${slideIn(f, S3 - 8)}px)` }}>
      {leagueHead}
      <OpeningHome mode="tiles" secs={secs} unlockedP={0} fixedP={1} dayHl={0} timeHl={0} placeHl={0} btnHl={0} tilesHl={pulse(desvF, 60)} />
      <Card accent={false} pad="10px 12px">
        <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 1.5, color: t.textMuted, marginBottom: 7, opacity: Math.min(1, sorK * 2) }}>JORNADA 1 · EMPAREJAMIENTOS</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, opacity: Math.min(1, sorK * 2), transform: `scale(${0.94 + 0.06 * sorK})` }}><PairBox a="?" b="?" /><Vs /><PairBox a="?" b="?" /></div>
      </Card>
    </div>
  );
  const unl = (
    <div style={{ ...base, display: "flex", flexDirection: "column", gap: 7, opacity: unlO, transform: `translateX(${slideIn(f, S4 - 8)}px)` }}>
      {leagueHead}
      <OpeningHome mode="full" secs={secs} unlockedP={unlocked ? 1 : 0} fixedP={1} dayHl={0} timeHl={0} placeHl={0} btnHl={0} tilesHl={pulse(desbF - 6, 30)} />
    </div>
  );
  /* jornadas: la 1 se abre, las siguientes van apareciendo */
  const jor = (
    <div style={{ ...base, display: "flex", flexDirection: "column", gap: 8, opacity: jorO, transform: `translateX(${slideIn(f, S5 - 8)}px)` }}>
      <HeaderCard title="Calendario" sub={league.season} />
      {[1, 2, 3, 4].map((j) => {
        const openAt = j === 1 ? entF + 4 : j === 2 ? sigF + 4 : j === 3 ? antF - 8 : 9e9;
        const open = f >= openAt, k = pop(f, fps, S5 + j * 5, 11);
        return (
          <div key={j} style={{ opacity: Math.min(1, k * 2), display: "flex", alignItems: "center", gap: 10, background: t.surface, border: `1.5px solid ${open ? t.accent : t.border}`, borderRadius: 14, padding: "9px 12px" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: open ? t.text : t.textMuted }}>Jornada {j}</div>
              {open ? <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}><div style={{ flex: 1 }}><PairBox a={j === 1 ? Q[0] : "…"} b={j === 1 ? Q[1] : "…"} gold={j === 1} /></div><Vs /><div style={{ flex: 1 }}><PairBox a={j === 1 ? Q[2] : "…"} b={j === 1 ? Q[3] : "…"} gold={j === 1} /></div></div> : <div style={{ fontSize: 11.5, color: t.textSubtle, marginTop: 1 }}>Se desbloquea al completarse la anterior</div>}
            </div>
            {!open && <Icon name="lock" color={t.textMuted} size={22} />}
          </div>
        );
      })}
    </div>
  );
  /* candados en calendario y chats */
  const onChats = f >= chatsF - 6;
  const lockScr = (
    <div style={{ ...base, display: "flex", flexDirection: "column", gap: 8, opacity: lockO, transform: `translateX(${slideIn(f, S6 - 8)}px)` }}>
      <HeaderCard title={onChats ? "Chats" : "Calendario"} sub={onChats ? "Chats de jornada" : league.season} />
      {[1, 2, 3].map((j) => { const k = pop(f, fps, (onChats ? chatsF : candF) + j * 5, 11); const lk = j > 1; return (
        <div key={j + (onChats ? 10 : 0)} style={{ opacity: Math.min(1, k * 2), display: "flex", alignItems: "center", gap: 10, background: t.surface, border: `1.5px solid ${lk && f >= candF ? t.border : t.accent}`, borderRadius: 14, padding: "11px 12px" }}>
          <Icon name={onChats ? "chat" : "cal"} color={lk ? t.textMuted : t.accent} size={22} />
          <div style={{ flex: 1, fontSize: 15, fontWeight: 800, color: lk ? t.textMuted : t.text }}>{onChats ? `Chat · Jornada ${j}` : `Jornada ${j}`}</div>
          {lk && <Icon name="lock" color={t.textMuted} size={22} />}
        </div>
      ); })}
    </div>
  );
  const sw = f >= actF + 14;
  const settings = (
    <div style={{ ...base, display: "flex", flexDirection: "column", gap: 8, opacity: setO, transform: `translateX(${slideIn(f, S7 - 8)}px)` }}>
      <HeaderCard title="Notificaciones" sub="Ajustes" />
      <div style={{ display: "flex", alignItems: "center", gap: 10, background: t.surface, border: `1.5px solid ${sw ? t.accent : t.border}`, borderRadius: 14, padding: "10px 12px" }}>
        <div style={{ flex: 1 }}><div style={{ fontSize: 15, fontWeight: 800 }}>Actualizaciones de liga</div><div style={{ fontSize: 10.5, color: t.textMuted, marginTop: 1 }}>Jornadas, temporadas, altas y comunicados</div></div>
        <Switch on={sw} />
      </div>
    </div>
  );
  /* notificación de Android al desbloquear */
  const ntK = Math.min(ease((f - (notiF - 16)) / 12), 1 - ease((f - (notiF + 60)) / 10));
  const notif = ntK > 0.01 && (
    <div style={{ position: "absolute", left: 28, right: 28, top: 26, opacity: ntK, transform: `translateY(${(1 - ntK) * -170}px)`, zIndex: 30 }}>
      <div style={{ background: "#26272b", borderRadius: 40, padding: "26px 32px", boxShadow: "0 20px 60px rgba(0,0,0,.6)", border: "1px solid #3a3b40" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: "#b5b8bf" }}><Img src={staticFile("logo.png")} style={{ width: 42, height: 42, borderRadius: 12 }} /><span>Smash & Lob · ahora</span></div>
        <div style={{ fontSize: 40, fontWeight: 800, marginTop: 14 }}>Liga desbloqueada</div>
        <div style={{ fontSize: 33, color: "#d6d8dc", marginTop: 6, lineHeight: 1.3 }}>Ya puedes ver tus enfrentamientos de la Jornada 1.</div>
      </div>
    </div>
  );
  const active = f < S5 - 8 ? 0 : f < S6 - 8 ? 2 : f < chatsF - 6 ? 2 : f < S7 - 8 ? 3 : 4;
  return (
    <Frame timedWords={ws}>
      <Tags endF={END} tags={[[S1 + 4, "LA CUENTA ATRÁS"], [S2 + 4, "TODO FIJADO"], [S3 + 4, "SORPRESA"], [S4 + 4, "20 DE DICIEMBRE"], [S5 + 4, "JORNADA 1 Y SIGUIENTES"], [S6 + 4, "CANDADOS"], [S7 + 4, "AVISOS"]]} />
      <ExampleLabel show={f >= S5 - 8 && f < S7 - 8} />
      <div style={{ position: "absolute", top: 560, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: hookO }}><SyncWords text={"¿Qué pasa hasta\nel 20 de *diciembre*?"} frames={hookW} size={100} /></div>
      <PhoneWin inF={S1 - 12} outF={END - 14} overlay={notif}>
        {homeO > 0.01 && home}{pairsO > 0.01 && pairs}{unlO > 0.01 && unl}{jorO > 0.01 && jor}{lockO > 0.01 && lockScr}{setO > 0.01 && settings}
        <div style={{ position: "absolute", left: 0, top: BAR_TOP + 4 }}><LockTabBar active={active} locked={lockedP} /></div>
        <Ripple x={W / 2 + 12} y={246} at={calF + 4} size={44} />
      </PhoneWin>
      {[cuentaF, fijF, diaF, horaF, lugarF, guardarF, empF, sorpF, desbF, entF, sigF, candF, chatsF, actF, partF].map((m, i) => sfx("pop", Math.max(2, m - 3), 0.25 + (i % 4 === 0 ? 0.05 : 0)))}{sfx("ding", notiF - 8, 0.4)}
    </Frame>
  );
};

const g = mkGen((ws) => <Stage ws={ws} />, (ws) => <OutroSync league={league} ws={ws} />, BOUNDS, tm, 8, "voice-liga09-david.mp3");
export const LIGA09_FRAMES = g.frames;
export const Liga09Cuenta = g.Comp;
