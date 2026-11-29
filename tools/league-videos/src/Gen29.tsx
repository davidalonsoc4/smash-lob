// Tutorial genérico 29 · Novedad: tu Nivel (Elo). Réplicas de: Perfil global (pastilla de Elo), diálogo «Nivel» y «Gestionar jugadores»
// de un amistoso (parejas y Elo). Nombres, avatares y cifras ficticios.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Frame, TimedWord, pop, sfx, useTheme } from "./kit";
import { NATIVE_W } from "./appUi";
import { ease } from "./Presentacion2";
import { Ripple } from "./Presentacion3";
import { SyncWords } from "./SyncWords";
import { Av, ExampleLabel, PhoneWin, Tags, mkGen, mkTiming, slideIn, win } from "./GenKit";
import { BOUNDS_01 as BOUNDS, VOICE_01 as VOICE } from "./voice_gen29";

const tm = mkTiming(BOUNDS, VOICE);
const { at, B30 } = tm;
const W = NATIVE_W - 24;

const ELO = 1043;
const hueFor = (elo: number, mean: number) => 60 + 60 * Math.max(-1, Math.min(1, (elo - mean) / 150)); // rojo → ámbar → verde
const gapHue = (gap: number) => 120 * (1 - Math.min(1, gap / 250));
const winChance = (gap: number) => 1 / (1 + Math.pow(10, -gap / 400));

const Pill: React.FC<{ n: number; glow?: boolean; prov?: boolean; k?: number }> = ({ n, glow, prov, k = 1 }) => {
  const t = useTheme();
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, opacity: Math.min(1, k * 2), transform: `scale(${0.85 + 0.15 * k})` }}>
      <div style={{ background: t.mutedSurface, borderRadius: 18, padding: "5px 12px", fontSize: 16, fontWeight: 900, boxShadow: glow ? `0 0 0 2px ${t.accent}, 0 0 16px ${t.accent}aa` : "none" }}>{n}<span style={{ fontSize: 11.5, fontWeight: 700, color: t.textMuted, marginLeft: 4 }}>Elo</span></div>
      {prov && <div style={{ fontSize: 10.5, fontWeight: 800, color: "#d97706" }}>provisional</div>}
    </div>
  );
};

const ProfileHead: React.FC<{ n: number; pillK: number; glow?: boolean; prov?: boolean }> = ({ n, pillK, glow, prov }) => {
  const t = useTheme();
  return (
    <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderLeft: `5px solid ${t.accent}`, borderRadius: 18, padding: "10px 12px", display: "flex", alignItems: "center", gap: 11 }}>
      <Av i={0} size={50} ring={t.accent} />
      <div style={{ flex: 1 }}><div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: 2, color: t.textMuted }}>PERFIL GLOBAL</div><div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.1 }}>Ana</div><div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: 1, color: t.textMuted }}>REVÉS · DIESTRO</div></div>
      <Pill n={n} k={pillK} glow={glow} prov={prov} />
    </div>
  );
};

const StatCard: React.FC<{ l: string; v: string; s: string }> = ({ l, v, s }) => {
  const t = useTheme();
  return <div style={{ flex: 1, background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, padding: "8px 11px" }}><div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1.2, color: t.textMuted }}>{l}</div><div style={{ fontSize: 21, fontWeight: 900 }}>{v}</div><div style={{ fontSize: 11, color: t.textMuted }}>{s}</div></div>;
};

const Tabs: React.FC = () => {
  const t = useTheme();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 52, background: t.bg, borderTop: `1px solid ${t.border}`, display: "flex", alignItems: "center", justifyContent: "space-around", padding: "0 8px" }}>
      {["Competiciones", "Mis partidos", "Chats", "Mi perfil"].map((x, i) => <div key={x} style={{ fontSize: 10.5, fontWeight: 800, color: i === 3 ? t.accentContrast : t.textMuted, background: i === 3 ? t.accent : "transparent", borderRadius: 14, padding: "8px 11px" }}>{x}</div>)}
    </div>
  );
};

