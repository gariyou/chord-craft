import React from 'react';
import {
  ActiveStringNote,
  ChordMatch,
  getChordTonePcs,
  getNoteRoleForChord,
} from '../theory/chordEngine';
import {
  AccidentalMode,
  PitchClass,
  SCALE_DEFINITIONS,
  formatPitchClass,
  mod12,
  preferFlatForRoot,
} from '../theory/musicData';
import { FretLabelMode, FretTouchMode, GhostMode } from '../types';

interface FretboardProps {
  frets: (number | null)[];
  fingers: (string | null)[];
  tuningStrings: readonly number[];
  capo: number;
  fretCount: number;
  selectedMatch: ChordMatch | null;
  activeNotes: ActiveStringNote[];
  labelMode: FretLabelMode;
  accidentalMode: AccidentalMode;
  ghostMode: GhostMode;
  scaleRoot: PitchClass;
  scaleId: string;
  invertStrings: boolean; // false: 1弦が上 (TAB/指板図くん準拠), true: 6弦が上
  pluckedStrings: Set<number>;
  touchMode: FretTouchMode;
  lastPluckedCell: { stringIndex: number; fret: number } | null;
  onStrumChord: () => void;
  onPluckSingleNote: (stringIndex: number, fret: number, midi: number) => void;
  onToggleFret: (stringIndex: number, fret: number) => void;
  onToggleOpenMute: (stringIndex: number) => void;
  onCycleFinger: (stringIndex: number) => void;
}

const SINGLE_INLAYS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_INLAYS = new Set([12, 24]);

