// Reel 4 (genérico, presentación): «¿Conoces Smash & Lob?» → app para organizar tu liga con tu grupo → formato individual con parejas que rotan →
// clasificación personal → gana el que mejor juega con cualquiera → la app se encarga del resto → síguenos → eslogan.
// Avatares ficticios y réplicas simplificadas. Voz: David Martin · Eleven v3.
import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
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
const HANDLE = "@smashandlob"; // usuario de Instagram (confirmar con la captura del perfil)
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

/* 2-5 · BLOQUE CENTRAL con elementos compartidos: los mismos 8 avatares viajan de la cuadrícula a la pista (parejas que rotan), al círculo
   (con todos y contra todos), a la clasificación y por último a «gana el mejor». */
type St = { x: number; y: number; s: number; o: number };
const lerpSt = (a: St, b: St, q: number): St => ({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, s: a.s + (b.s - a.s) * q, o: a.o + (b.o - a.o) * q });
const BASE_PTS = [14, 15, 13, 10, 8, 6, 5, 3]; // [Tú, Beto, Carla, Dani, Eli, Fer, Gus, Hugo]
const Stage: React.FC<P> = ({ ws }) => {
  const t = useTheme(); const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const CX = 450, CY = 560;
  const ligaF = wf(ws, "liga"), amigosF = wf(ws, "amigos"), grupoF = wf(ws, "grupo"), compF = wf(ws, "competir");
  const inF = wf(ws, "individual"), cambF = wf(ws, "cambian"), parF = wf(ws, "parejas");
  const todosF = wf(ws, "todos"), contraF = wf(ws, "contra"), setF = wf(ws, "set"), sumaF = wf(ws, "suma"), clasF = wf(ws, "clasificación");
  const nadieF = wf(ws, "nadie"), ganaF = wf(ws, "gana"), cualF = wf(ws, "cualquiera");
  const ROUNDS: [number, number, number][] = [[1, 2, 3], [2, 1, 3], [3, 1, 2]]; // [pareja de Tú, rival, rival]
  const SLOT: [number, number][] = [[-165, 235], [165, 235], [-165, -235], [165, -235]];
  const grid = (p: number): St => ({ x: ((p % 4) - 1.5) * 215, y: (Math.floor(p / 4) - 0.5) * 290 - 30, s: 170, o: 1 });
  const court = (p: number, r: number): St => {
    if (p < 4) { const pa = ROUNDS[r][0]; const slot = p === 0 ? 0 : p === pa ? 1 : p === ROUNDS[r][1] ? 2 : 3; return { x: SLOT[slot][0], y: SLOT[slot][1], s: 150, o: 1 }; }
    const bi = p - 4; return { x: bi < 2 ? -392 : 392, y: (bi % 2 ? 1 : -1) * 190 - 40 + (bi < 2 ? 0 : 0), s: 70, o: 0.55 };
  };
  const oct = (p: number): St => ({ x: 330 * Math.cos((p / 8) * Math.PI * 2 - Math.PI / 2), y: -20 + 330 * Math.sin((p / 8) * Math.PI * 2 - Math.PI / 2), s: 118, o: 1 });
  const ptsAfter = BASE_PTS.map((v, i) => v + (i === 0 ? 2 : 0));
  const rankOf = (pts: number[], p: number) => pts.filter((v, i) => v > pts[p] || (v === pts[p] && i < p)).length;
  const rank = (p: number, pts: number[]): St => ({ x: -330, y: (rankOf(pts, p) - 3.5) * 118 - 20, s: 92, o: 1 });
  const win = (p: number): St => (p === 0 ? { x: 0, y: -170, s: 400, o: 1 } : { x: (p - 4) * 112, y: 410, s: 86, o: 0.95 });
  const T = { court: inF + 10, j2: cambF - 2, j3: parF - 2, oct: todosF - 10, rank: setF - 22, bump: sumaF + 2, win: nadieF - 6 };
  const D = 26;
  const segs: { at: number; to: (p: number) => St; arc: number; dur: number }[] = [
    { at: T.court, to: (p) => court(p, 0), arc: 40, dur: D },
    { at: T.j2, to: (p) => court(p, 1), arc: 90, dur: D },
    { at: T.j3, to: (p) => court(p, 2), arc: 90, dur: D },
    { at: T.oct, to: oct, arc: 30, dur: D + 4 },
    { at: T.rank, to: (p) => rank(p, BASE_PTS), arc: 20, dur: D + 6 },
    { at: T.bump, to: (p) => rank(p, ptsAfter), arc: 0, dur: 22 },
    { at: T.win, to: win, arc: 30, dur: D + 8 },
  ];
  const stateOf = (p: number): St => {
    let cur: St = grid(p);
    for (const sg of segs) {
      if (f < sg.at) break;
      const q = (f - sg.at - p * 1.4) / sg.dur;
      const target = sg.to(p);
      if (q >= 1) { cur = target; continue; }
      const st = lerpSt(cur, target, easeO(q));
      st.y -= Math.sin(Math.PI * Math.max(0, Math.min(1, q))) * sg.arc * (p % 2 ? 1 : -0.6);
      return st;
    }
    return cur;
  };
  const states = [0, 1, 2, 3, 4, 5, 6, 7].map(stateOf);
  const ph = (a: number, b: number) => Math.min(easeO((f - a) / 10), 1 - easeO((f - b) / 8)); // ventana de rótulos
  const gridV = ph(ligaF - 8, T.court + 4);
  const courtV = ph(T.court, T.oct + 6);
  const octV = ph(T.oct + 6, T.rank + 4);
  const rankV = ph(T.rank + 16, T.win + 6);
  const winV = ph(T.win + 14, 9999);
  const round = f >= T.j3 ? 2 : f >= T.j2 ? 1 : 0;
  const pa = ROUNDS[round][0];
  const lines: [number, number][] = [];
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) lines.push([i, j]);
  const lineP = (k: number) => interpolate(f, [T.oct + 20 + k * 0.9, T.oct + 20 + k * 0.9 + 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lineCol = f >= contraF - 2 ? ICE : t.accent;
  const octLine = Math.min(1, Math.max(0, easeO((f - T.oct - 12) / 12))) * (1 - easeO((f - T.rank) / 10));
  const bumped = f >= sumaF;
  const ptsNow = BASE_PTS.map((v, i) => v + (i === 0 && bumped ? 2 : 0));
  const tr = pop(f, fps, ganaF, 9);
  const cur = [1, 2, 3, 4, 5, 6, 7][Math.floor(Math.max(0, f - (cualF - 12)) / 8) % 7];
  const chipRow = (on: number, children: React.ReactNode, top = -30) => <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center", gap: 14, opacity: on, whiteSpace: "nowrap" }}>{children}</div>;
  return (
    <Frame timedWords={ws}>
      <div style={{ position: "relative", width: 900, height: 1150 }}>
        {/* pista */}
        <svg width={900} height={1150} style={{ position: "absolute", inset: 0, opacity: courtV }}>
          <rect x={CX - 300} y={CY - 440} width={600} height={880} rx={36} fill="#0f1319" stroke={t.borderStrong} strokeWidth={5} />
          <line x1={CX - 300} x2={CX + 300} y1={CY} y2={CY} stroke={t.accent} strokeWidth={6} strokeDasharray="14 12" opacity={0.9} />
          <line x1={CX} x2={CX} y1={CY - 250} y2={CY + 250} stroke={t.border} strokeWidth={3} />
        </svg>
        {/* círculo: todos con todos */}
        <svg width={900} height={1150} style={{ position: "absolute", inset: 0, opacity: octLine }}>
          {lines.map(([a, b], k) => { const A = states[a], B = states[b]; const pp = lineP(k); return pp > 0 ? <line key={k} x1={CX + A.x} y1={CY + A.y} x2={CX + A.x + (B.x - A.x) * pp} y2={CY + A.y + (B.y - A.y) * pp} stroke={lineCol} strokeWidth={4} opacity={0.5} /> : null; })}
        </svg>
        {/* panel de la clasificación */}
        <div style={{ position: "absolute", left: CX - 440, top: CY - 3.5 * 118 - 92, width: 880, height: 8 * 118 + 56, background: t.surface, border: `2px solid ${t.border}`, borderRadius: 36, opacity: rankV * 0.9 }} />
        {/* avatares compartidos */}
        {states.map((st, p) => {
          const k = pop(f, fps, Math.max(2, amigosF - 10 + p * 5), 10);
          const nameGrid = gridV * (1 - courtV);
          const role = courtV * (p < 4 ? 1 : 0);
          const isMe = p === 0;
          const ringC = rankV > 0.5 && !(winV > 0.5) ? (isMe ? t.accent : undefined) : courtV > 0.5 && p < 4 ? (p === 0 || p === pa ? t.accent : ICE) : winV > 0.5 && p === cur ? ICE : isMe && winV > 0.5 ? t.accent : undefined;
          return (
            <div key={p} style={{ position: "absolute", left: CX + st.x - st.s / 2, top: CY + st.y - st.s / 2, width: st.s, opacity: Math.min(1, k * 2) * st.o, transform: `scale(${0.6 + 0.4 * k})`, zIndex: isMe ? 8 : 5 }}>
              <Av i={p} size={st.s} ring={ringC} />
              <div style={{ position: "absolute", left: -40, right: -40, top: st.s + 6, textAlign: "center", fontSize: 32, fontWeight: 800, color: t.textMuted, opacity: nameGrid }}>{NAMES[p]}</div>
              <div style={{ position: "absolute", left: -40, right: -40, top: st.s + 4, textAlign: "center", fontSize: 28, fontWeight: 900, letterSpacing: 3, color: p === 0 || p === pa ? t.accent : ICE, opacity: role }}>{p === 0 ? "TÚ" : p === pa ? "PAREJA" : "RIVAL"}</div>
              <div style={{ position: "absolute", left: st.s + 22, top: 0, height: st.s, width: 520, display: "flex", alignItems: "center", justifyContent: "space-between", opacity: rankV * (1 - winV), fontSize: 46, fontWeight: 800, color: isMe ? t.accent : t.text }}>
                <span>{isMe ? "Tú" : NAMES[p]}</span>
                <span style={{ fontSize: 54, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{ptsNow[p]}{isMe && bumped && <span style={{ fontSize: 34, color: "#34d399", marginLeft: 12 }}>+2</span>}</span>
              </div>
            </div>
          );
        })}
        {/* trofeo del que gana */}
        <div style={{ position: "absolute", left: CX + 110, top: CY - 170 - 250, fontSize: 190, transform: `scale(${tr}) rotate(${(1 - tr) * 30}deg)`, opacity: tr * winV }}>🏆</div>
        {/* rótulos de fase */}
        {chipRow(pop(f, fps, ligaF - 6, 10) * gridV * (1 - courtV), <Chip gold size={46}>TU PROPIA LIGA</Chip>)}
        <div style={{ position: "absolute", left: 0, right: 0, top: 850, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
          <div style={{ opacity: pop(f, fps, grupoF - 4, 10) * gridV * (1 - courtV) }}><Chip size={40}>TU GRUPO DE SIEMPRE</Chip></div>
          <div style={{ opacity: pop(f, fps, compF - 2, 10) * gridV * (1 - courtV) }}><Chip gold size={40}>COMPETÍS ENTRE VOSOTROS</Chip></div>
        </div>
        {chipRow(courtV, <><Chip gold size={36}>FORMATO INDIVIDUAL</Chip>{["J1", "J2", "J3"].map((j, k) => <div key={j} style={{ opacity: k <= round ? 1 : 0.35, transform: `scale(${k === round ? 1.12 : 1})` }}><Chip gold={k === round} size={34}>{j}</Chip></div>)}</>)}
        {chipRow(octV, <><Chip gold size={42}>CON TODOS</Chip><div style={{ border: `3px solid ${ICE}`, color: ICE, borderRadius: 999, padding: "14px 36px", fontSize: 42, fontWeight: 900, letterSpacing: 4, background: "#141518", whiteSpace: "nowrap", opacity: pop(f, fps, contraF - 4, 10) }}>CONTRA TODOS</div></>)}
        {chipRow(rankV * (1 - winV), <Chip gold size={42}>CLASIFICACIÓN PERSONAL</Chip>, -34)}
        {chipRow(winV, <Chip size={44}>NADIE DEPENDE DE NADIE</Chip>, -30)}
        <div style={{ position: "absolute", left: 0, right: 0, top: 700, display: "flex", flexDirection: "column", alignItems: "center", gap: 16, opacity: winV }}>
          <div style={{ opacity: pop(f, fps, ganaF - 4, 10) }}><Chip gold size={50}>GANA EL QUE MEJOR JUEGA</Chip></div>
          <div style={{ fontSize: 46, fontWeight: 800, color: t.textMuted, opacity: pop(f, fps, cualF - 14, 10) }}>con cualquiera ↓</div>
        </div>
      </div>
      {[T.court, T.j2, T.j3, T.oct, T.rank, T.win].map((m) => sfx("whoosh", Math.max(1, Math.round(m)), 0.18))}{[ligaF, amigosF, grupoF, compF, ganaF].map((m) => sfx("pop", Math.max(1, m - 4), 0.3))}{sfx("ding", sumaF + 2, 0.4)}{sfx("ding", ganaF, 0.45)}
      {void clasF}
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
        <div style={{ fontSize: 76, fontWeight: 900 }}>{HANDLE}</div>
      </div>
      {sfx("ding", sgF, 0.45)}{sfx("pop", sgF + 10, 0.3)}
    </Frame>
  );
};

const makeScenes = (): SceneDef[] => [
  { key: "hook", dur: Math.round((BOUNDS[1] - BOUNDS[0]) * 30), C: () => <Hook ws={sceneWords(0)} /> },
  { key: "stage", dur: Math.round((BOUNDS[5] - BOUNDS[1]) * 30), C: () => <Stage ws={wordsBetween(1, 5)} /> },
  { key: "auto", dur: Math.round((BOUNDS[6] - BOUNDS[5]) * 30), C: () => <Auto ws={sceneWords(5)} /> },
  { key: "follow", dur: Math.round((BOUNDS[7] - BOUNDS[6]) * 30), C: () => <Follow ws={sceneWords(6)} /> },
  { key: "outro", dur: Math.round((BOUNDS[8] - BOUNDS[7]) * 30), C: () => <Outro ws={sceneWords(7)} /> },
];
export const REEL4_FRAMES = totalFrames(makeScenes());
export const Reel4: React.FC = () => <VideoSeries scenes={makeScenes()} accent="#d7a544" voice="voice-app4-david.mp3" />;