const ProfileBody: React.FC<{ n: number; pillK: number; glow?: boolean; prov?: boolean; stats?: boolean }> = ({ n, pillK, glow, prov, stats = true }) => {
  const t = useTheme();
  return (
    <>
      <ProfileHead n={n} pillK={pillK} glow={glow} prov={prov} />
      {stats && (
        <>
          <div style={{ display: "flex", gap: 6, background: t.surface, border: `1px solid ${t.border}`, borderRadius: 14, padding: 5 }}>
            {["Todos", "Ligas", "Amistosos"].map((x, i) => <div key={x} style={{ flex: 1, textAlign: "center", padding: "7px 0", borderRadius: 10, fontSize: 13, fontWeight: 700, background: i === 0 ? t.accent : t.mutedSurface, color: i === 0 ? t.accentContrast : t.text }}>{x}</div>)}
          </div>
          <div style={{ display: "flex", gap: 8 }}><StatCard l="PARTIDOS" v="12" s="9V · 3D" /><StatCard l="VICTORIAS" v="75%" s="porcentaje global" /></div>
          <div style={{ display: "flex", gap: 8 }}><StatCard l="DIF. JUEGOS" v="+25" s="96-71" /><StatCard l="RACHA ACTUAL" v="2V" s="resultado consecutivo" /></div>
        </>
      )}
    </>
  );
};

