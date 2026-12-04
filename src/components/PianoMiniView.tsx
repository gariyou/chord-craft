import React from 'react';
import {
  ActiveStringNote,
  ChordMatch,
  getNoteRoleForChord,
} from '../theory/chordEngine';
import {
  AccidentalMode,
  formatMidiNote,
  formatPitchClass,
  midiToFrequency,
  mod12,
  preferFlatForRoot,
} from '../theory/musicData';

interface PianoMiniViewProps {
  activeNotes: ActiveStringNote[];
  selectedMatch: ChordMatch | null;
  accidentalMode: AccidentalMode;
  onPlayNote: (midi: number) => void;
}

const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

export const PianoMiniView: React.FC<PianoMiniViewProps> = ({
  activeNotes,
  selectedMatch,
  accidentalMode,
  onPlayNote,
}) => {
  const lowestMidi =
    activeNotes.length > 0 ? Math.min(...activeNotes.map((n) => n.midi)) : -1;

  const preferFlat = selectedMatch
    ? preferFlatForRoot(selectedMatch.rootPc, selectedMatch.formula.isMinorLike)
    : false;

  // 鍵盤範囲: E2(40) .. E5(76) の3オクターブ（ギターの標準音域をほぼカバー）
  const activeMidiMap = new Map<number, ActiveStringNote>();
  for (const n of activeNotes) {
    activeMidiMap.set(n.midi, n);
  }

  const startMidi = 40;
  const endMidi = 76;
  const whiteKeys: number[] = [];
  const blackKeys: { midi: number; leftIndex: number }[] = [];

  let whiteIdx = 0;
  for (let m = startMidi; m <= endMidi; m++) {
    const pc = mod12(m);
    if (BLACK_KEYS.has(pc)) {
      blackKeys.push({ midi: m, leftIndex: whiteIdx - 1 });
    } else {
      whiteKeys.push(m);
      whiteIdx++;
    }
  }

  const sortedNotes = [...activeNotes].sort((a, b) => a.midi - b.midi);

  return (
    <div className="theory-strip">
      {/* 構成音・MIDI詳細リスト */}
      <div className="note-chips-section">
        <div className="strip-label">構成音 / DTM (低音→高音)</div>
        {sortedNotes.length === 0 ? (
          <div className="strip-empty">指板をクリックして音を押さえてください</div>
        ) : (
          <div className="note-chip-list">
            {sortedNotes.map((n) => {
              const role = getNoteRoleForChord(
                n.pc,
                selectedMatch,
                n.midi === lowestMidi
              );
              return (
                <button
                  type="button"
                  key={`chip-${n.stringIndex}-${n.midi}`}
                  className={`note-chip role-border-${role.roleColor}`}
                  onClick={() => onPlayNote(n.midi)}
                  title={`クリックで単音試聴 • ${midiToFrequency(n.midi).toFixed(1)} Hz`}
                >
                  <span className={`chip-deg role-bg-${role.roleColor}`}>
                    {role.degreeLabel}
                  </span>
                  <span className="chip-name">
                    {formatMidiNote(n.midi, accidentalMode, preferFlat)}
                  </span>
                  <span className="chip-meta">
                    {6 - n.stringIndex}弦{n.fret}F • #{n.midi}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ミニピアノ鍵盤 */}
      <div className="piano-section">
        <div className="strip-label">ピアノ鍵盤ビュー (E2–E5)</div>
        <div className="piano-keys">
          {whiteKeys.map((midi) => {
            const active = activeMidiMap.get(midi);
            const role = active
              ? getNoteRoleForChord(active.pc, selectedMatch, midi === lowestMidi)
              : null;
            return (
              <button
                type="button"
                key={`wk-${midi}`}
                className={`piano-white ${role ? `is-active role-bg-${role.roleColor}` : ''}`}
                onClick={() => onPlayNote(midi)}
                title={`${formatMidiNote(midi, accidentalMode, preferFlat)} (MIDI ${midi})`}
              >
                {mod12(midi) === 0 && !role && (
                  <span className="piano-c-label">C{Math.floor(midi / 12) - 1}</span>
                )}
                {role && (
                  <span className="piano-active-label">
                    {formatPitchClass(mod12(midi), accidentalMode, preferFlat)}
                  </span>
                )}
              </button>
            );
          })}
          {blackKeys.map(({ midi, leftIndex }) => {
            const active = activeMidiMap.get(midi);
            const role = active
              ? getNoteRoleForChord(active.pc, selectedMatch, midi === lowestMidi)
              : null;
            const leftPct = ((leftIndex + 0.68) / whiteKeys.length) * 100;
            return (
              <button
                type="button"
                key={`bk-${midi}`}
                className={`piano-black ${role ? `is-active role-bg-${role.roleColor}` : ''}`}
                style={{ left: `${leftPct}%`, width: `${(0.64 / whiteKeys.length) * 100}%` }}
                onClick={() => onPlayNote(midi)}
                title={`${formatMidiNote(midi, accidentalMode, preferFlat)} (MIDI ${midi})`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
