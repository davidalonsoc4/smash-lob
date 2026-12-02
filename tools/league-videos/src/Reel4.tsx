// Reel 4 (genérico, presentación): «¿Conoces Smash & Lob?» → app para organizar tu liga con tu grupo → formato individual con parejas que rotan →
// clasificación personal → gana el que mejor juega con cualquiera → la app se encarga del resto → síguenos → eslogan.
// Avatares ficticios y réplicas simplificadas. Voz: David Martin · Eleven v3.
import React from "react";
import { Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Ball, Frame, SceneDef, TimedWord, VideoSeries, Words, pop, sfx, totalFrames, useTheme } from "./kit";
import { Av, Chip, NAMES, Outro } from "./Reel1";
import { BOUNDS_01 as BOUNDS, VOICE_01 as VOICE } from "./voiceApp4";

type P = { ws: TimedWord[] };
const norm = (w: string) => w.replace(/[,.:;!?¡¿«»]/g, "").toLowerCase();
const wordsBetween = (i0: number, i1: number): TimedWord[] =>
  VOICE.filter((x) => x.s >= BOUNDS[i0] - 0.05 && x.s < BOUNDS[i1]).map((x) => ({ w: x.w, f: Math.max(0, Math.round((x.s - BOUNDS[i0]) * 30)), e: Math.round((x.e - BOUNDS[i0]) * 30) }));
const sceneWords = (i: number): TimedWord[] => wordsBetween(i, i + 1);
const wf = (ws: TimedWord[], text: string, nth = 0) => { const m = ws.filter((x) => norm(x.w) === norm(text)); return (m[nth] ?? m[0] ?? { f: 0 }).f; };
const ICE = "#53B4D1";
const easeO = (q: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, q)), 3);

/* 1 · Gancho */
const Hook: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const p = pop(f, fps, 2, 10);
  return (
    <Frame timedWords={ws}>
      <Img src={staticFile("logo.png")} style={{ width: 300, height: 300, borderRadius: 68, objectFit: "contain", transform: `scale(${p})`, filter: `drop-shadow(0 0 50px ${t.accent}88)` }} />
      <div style={{ height: 50 }} />
      <Words text={"¿Conoces\nSmash *&* Lob?"} size={112} stagger={3} />
      {sfx("ding", 4, 0.4)}
    </Frame>
  );
};

/* 2 · Tu grupo: ocho avatares que compiten entre sí */
const Group: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const ligaF = wf(ws, "liga"), amigosF = wf(ws, "amigos"), grupoF = wf(ws, "grupo"), compF = wf(ws, "competir");
  const ring = pop(f, fps, compF, 10);
  return (
    <Frame timedWords={ws}>
      <div style={{ opacity: pop(f, fps, ligaF - 6, 10), marginBottom: 40 }}><Chip gold size={46}>TU PROPIA LIGA</Chip></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 200px)", gap: "34px 22px", justifyContent: "center" }}>
        {NAMES.map((n, i) => {
          const k = pop(f, fps, Math.max(2, amigosF - 10 + i * 5), 10);
          return (
            <div key={n} style={{ textAlign: "center", opacity: Math.min(1, k * 2), transform: `scale(${0.6 + 0.4 * k})` }}>
              <Av i={i} size={170} ring={ring > 0.3 ? (i % 2 ? ICE : t.accent) : undefined} />
              <div style={{ fontSize: 34, fontWeight: 800, color: t.textMuted, marginTop: 8 }}>{n}</div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, marginTop: 44 }}>
        <div style={{ opacity: pop(f, fps, grupoF - 4, 10) }}><Chip size={40}>TU GRUPO DE SIEMPRE</Chip></div>
        <div style={{ opacity: ring }}><Chip gold size={40}>COMPETÍS ENTRE VOSOTROS</Chip></div>
      </div>
      {[ligaF, amigosF, grupoF, compF].map((m) => sfx("pop", Math.max(1, m - 4), 0.3))}
    </Frame>
  );
};