export const Fretboard: React.FC<FretboardProps> = ({
  frets,
  fingers,
  tuningStrings,
  capo,
  fretCount,
  selectedMatch,
  activeNotes,
  labelMode,
  accidentalMode,
  ghostMode,
  scaleRoot,
  scaleId,
  invertStrings,
  pluckedStrings,
  touchMode,
  lastPluckedCell,
  onStrumChord,
  onPluckSingleNote,
  onToggleFret,
  onToggleOpenMute,
  onCycleFinger,
}) => {
  const lowestMidi =
    activeNotes.length > 0 ? Math.min(...activeNotes.map((n) => n.midi)) : -1;

  const preferFlat = selectedMatch
    ? preferFlatForRoot(selectedMatch.rootPc, selectedMatch.formula.isMinorLike)
    : false;

  const chordTonePcs = selectedMatch ? getChordTonePcs(selectedMatch) : new Set<PitchClass>();
  const scaleDef = SCALE_DEFINITIONS.find((s) => s.id === scaleId) ?? SCALE_DEFINITIONS[0];
  const scaleIntervalSet = new Set(scaleDef.intervals);

  // 表示する弦順: デフォルト(invertStrings=false)は 1弦(index 5)が上 -> 6弦(index 0)が下
  const stringOrder = invertStrings ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];

  const fretNumbers = Array.from({ length: fretCount }, (_, i) => i + 1);

  const getNoteDisplayText = (
    pc: PitchClass,
    degreeLabel: string,
    finger: string | null
  ): { main: string; sub?: string } => {
    const noteName = formatPitchClass(pc, accidentalMode, preferFlat);
    if (labelMode === 'degree') return { main: degreeLabel };
    if (labelMode === 'note') return { main: noteName };
    if (labelMode === 'finger') return { main: finger || '•', sub: degreeLabel };
    return { main: noteName, sub: degreeLabel };
  };

  return (
    <div className={`fretboard-wrapper touch-mode-${touchMode}`}>
      <div className="fretboard-scroll">
        <div
          className="fretboard-grid"
          style={{
            gridTemplateColumns: `54px repeat(${fretCount}, minmax(38px, 1fr))`,
          }}
        >
          {/* ヘッダー行: フレット番号 */}
          <div className="fb-header-nut">
            {capo > 0 ? `Capo ${capo}` : '開放/×'}
          </div>
          {fretNumbers.map((f) => {
            const isMarker = SINGLE_INLAYS.has(f) || DOUBLE_INLAYS.has(f);
            return (
              <div
                key={`hdr-${f}`}
                className={`fb-header-fret ${isMarker ? 'is-marker' : ''}`}
              >
                {f}
                {capo > 0 && <span className="fb-capo-real">({f + capo})</span>}
              </div>
            );
          })}

          {/* 6本の弦行 */}
          {stringOrder.map((stringIdx, visualRow) => {
            const openMidi = tuningStrings[stringIdx] + capo;
            const openPc = mod12(openMidi);
            const currentFret = frets[stringIdx];
            const isMuted = currentFret === null;
            const isOpen = currentFret === 0;
            const isPlucked = pluckedStrings.has(stringIdx);
            const stringNumberLabel = 6 - stringIdx; // 6弦..1弦
            const openNoteName = formatPitchClass(openPc, accidentalMode, preferFlat);
            const stringThickness = 1.2 + (5 - stringIdx) * 0.42;

            // 開放弦の役割
            const openActive = activeNotes.find(
              (n) => n.stringIndex === stringIdx && n.fret === 0
            );
            const openRole = openActive
              ? getNoteRoleForChord(
                  openActive.pc,
                  selectedMatch,
                  openActive.midi === lowestMidi
                )
              : null;

            return (
              <React.Fragment key={`str-${stringIdx}`}>
                {/* ナット左側（編集: 開放/ミュート切替 ／ 単音: 開放弦を弾く ／ コード演奏: その弦の音を単音確認） */}
                <button
                  type="button"
                  className={`fb-nut-cell ${isOpen ? 'is-open' : ''} ${
                    isMuted ? 'is-muted' : ''
                  } ${openRole ? `role-${openRole.roleColor}` : ''} ${
                    lastPluckedCell?.stringIndex === stringIdx && lastPluckedCell.fret === 0
                      ? 'is-ear-flash'
                      : ''
                  }`}
                  onClick={() => {
                    if (touchMode === 'edit') {
                      onToggleOpenMute(stringIdx);
                    } else if (touchMode === 'pluck') {
                      onPluckSingleNote(stringIdx, 0, openMidi);
                    } else {
                      // strum モードでナット側をタップ -> その弦が鳴る音なら単音試聴、ミュートならコード全体
                      const strActive = activeNotes.find((n) => n.stringIndex === stringIdx);
                      if (strActive) {
                        onPluckSingleNote(stringIdx, strActive.fret, strActive.midi);
                      } else {
                        onStrumChord();
                      }
                    }
                  }}
                  title={
                    touchMode === 'edit'
                      ? `${stringNumberLabel}弦 (${openNoteName}): クリックで開放(O) / ミュート(×) 切替`
                      : touchMode === 'pluck'
                      ? `${stringNumberLabel}弦 開放 (${openNoteName}) を単音で鳴らす`
                      : `${stringNumberLabel}弦の音を単音確認`
                  }
                >
                  <span className="fb-str-num">{stringNumberLabel}</span>
                  {isMuted ? (
                    <span className="fb-mute-x">×</span>
                  ) : isOpen && openRole ? (
                    <span
                      className={`fb-open-badge role-bg-${openRole.roleColor} ${
                        openRole.isBassNote && selectedMatch?.isSlash
                          ? 'has-bass-ring'
                          : ''
                      }`}
                    >
                      {labelMode === 'degree'
                        ? openRole.degreeLabel
                        : labelMode === 'both'
                        ? `${openNoteName}`
                        : openNoteName}
                    </span>
                  ) : (
                    <span className="fb-open-note-hint">{openNoteName}</span>
                  )}
                </button>

                {/* 各フレットセル */}
                {fretNumbers.map((fretNum) => {
                  const cellMidi = openMidi + fretNum;
                  const cellPc = mod12(cellMidi);
                  const isPressed = currentFret === fretNum;

                  const activeNote = isPressed
                    ? activeNotes.find((n) => n.stringIndex === stringIdx)
                    : undefined;
                  const role = activeNote
                    ? getNoteRoleForChord(
                        activeNote.pc,
                        selectedMatch,
                        activeNote.midi === lowestMidi
                      )
                    : null;

                  // ゴーストガイドの判定
                  let ghostLabel: string | null = null;
                  let ghostRoleColor = 'outside';
                  if (!isPressed && ghostMode === 'chord' && selectedMatch) {
                    if (chordTonePcs.has(cellPc)) {
                      const gRole = getNoteRoleForChord(cellPc, selectedMatch, false);
                      ghostRoleColor = gRole.roleColor;
                      ghostLabel =
                        labelMode === 'note'
                          ? formatPitchClass(cellPc, accidentalMode, preferFlat)
                          : gRole.degreeLabel;
                    }
                  } else if (!isPressed && ghostMode === 'scale') {
                    const iv = mod12(cellPc - scaleRoot);
                    if (scaleIntervalSet.has(iv)) {
                      ghostRoleColor = iv === 0 ? 'root' : 'fifth';
                      ghostLabel =
                        labelMode === 'note'
                          ? formatPitchClass(cellPc, accidentalMode, false)
                          : scaleDef.labels[iv] ?? '';
                    }
                  }

                  // ポジションマーク（インレイ）
                  const showSingleInlay = visualRow === 2 && SINGLE_INLAYS.has(fretNum);
                  const showDoubleInlay =
                    (visualRow === 1 || visualRow === 4) && DOUBLE_INLAYS.has(fretNum);

                  const display =
                    isPressed && role
                      ? getNoteDisplayText(cellPc, role.degreeLabel, fingers[stringIdx])
                      : null;

                  const isEarFlash =
                    lastPluckedCell?.stringIndex === stringIdx &&
                    lastPluckedCell.fret === fretNum;

                  return (
                    <div
                      key={`cell-${stringIdx}-${fretNum}`}
                      className={`fb-fret-cell ${fretNum === 1 ? 'is-first-fret' : ''} ${
                        isEarFlash ? 'is-ear-flash' : ''
                      }`}
                      onClick={() => {
                        if (touchMode === 'strum') {
                          onStrumChord();
                        } else if (touchMode === 'pluck') {
                          onPluckSingleNote(stringIdx, fretNum, cellMidi);
                        } else if (isPressed && labelMode === 'finger') {
                          onCycleFinger(stringIdx);
                        } else {
                          onToggleFret(stringIdx, fretNum);
                        }
                      }}
                      title={
                        touchMode === 'strum'
                          ? `タップで現在のコードを演奏 (${stringNumberLabel}弦 ${fretNum}F)`
                          : touchMode === 'pluck'
                          ? `${stringNumberLabel}弦 ${fretNum}F (${formatPitchClass(
                              cellPc,
                              accidentalMode,
                              preferFlat
                            )}) を単音で鳴らす`
                          : `${stringNumberLabel}弦 ${fretNum}F (${formatPitchClass(
                              cellPc,
                              accidentalMode,
                              preferFlat
                            )})`
                      }
                    >
                      {/* インレイ */}
                      {showSingleInlay && <div className="fb-inlay-dot single" />}
                      {showDoubleInlay && <div className="fb-inlay-dot double" />}

                      {/* 弦ライン */}
                      <div
                        className={`fb-string-line ${isPlucked ? 'is-plucked' : ''} ${
                          isMuted ? 'is-muted' : ''
                        }`}
                        style={{ height: `${stringThickness}px` }}
                      />

                      {/* ゴーストガイド */}
                      {!isPressed && ghostLabel && (
                        <div className={`fb-ghost-dot role-ghost-${ghostRoleColor}`}>
                          {ghostLabel}
                        </div>
                      )}

                      {/* 耳コピ単音弾き時の発光バッジ */}
                      {isEarFlash && !isPressed && (
                        <div className="fb-ear-ping">
                          {formatPitchClass(cellPc, accidentalMode, preferFlat)}
                        </div>
                      )}

                      {/* 押弦ドット */}
                      {isPressed && role && display && (
                        <div
                          className={`fb-note-dot role-bg-${role.roleColor} ${
                            role.isBassNote && selectedMatch?.isSlash
                              ? 'has-bass-ring'
                              : ''
                          } ${display.sub ? 'has-sub' : ''} ${
                            isPlucked ? 'pulse-ring' : ''
                          }`}
                        >
                          <span className="fb-dot-main">{display.main}</span>
                          {display.sub && (
                            <span className="fb-dot-sub">{display.sub}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* 度数カラー凡例 */}
      <div className="fb-legend">
        <span className="fb-legend-item">
          <i className="legend-swatch role-bg-root" /> ルート (R)
        </span>
        <span className="fb-legend-item">
          <i className="legend-swatch role-bg-bass has-bass-ring-sm" /> 分数ベース (Bass)
        </span>
        <span className="fb-legend-item">
          <i className="legend-swatch role-bg-third" /> 3度 (3 / b3)
        </span>
        <span className="fb-legend-item">
          <i className="legend-swatch role-bg-fifth" /> 5度 (5 / b5 / #5)
        </span>
        <span className="fb-legend-item">
          <i className="legend-swatch role-bg-seventh" /> 7度 (b7 / M7)
        </span>
        <span className="fb-legend-item">
          <i className="legend-swatch role-bg-tension" /> テンション (9 / 11 / 13 / 6 / 4)
        </span>
        <span className="fb-legend-tip">
          {touchMode === 'strum'
            ? '※ 指板タップでコードをジャラーンと演奏 ／ 左端タップで各弦を単音確認'
            : touchMode === 'pluck'
            ? '※ 指板の好きなフレットをタップして単音で耳コピ演奏（押弦は変わりません）'
            : '※ 指板クリックで押弦・解除 ／ ナット左クリックで開放(O)⇔ミュート(×)'}
        </span>
      </div>
    </div>
  );
};
