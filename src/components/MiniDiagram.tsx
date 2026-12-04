import React from 'react';
import {
  analyzeChord,
  ChordMatch,
  getActiveNotes,
  getNoteRoleForChord,
} from '../theory/chordEngine';
import {
  AccidentalMode,
  formatPitchClass,
  preferFlatForRoot,
} from '../theory/musicData';

interface MiniDiagramProps {
  frets: (number | null)[];
  tuningStrings: readonly number[];
  capo?: number;
  match?: ChordMatch | null;
  accidentalMode?: AccidentalMode;
  showDegree?: boolean;
  width?: number;
  height?: number;
}

const ROLE_COLORS: Record<string, string> = {
  root: '#ef4444',
  bass: '#f59e0b',
  third: '#10b981',
  fifth: '#38bdf8',
  seventh: '#a855f7',
  tension: '#ec4899',
  outside: '#64748b',
};

export const MiniDiagram: React.FC<MiniDiagramProps> = ({
  frets,
  tuningStrings,
  capo = 0,
  match: explicitMatch,
  accidentalMode = 'auto',
  showDegree = true,
  width = 160,
  height = 152,
}) => {
  const activeNotes = getActiveNotes(frets, tuningStrings, capo);
  const match =
    explicitMatch !== undefined ? explicitMatch : analyzeChord(activeNotes)[0] ?? null;

  const lowestMidi =
    activeNotes.length > 0 ? Math.min(...activeNotes.map((n) => n.midi)) : -1;

  const preferFlat = match
    ? preferFlatForRoot(match.rootPc, match.formula.isMinorLike)
    : false;

  const pressed = frets.filter((f): f is number => f !== null && f > 0);
  const minPressed = pressed.length > 0 ? Math.min(...pressed) : 1;
  const maxPressed = pressed.length > 0 ? Math.max(...pressed) : 4;
  const startFret = maxPressed <= 4 ? 1 : minPressed;
  const numFrets = Math.max(4, Math.min(5, maxPressed - startFret + 1));

  const padLeft = 26;
  const padRight = 14;
  const padTop = 24;
  const padBottom = 22;
  const gridW = width - padLeft - padRight;
  const gridH = height - padTop - padBottom;
  const strStep = gridW / 5;
  const fretStep = gridH / numFrets;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="mini-diagram-svg"
    >
      {/* 開始フレット表示 */}
      {startFret > 1 && (
        <text
          x={padLeft - 6}
          y={padTop + fretStep * 0.62}
          textAnchor="end"
          fontSize="10"
          fontWeight="700"
          fill="currentColor"
          opacity={0.72}
        >
          {startFret}F
        </text>
      )}

      {/* ナットまたは上辺 */}
      <line
        x1={padLeft}
        y1={padTop}
        x2={padLeft + gridW}
        y2={padTop}
        stroke="currentColor"
        strokeWidth={startFret === 1 ? 3.5 : 1.2}
        opacity={startFret === 1 ? 0.9 : 0.4}
      />

      {/* フレット線 */}
      {Array.from({ length: numFrets }, (_, i) => {
        const y = padTop + (i + 1) * fretStep;
        return (
          <line
            key={`f-${i}`}
            x1={padLeft}
            y1={y}
            x2={padLeft + gridW}
            y2={y}
            stroke="currentColor"
            strokeWidth={1}
            opacity={0.22}
          />
        );
      })}

      {/* 弦線 (6弦左 -> 1弦右) */}
      {Array.from({ length: 6 }, (_, s) => {
        const x = padLeft + s * strStep;
        return (
          <line
            key={`s-${s}`}
            x1={x}
            y1={padTop}
            x2={x}
            y2={padTop + gridH}
            stroke="currentColor"
            strokeWidth={1.6 - s * 0.16}
            opacity={0.38}
          />
        );
      })}

      {/* マーカー */}
      {frets.map((fret, s) => {
        const x = padLeft + s * strStep;
        const active = activeNotes.find((n) => n.stringIndex === s);

        if (fret === null) {
          return (
            <text
              key={`m-${s}`}
              x={x}
              y={padTop - 7}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="currentColor"
              opacity={0.45}
            >
              ×
            </text>
          );
        }

        const role = active
          ? getNoteRoleForChord(active.pc, match, active.midi === lowestMidi)
          : null;
        const fill = role ? ROLE_COLORS[role.roleColor] ?? '#64748b' : '#64748b';
        const noteName = active
          ? formatPitchClass(active.pc, accidentalMode, preferFlat)
          : '';
        const text = showDegree && role ? role.degreeLabel : noteName;
        const isSlashBass = Boolean(role?.isBassNote && match?.isSlash);

        if (fret === 0) {
          return (
            <g key={`o-${s}`}>
              <circle
                cx={x}
                cy={padTop - 10}
                r={5.5}
                fill="none"
                stroke={fill}
                strokeWidth={2}
              />
              <text
                x={x}
                y={padTop + gridH + 14}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill={fill}
              >
                {text}
              </text>
            </g>
          );
        }

        const rel = fret - startFret;
        if (rel < 0 || rel >= numFrets) return null;
        const cy = padTop + (rel + 0.5) * fretStep;

        return (
          <g key={`p-${s}`}>
            {isSlashBass && (
              <circle
                cx={x}
                cy={cy}
                r={10.5}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={1.8}
              />
            )}
            <circle cx={x} cy={cy} r={8.5} fill={fill} />
            <text
              x={x}
              y={cy + 3}
              textAnchor="middle"
              fontSize={text.length >= 3 ? '6.8' : '8'}
              fontWeight="700"
              fill="#ffffff"
            >
              {text}
            </text>
            <text
              x={x}
              y={padTop + gridH + 14}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="600"
              fill="currentColor"
              opacity={0.72}
            >
              {noteName}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