/* 3 · Formato individual: cada jornada cambian las parejas */
const Pairs: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const inF = wf(ws, "individual"), cadaF = wf(ws, "cada"), cambF = wf(ws, "cambian"), parF = wf(ws, "parejas");
  const CX = 450, CY = 520;
  // J1: Ana+Beto vs Carla+Dani; J2: Ana+Carla vs Beto+Dani; J3: Ana+Dani vs Beto+Carla (Ana abajo-izquierda, su pareja abajo-derecha)
  const ROUNDS: [number, number, number][] = [[1, 2, 3], [2, 1, 3], [3, 1, 2]]; // [pareja de Ana, rival1, rival2]
  const SLOT: [number, number][] = [[-165, 215], [165, 215], [-165, -215], [165, -215]];
  const round = f >= parF - 2 ? 2 : f >= cambF - 2 ? 1 : 0;
  const at2 = round === 2 ? parF - 2 : round === 1 ? cambF - 2 : 0;
  const q = easeO((f - at2) / 20);
  const posOf = (p: number, r: number): [number, number] => { const [pa, a, b] = ROUNDS[r]; const slot = p === 0 ? 0 : p === pa ? 1 : p === a ? 2 : 3; void b; return SLOT[slot]; };
  const prev = Math.max(0, round - 1);
  return (
    <Frame timedWords={ws}>
      <div style={{ display: "flex", gap: 22, marginBottom: 30, alignItems: "center" }}>
        <div style={{ opacity: pop(f, fps, inF - 4, 10) }}><Chip gold size={44}>FORMATO INDIVIDUAL</Chip></div>
        {["J1", "J2", "J3"].map((j, k) => <div key={j} style={{ opacity: pop(f, fps, cadaF + k * 6, 8) * (k <= round ? 1 : 0.35), transform: `scale(${k === round ? 1.15 : 1})` }}><Chip gold={k === round} size={38}>{j}</Chip></div>)}
      </div>
      <div style={{ position: "relative", width: 900, height: 1000 }}>
        <svg width={900} height={1000} style={{ position: "absolute", inset: 0 }}>
          <rect x={CX - 300} y={CY - 400} width={600} height={800} rx={36} fill="#0f1319" stroke={t.borderStrong} strokeWidth={5} />
          <line x1={CX - 300} x2={CX + 300} y1={CY} y2={CY} stroke={t.accent} strokeWidth={6} strokeDasharray="14 12" opacity={0.9} />
          <line x1={CX} x2={CX} y1={CY - 230} y2={CY + 230} stroke={t.border} strokeWidth={3} />
        </svg>
        {[0, 1, 2, 3].map((p) => {
          const a = posOf(p, prev), b = posOf(p, round);
          const x = a[0] + (b[0] - a[0]) * (round === 0 ? 1 : q), y = a[1] + (b[1] - a[1]) * (round === 0 ? 1 : q);
          const [pa] = ROUNDS[round];
          const mine = p === 0 || p === pa;
          const k = pop(f, fps, 4 + p * 3, 10);
          return (
            <div key={p} style={{ position: "absolute", left: CX + x - 75, top: CY + y - 75, width: 150, opacity: Math.min(1, k * 2), transform: `scale(${0.6 + 0.4 * k})` }}>
              <Av i={p} size={150} ring={mine ? t.accent : ICE} />
              <div style={{ textAlign: "center", marginTop: 8, fontSize: 28, fontWeight: 900, letterSpacing: 2, color: mine ? t.accent : ICE }}>{p === 0 ? "TÚ" : mine ? "PAREJA" : "RIVAL"}</div>
            </div>
          );
        })}
      </div>
      {[inF, cambF, parF].map((m) => sfx("whoosh", Math.max(1, m - 2), 0.2))}
    </Frame>
  );
};