const Stage: React.FC<{ ws: TimedWord[] }> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const S = (i: number) => B30(i); const END = B30(8);
  const hookW = ["Novedad", "en", "Smash", "&", "Lob", "Ahora", "tienes", "tu", "propio", "Nivel"].map((w) => at(0, w));
  const hookO = 1 - ease((f - (S(1) - 16)) / 12);
  const eloF = at(1, "Elo");
  const ganarF = at(2, "ganar"), juegosF = at(2, "juegos"), rivalesF = at(2, "rivales"), subeF = at(2, "sube");
  const provF = at(3, "provisional");
  const amiF = at(4, "amistosos"), menosF = at(4, "menos");
  const pulsaF = at(5, "pulsa"), defineF = at(5, "define"), verasF = at(5, "verás");
  const equiF = at(6, "equilibrar"), parejasF = at(6, "parejas");
  const o = (a: number, b: number) => win(f, S(a) - 10, Math.min(S(b + 1) - 8, END - 12));
  const base = { position: "absolute" as const, left: 12, top: 12, width: W, display: "flex", flexDirection: "column" as const, gap: 8 };
  const pillK = (af: number) => pop(f, fps, af - 6, 12);

  // 1 · perfil con la pastilla
  const v1 = o(1, 1), v7 = o(7, 7);
  // 2 · un partido de ejemplo
  const v2 = o(2, 2);
  const sig = (lab: string, af: number, up?: boolean) => { const k = pop(f, fps, af - 6, 11); return (
    <div key={lab} style={{ opacity: Math.min(1, k * 2), transform: `translateX(${(1 - k) * 40}px)`, display: "flex", alignItems: "center", gap: 11, background: t.surface, border: `1px solid ${up ? t.accent : t.border}`, borderRadius: 14, padding: "11px 13px" }}>
      <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#34d39926", color: "#34d399", fontWeight: 900, fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>{up ? "↑" : "✓"}</div><div style={{ fontSize: 15, fontWeight: 800 }}>{lab}</div>
    </div>
  ); };
  const eloNow = Math.round(ELO - 14 + 14 * ease((f - (subeF - 6)) / 16));
  // 3 · provisional
  const v3 = o(3, 3);
  // 4 · amistosos
  const v4 = o(4, 4);
  const bar = (lab: string, w: number, af: number, col: string) => { const k = pop(f, fps, af - 6, 12); return (
    <div key={lab} style={{ opacity: Math.min(1, k * 2) }}><div style={{ fontSize: 13, fontWeight: 900, marginBottom: 5 }}>{lab}</div><div style={{ height: 22, borderRadius: 11, background: t.mutedSurface }}><div style={{ width: `${w * 100 * k}%`, height: "100%", borderRadius: 11, background: col }} /></div></div>
  ); };
  // 5 · diálogo Nivel
  const v5 = o(5, 5);
  const dlg = ease((f - (pulsaF + 14)) / 14);
  const rows: [string, string, string, number][] = [["Victorias", "9 de 12", "75 %", verasF], ["Juegos", "96-71", "+2,1 por partido", verasF + 8], ["Prob. de ganar esperada", "media de sus partidos", "61 %", verasF + 16], ["Amistosos", "5 de 12", "cuentan menos", defineF - 6]];
  // 6 · Gestionar jugadores
  const v6 = o(6, 6);
  const players = [{ n: "Ana", e: 1240, i: 0 }, { n: "Beto", e: 1190, i: 1 }, { n: "Carla", e: 1060, i: 2 }, { n: "Dani", e: 1010, i: 3 }];
  const slotsA = [{ x: 8, y: 6 }, { x: 236, y: 44 }, { x: 8, y: 128 }, { x: 236, y: 160 }];
  const swap = ease((f - (equiF + 4)) / 22);
  // al equilibrar: Beto (slot 1) y Dani (slot 3) intercambian sitio
  const slotOf = (idx: number) => (idx === 1 ? 1 + 2 * swap : idx === 3 ? 3 - 2 * swap : idx);
  const place = (idx: number) => { const s = slotOf(idx); const a = Math.floor(s), b2 = Math.min(3, a + 1), fr = s - a; return { x: slotsA[a].x + (slotsA[b2].x - slotsA[a].x) * fr, y: slotsA[a].y + (slotsA[b2].y - slotsA[a].y) * fr }; };
  const eA = (players[0].e + players[1].e * (1 - swap) + players[3].e * swap) / 2;
  const eB = (players[2].e + players[3].e * (1 - swap) + players[1].e * swap) / 2;
  const gap = Math.abs(eA - eB);
  const mean = players.reduce((a, p) => a + p.e, 0) / 4;
  const k6 = pop(f, fps, S(6) + 6, 12);

  return (
    <Frame timedWords={ws}>
      <div style={{ position: "absolute", top: 150, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: hookO }}>
        <div style={{ background: t.accent, color: t.accentContrast, fontWeight: 900, fontSize: 30, letterSpacing: 6, padding: "14px 38px", borderRadius: 999 }}>NUEVO</div>
      </div>
      <Tags endF={END} tags={[[S(1) + 4, "TU ELO"], [S(2) + 4, "CÓMO SE CALCULA"], [S(3) + 4, "PROVISIONAL"], [S(4) + 4, "AMISTOSOS"], [S(5) + 4, "QUÉ LO DEFINE"], [S(6) + 4, "EQUILIBRA LAS PAREJAS"], [S(7) + 4, "DESCUBRE HOY TU NIVEL"]]} />
      <ExampleLabel show={f >= S(1) && f < END - 12} />
      <div style={{ position: "absolute", top: 520, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: hookO }}><SyncWords text={"¡Novedad en\nSmash & Lob!\nAhora tienes\ntu propio *Nivel*"} frames={hookW} size={100} /></div>
      <PhoneWin inF={S(1) - 12} outF={END - 12}>
        {Math.max(v1, v3, v5, v7) > 0.01 && <div style={{ opacity: Math.max(v1, v3, v5, v7) }}><Tabs /></div>}
        {v1 > 0.01 && <div style={{ ...base, opacity: v1, transform: `translateX(${slideIn(f, S(1) - 10)}px)` }}><ProfileBody n={ELO} pillK={pillK(eloF)} glow={f > eloF && f < eloF + 40} /></div>}
        {v2 > 0.01 && (
          <div style={{ ...base, opacity: v2, transform: `translateX(${slideIn(f, S(2) - 10)}px)` }}>
            <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderLeft: `5px solid ${t.accent}`, borderRadius: 18, padding: "10px 13px", display: "flex", alignItems: "center" }}><div style={{ flex: 1 }}><div style={{ fontSize: 22, fontWeight: 900 }}>Partido</div><div style={{ fontSize: 12, color: t.textMuted }}>Ana · Beto  vs  Carla · Dani</div></div><div style={{ textAlign: "right" }}><div style={{ fontSize: 17, fontWeight: 900 }}>6-4 6-3</div><Pill n={eloNow} k={1} /></div></div>
            {sig("Ganaste el partido", ganarF)}{sig("Juegos que consigues", juegosF)}{sig("Rivales fuertes: sube más", rivalesF, true)}
          </div>
        )}
        {v3 > 0.01 && (
          <div style={{ ...base, opacity: v3, transform: `translateX(${slideIn(f, S(3) - 10)}px)` }}>
            <ProfileHead n={986} pillK={1} prov={f >= provF - 4} />
            <div style={{ background: t.surface, border: `1.5px solid #d9770666`, borderRadius: 14, padding: "12px 14px", opacity: pop(f, fps, provF, 12) }}><div style={{ fontSize: 14.5, fontWeight: 800 }}>Con pocos partidos, el nivel todavía se ajusta</div><div style={{ display: "flex", gap: 5, marginTop: 9 }}>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} style={{ flex: 1, height: 9, borderRadius: 5, background: i < 3 ? "#d97706" : t.mutedSurface }} />)}</div></div>
          </div>
        )}
        {v4 > 0.01 && (
          <div style={{ ...base, gap: 14, opacity: v4, transform: `translateX(${slideIn(f, S(4) - 10)}px)` }}>
            <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderLeft: `5px solid ${t.accent}`, borderRadius: 18, padding: "11px 14px", fontSize: 20, fontWeight: 900 }}>Cuánto cuenta cada partido</div>
            <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 16, padding: "16px 14px", display: "flex", flexDirection: "column", gap: 16 }}>
              {bar("Liga", 1, amiF - 14, t.accent)}{bar("Amistoso", 0.55, amiF + 4, t.accent + "99")}
              <div style={{ textAlign: "center", fontSize: 15, fontWeight: 900, color: t.accent, opacity: pop(f, fps, menosF - 4, 10) }}>los amistosos cuentan menos</div>
            </div>
          </div>
        )}
        {v5 > 0.01 && (
          <div style={{ opacity: v5, transform: `translateX(${slideIn(f, S(5) - 10)}px)` }}>
            <div style={base}><ProfileBody n={ELO} pillK={1} glow={f >= pulsaF - 6 && f < pulsaF + 14} /></div>
            <Ripple x={W - 30} y={60} at={pulsaF} size={44} />
            {dlg > 0.01 && (
              <div style={{ position: "absolute", left: 14, right: 14, top: 40, background: t.surface, border: `1px solid ${t.borderStrong}`, borderRadius: 22, padding: 14, opacity: dlg, transform: `translateY(${(1 - dlg) * 40}px)`, boxShadow: "0 18px 50px rgba(0,0,0,.6)" }}>
                <div style={{ display: "flex", alignItems: "center" }}><div style={{ flex: 1, fontSize: 12, fontWeight: 900, letterSpacing: 2.5, color: t.textMuted }}>NIVEL</div><div style={{ width: 30, height: 30, borderRadius: "50%", background: t.mutedSurface, textAlign: "center", lineHeight: "30px", fontWeight: 900 }}>✕</div></div>
                <div style={{ background: t.mutedSurface, borderRadius: 16, padding: "10px 0", textAlign: "center", margin: "9px 0" }}><div style={{ fontSize: 46, fontWeight: 900, lineHeight: 1 }}>{ELO}</div><div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 3, color: t.textMuted, marginTop: 3 }}>ELO</div></div>
                <div style={{ background: t.mutedSurface, borderRadius: 14, padding: "5px 12px" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: 1.5, color: t.textMuted, padding: "3px 0" }}>QUÉ LO DEFINE</div>
                  {rows.map(([a, b, c, af]) => { const k = pop(f, fps, af, 10); return <div key={a} style={{ opacity: Math.min(1, k * 2), display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, padding: "5px 0", borderTop: `1px solid ${t.border}` }}><div style={{ fontSize: 13, fontWeight: 900 }}>{a} <span style={{ fontSize: 10.5, fontWeight: 600, color: t.textMuted }}>{b}</span></div><div style={{ fontSize: 13, fontWeight: 900 }}>{c}</div></div>; })}
                </div>
              </div>
            )}
          </div>
        )}
        {v6 > 0.01 && (
          <div style={{ position: "absolute", inset: 0, opacity: v6, transform: `translateY(${(1 - ease((f - (S(6) - 10)) / 14)) * 50}px)`, background: t.bg, padding: "14px 12px" }}>
            <div style={{ fontSize: 20, fontWeight: 900 }}>Gestionar jugadores</div>
            <div style={{ position: "relative", marginTop: 8, height: 252, borderRadius: 18, background: "#2b78c8", overflow: "hidden", border: `5px solid #101a2a` }}>
              <div style={{ position: "absolute", left: 10, right: 10, top: 10, bottom: 10, border: "2px solid #fffd" }} />
              <div style={{ position: "absolute", left: 10, right: 10, top: 124, height: 4, background: "#fff" }} />
              <div style={{ position: "absolute", left: "50%", top: 38, bottom: 124, width: 2, background: "#fffd" }} />
              <div style={{ position: "absolute", left: "50%", top: 128, bottom: 38, width: 2, background: "#fffd" }} />
              {players.map((p) => {
                const pos = place(p.i); const slot = slotOf(p.i);
                const top = slot < 2 ? "#a855f7" : "#fb923c";
                return (
                  <div key={p.n} style={{ position: "absolute", left: pos.x, top: pos.y, width: 128, background: "#1c1d22", borderTop: `4px solid ${top}`, borderRadius: 12, padding: "6px 4px 7px", textAlign: "center", opacity: Math.min(1, k6 * 2) }}>
                    <div style={{ display: "flex", justifyContent: "center" }}><Av i={p.i} size={34} /></div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, marginTop: 2 }}>{p.n}</div>
                    <div style={{ fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: "50%", background: `hsl(${hueFor(p.e, mean)} 85% 48%)` }} />{p.e} Elo</div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 9 }}>
              <div style={{ fontSize: 12, fontWeight: 900 }}><span style={{ color: "#a855f7" }}>●</span> Pareja A <span style={{ fontWeight: 600, color: t.textMuted }}>{Math.round(eA)} Elo</span></div>
              <div style={{ background: `hsl(${gapHue(gap)} 70% 38%)`, color: "#fff", borderRadius: 14, padding: "3px 14px", textAlign: "center", lineHeight: 1.1 }}><div style={{ fontSize: 17, fontWeight: 900 }}>{Math.round(gap)}</div><div style={{ fontSize: 11, fontWeight: 800 }}>{Math.round(winChance(gap) * 100)} %</div></div>
              <div style={{ fontSize: 12, fontWeight: 900 }}><span style={{ color: "#fb923c" }}>●</span> Pareja B <span style={{ fontWeight: 600, color: t.textMuted }}>{Math.round(eB)} Elo</span></div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 9 }}>
              {["Mezclar", "Equilibrar"].map((x) => <div key={x} style={{ flex: 1, textAlign: "center", padding: "9px 0", borderRadius: 12, fontSize: 14, fontWeight: 800, border: `1.5px solid ${x === "Equilibrar" && f >= equiF - 6 && f < equiF + 30 ? t.accent : t.border}`, background: t.surface, boxShadow: x === "Equilibrar" && f >= equiF - 6 && f < equiF + 30 ? `0 0 14px ${t.accent}88` : "none" }}>{x}</div>)}
            </div>
          </div>
        )}
        {v7 > 0.01 && <div style={{ ...base, opacity: v7, transform: `translateX(${slideIn(f, S(7) - 10)}px)` }}><ProfileBody n={ELO} pillK={1} glow stats /></div>}
      </PhoneWin>
      {[eloF, ganarF, juegosF, rivalesF, provF, amiF, menosF, pulsaF, verasF, equiF, parejasF].map((m, i) => sfx("pop", Math.max(2, m - 3), 0.25 + (i % 4 === 0 ? 0.05 : 0)))}
    </Frame>
  );
};

const g = mkGen((ws) => <Stage ws={ws} />, null, BOUNDS, tm, 8, "voice-gen29-david.mp3");
export const GEN29_FRAMES = g.frames;
export const Gen29Nivel = g.Comp;