/* 4 · Con todos y contra todos; cada set suma a tu clasificación personal */
const Ranking: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const todosF = wf(ws, "todos"), contraF = wf(ws, "contra"), setF = wf(ws, "set"), sumaF = wf(ws, "suma"), clasF = wf(ws, "clasificación");
  const base = [14, 15, 13, 10, 8, 6]; // [Tú, Beto, Carla, Dani, Eli, Fer]
  const bump = f >= sumaF ? 1 : 0;
  const pts = base.map((v, i) => v + (i === 0 ? bump * 2 : 0)); // «Tú» gana dos sets y pasa al primer puesto
  const rows = pts.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const RH = 150;
  const slide = easeO((f - sumaF) / 20);
  const posOf = (i: number) => { const before = i; const after = rows.findIndex((r) => r.i === i); return before + (after - before) * slide; };
  return (
    <Frame timedWords={ws}>
      <div style={{ display: "flex", gap: 22, marginBottom: 26 }}>
        <div style={{ opacity: pop(f, fps, todosF - 4, 10) }}><Chip gold size={40}>CON TODOS</Chip></div>
        <div style={{ opacity: pop(f, fps, contraF - 4, 10) }}><div style={{ border: `3px solid ${ICE}`, color: ICE, borderRadius: 999, padding: "14px 36px", fontSize: 40, fontWeight: 900, letterSpacing: 4, background: "#141518", whiteSpace: "nowrap" }}>CONTRA TODOS</div></div>
      </div>
      <div style={{ position: "relative", width: 900, height: RH * 6 + 20, background: t.surface, border: `2px solid ${t.border}`, borderRadius: 36, opacity: pop(f, fps, setF - 12, 12) }}>
        <div style={{ position: "absolute", left: 30, top: 8, fontSize: 24, fontWeight: 900, letterSpacing: 3, color: t.textMuted }}>CLASIFICACIÓN PERSONAL</div>
        {NAMES.slice(0, 6).map((n, i) => {
          const y = 40 + posOf(i) * (RH - 12);
          const me = i === 0;
          return (
            <div key={n} style={{ position: "absolute", left: 24, right: 24, top: y, height: RH - 22, display: "flex", alignItems: "center", gap: 20, background: me && f >= setF ? `${t.accent}22` : "transparent", border: me && f >= setF ? `2px solid ${t.accent}` : "2px solid transparent", borderRadius: 24, padding: "0 18px" }}>
              <div style={{ width: 48, fontSize: 44, fontWeight: 900, color: t.textMuted }}>{rows.findIndex((r) => r.i === i) + 1}</div>
              <Av i={i} size={100} />
              <div style={{ flex: 1, fontSize: 44, fontWeight: 800 }}>{me ? "Tú" : n}</div>
              <div style={{ fontSize: 56, fontWeight: 900, color: me ? t.accent : t.text, fontVariantNumeric: "tabular-nums" }}>{pts[i]}</div>
              {me && f >= setF && <div style={{ fontSize: 40, fontWeight: 900, color: "#34d399", opacity: Math.min(1, pop(f, fps, setF, 8) * 2), transform: `translateY(${-pop(f, fps, setF, 8) * 6}px)` }}>+2 sets</div>}
            </div>
          );
        })}
      </div>
      {[todosF, contraF, setF, sumaF, clasF].map((m) => sfx("pop", Math.max(1, m - 4), 0.3))}{sfx("ding", sumaF + 2, 0.4)}
    </Frame>
  );
};

/* 5 · Nadie depende de nadie; gana el que mejor juega con cualquiera */
const Winner: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const nadieF = wf(ws, "nadie"), ganaF = wf(ws, "gana"), cualF = wf(ws, "cualquiera");
  const tr = pop(f, fps, ganaF, 9);
  const cyc = [1, 2, 3, 4];
  const cur = cyc[Math.floor(Math.max(0, f - (cualF - 14)) / 9) % 4];
  return (
    <Frame timedWords={ws}>
      <div style={{ opacity: pop(f, fps, nadieF - 6, 10), marginBottom: 50 }}><Chip size={46}>NADIE DEPENDE DE NADIE</Chip></div>
      <div style={{ position: "relative" }}>
        <Av i={0} size={420} ring={t.accent} />
        <div style={{ position: "absolute", right: -70, top: -70, fontSize: 200, transform: `scale(${tr}) rotate(${(1 - tr) * 30}deg)`, opacity: tr }}>🏆</div>
      </div>
      <div style={{ marginTop: 40, opacity: pop(f, fps, ganaF - 4, 10) }}><Chip gold size={50}>GANA EL QUE MEJOR JUEGA</Chip></div>
      <div style={{ display: "flex", alignItems: "center", gap: 26, marginTop: 44, opacity: pop(f, fps, cualF - 16, 10) }}>
        <div style={{ fontSize: 46, fontWeight: 800, color: t.textMuted }}>con cualquiera</div>
        <Av i={cur} size={130} ring={ICE} />
      </div>
      {[nadieF, ganaF].map((m) => sfx("pop", Math.max(1, m - 4), 0.35))}{sfx("ding", ganaF, 0.45)}
    </Frame>
  );
};

/* 6 · La aplicación se encarga del resto */
const Auto: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const calF = wf(ws, "calendario"), eqF = wf(ws, "equilibradas"), resF = wf(ws, "resultados"), claF = wf(ws, "clasificación"), jugF = wf(ws, "jugar");
  const MiniCard: React.FC<{ at: number; title: string; children: React.ReactNode }> = ({ at, title, children }) => {
    const k = pop(f, fps, at - 8, 12);
    return (
      <div style={{ width: 900, boxSizing: "border-box", opacity: Math.min(1, k * 2), transform: `translateY(${(1 - k) * -90}px) scale(${0.94 + 0.06 * k})`, background: t.surface, border: `2px solid ${t.borderStrong}`, borderRadius: 36, padding: "20px 34px 24px" }}>
        <div style={{ fontSize: 26, fontWeight: 900, letterSpacing: 3, color: t.textMuted, marginBottom: 10 }}>{title}</div>
        {children}
      </div>
    );
  };
  const rowStyle: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 38, fontWeight: 800 };
  return (
    <Frame timedWords={ws}>
      <div style={{ display: "flex", alignItems: "center", gap: 24, marginBottom: 26, opacity: pop(f, fps, 2, 10) }}>
        <Img src={staticFile("logo.png")} style={{ width: 120, height: 120, borderRadius: 28, objectFit: "contain" }} />
        <div style={{ fontSize: 60, fontWeight: 900, lineHeight: 1.1 }}>La app se encarga<br />del <span style={{ color: t.accent }}>resto</span></div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <MiniCard at={calF} title="CALENDARIO">
          <div style={rowStyle}><span>Jornada 1</span><span style={{ color: t.textMuted }}>Jugada</span></div>
          <div style={{ ...rowStyle, marginTop: 6 }}><span>Jornada 2</span><span style={{ color: t.accent }}>En juego</span></div>
        </MiniCard>
        <MiniCard at={eqF} title="PAREJAS EQUILIBRADAS">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-around" }}>
            <span style={{ display: "flex", gap: 10 }}><Av i={0} size={80} /><Av i={3} size={80} /></span><span style={{ fontSize: 44, fontWeight: 900, color: t.textMuted }}>vs</span><span style={{ display: "flex", gap: 10 }}><Av i={1} size={80} /><Av i={2} size={80} /></span>
          </div>
        </MiniCard>
        <MiniCard at={resF} title="RESULTADOS">
          <div style={rowStyle}><span>Ana · Dani</span><span style={{ color: t.accent }}>6-4 · 6-3 ✓</span></div>
        </MiniCard>
        <MiniCard at={claF} title="CLASIFICACIÓN">
          {[[2, 17], [6, 15], [0, 14]].map(([a, p], r) => <div key={a} style={{ ...rowStyle, padding: "3px 0" }}><span><span style={{ color: t.textMuted, marginRight: 16 }}>{r + 1}</span>{NAMES[a]}</span><span>{p}</span></div>)}
        </MiniCard>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 20, marginTop: 24, opacity: pop(f, fps, jugF, 9) }}><Chip gold size={44}>✓ TÚ SOLO JUEGAS</Chip><Ball size={74} /></div>
      {[calF, eqF, resF, claF].map((m) => sfx("pop", Math.max(1, m - 8), 0.35))}{sfx("ding", jugF, 0.45)}
    </Frame>
  );
};

/* 7 · Síguenos */
const Follow: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const sgF = wf(ws, "síguenos");
  const ig = pop(f, fps, sgF, 10);
  return (
    <Frame timedWords={ws}>
      <div style={{ opacity: pop(f, fps, 0, 8), transform: `scale(${1 + 0.02 * Math.sin(f / 6)})` }}><Chip gold size={78}>SÍGUENOS</Chip></div>
      <div style={{ height: 80 }} />
      <div style={{ display: "flex", alignItems: "center", gap: 28, opacity: Math.min(1, ig * 2), transform: `translateY(${(1 - ig) * 60}px)` }}>
        <div style={{ width: 110, height: 110, borderRadius: 30, border: `8px solid ${t.accent}`, position: "relative" }}>
          <div style={{ position: "absolute", inset: 22, borderRadius: "50%", border: `8px solid ${t.accent}` }} />
          <div style={{ position: "absolute", right: 14, top: 14, width: 12, height: 12, borderRadius: "50%", background: t.accent }} />
        </div>
        <div style={{ fontSize: 76, fontWeight: 900 }}>@smashandlob</div>
      </div>
      {sfx("ding", sgF, 0.45)}{sfx("pop", sgF + 10, 0.3)}
    </Frame>
  );
};

const COMPS: React.FC<P>[] = [Hook, Group, Pairs, Ranking, Winner, Auto, Follow, Outro];
const KEYS = ["hook", "group", "pairs", "ranking", "winner", "auto", "follow", "outro"];
const makeScenes = (): SceneDef[] => COMPS.map((C, i) => ({ key: KEYS[i], dur: Math.round((BOUNDS[i + 1] - BOUNDS[i]) * 30), C: () => <C ws={sceneWords(i)} /> }));
export const REEL4_FRAMES = totalFrames(makeScenes());
export const Reel4: React.FC = () => <VideoSeries scenes={makeScenes()} accent="#d7a544" voice="voice-app4-david.mp3" />;
