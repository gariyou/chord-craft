import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, Volume2 } from 'lucide-react';
import {
  CHORD_FORMULAS,
  ChordFormula,
  FORMULA_MAP,
  MOBILE_EXTRA_FORMULAS,
  POPULAR_FORMULAS,
} from '../theory/chordFormulas';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  formatRootName,
  preferFlatForRoot,
} from '../theory/musicData';
import { GeneratedVoicing } from '../theory/voicingGenerator';
import { MiniDiagram } from './MiniDiagram';

interface VoicingSidebarProps {
  rootPc: PitchClass;
  formulaId: string;
  slashBassPc: PitchClass | null;
  voicings: GeneratedVoicing[];
  activeVoicingIndex: number;
  currentFretKey: string;
  tuningStrings: readonly number[];
  capo: number;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  showDegreeOnDiagrams: boolean;
  onSelectChord: (
    nextRoot: PitchClass,
    nextFormulaId: string,
    nextSlashBass: PitchClass | null
  ) => void;
  onSelectVoicingIndex: (index: number) => void;
}

const ALL_PCS: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export const VoicingSidebar: React.FC<VoicingSidebarProps> = ({
  rootPc,
  formulaId,
  slashBassPc,
  voicings,
  activeVoicingIndex,
  currentFretKey,
  tuningStrings,
  capo,
  accidentalMode,
  slashStyle,
  showDegreeOnDiagrams,
  onSelectChord,
  onSelectVoicingIndex,
}) => {
  const selectedFormula: ChordFormula =
    FORMULA_MAP.get(formulaId) ?? CHORD_FORMULAS[0];

  const useFlatForBass = preferFlatForRoot(rootPc, selectedFormula.isMinorLike);

  const targetChordLabel = useMemo(() => {
    const rName = formatRootName(rootPc, accidentalMode, selectedFormula.isMinorLike);
    const base = `${rName}${selectedFormula.symbol}`;
    if (slashBassPc !== null && slashBassPc !== rootPc) {
      const bName = formatPitchClass(slashBassPc, accidentalMode, useFlatForBass);
      return slashStyle === 'on' ? `${base} on ${bName}` : `${base}/${bName}`;
    }
    return base;
  }, [rootPc, selectedFormula, slashBassPc, accidentalMode, slashStyle, useFlatForBass]);

  return (
    <aside className="voicing-sidebar no-print" aria-label="ボイシング図一覧メニュー">
      <div className="menu-header">
        <div className="menu-header-title">
          <LayoutGrid size={15} />
          <span>ボイシング一覧</span>
        </div>
        <span className="menu-selected-pill" title={selectedFormula.displayName}>
          {targetChordLabel}
        </span>
      </div>

      {/* スマホ版：ボイシングページのまま直接コードを変更できるクイック選択バー */}
      <div className="vs-mobile-chord-picker">
        <label className="vs-picker-field">
          <span>Root</span>
          <select
            value={rootPc}
            onChange={(e) => {
              const nextRoot = Number(e.target.value) as PitchClass;
              onSelectChord(
                nextRoot,
                formulaId,
                slashBassPc === nextRoot ? null : slashBassPc
              );
            }}
          >
            {ALL_PCS.map((pc) => (
              <option key={`vs-r-${pc}`} value={pc}>
                {formatRootName(pc, accidentalMode, selectedFormula.isMinorLike)}
              </option>
            ))}
          </select>
        </label>

        <label className="vs-picker-field vs-picker-type">
          <span>Type</span>
          <select
            value={formulaId}
            onChange={(e) => onSelectChord(rootPc, e.target.value, slashBassPc)}
          >
            <optgroup label="基本コード">
              {POPULAR_FORMULAS.map((f) => (
                <option key={`vs-p-${f.id}`} value={f.id}>
                  {f.id === 'maj'
                    ? 'Maj (メジャー)'
                    : f.id === 'min'
                    ? 'm (マイナー)'
                    : f.id === 'dim7'
                    ? 'dim7 (基本)'
                    : f.symbol}
                </option>
              ))}
            </optgroup>
            <optgroup label="主要テンション">
              {MOBILE_EXTRA_FORMULAS.map((f) => (
                <option key={`vs-e-${f.id}`} value={f.id}>
                  {f.symbol}
                </option>
              ))}
            </optgroup>
            {!POPULAR_FORMULAS.some((f) => f.id === formulaId) &&
              !MOBILE_EXTRA_FORMULAS.some((f) => f.id === formulaId) && (
                <optgroup label="選択中">
                  <option value={formulaId}>{selectedFormula.symbol || 'Maj'}</option>
                </optgroup>
              )}
          </select>
        </label>

        <label className="vs-picker-field">
          <span>/Bass</span>
          <select
            value={slashBassPc === null || slashBassPc === rootPc ? 'none' : String(slashBassPc)}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'none') {
                onSelectChord(rootPc, formulaId, null);
              } else {
                const bass = Number(val) as PitchClass;
                onSelectChord(rootPc, formulaId, bass === rootPc ? null : bass);
              }
            }}
          >
            <option value="none">通常</option>
            {ALL_PCS.map((pc) => (
              <option key={`vs-b-${pc}`} value={pc}>
                /{formatPitchClass(pc, accidentalMode, useFlatForBass)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="vs-toolbar">
        <span className="vs-count">{voicings.length} パターン</span>
        {voicings.length > 0 && (
          <div className="menu-voicing-nav">
            <button
              type="button"
              className="menu-nav-btn"
              onClick={() =>
                onSelectVoicingIndex(
                  (activeVoicingIndex - 1 + voicings.length) % voicings.length
                )
              }
              title="前のフォーム"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="menu-nav-counter">
              {Math.min(activeVoicingIndex + 1, voicings.length)} / {voicings.length}
            </span>
            <button
              type="button"
              className="menu-nav-btn"
              onClick={() =>
                onSelectVoicingIndex((activeVoicingIndex + 1) % voicings.length)
              }
              title="次のフォーム"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>

      {voicings.length === 0 ? (
        <div className="menu-empty-note">
          現在のチューニング・カポ設定で押さえられる実用フォームが見つかりませんでした。
        </div>
      ) : (
        <div className="vs-card-grid">
          {voicings.map((v, idx) => {
            const isCurrent = v.id === currentFretKey;
            return (
              <button
                type="button"
                key={v.id}
                className={`vs-card ${isCurrent ? 'is-selected' : ''}`}
                onClick={() => onSelectVoicingIndex(idx)}
                title={`#${idx + 1} ${v.positionLabel} (${v.id}) — クリックで指板へ適用＆試聴`}
              >
                <div className="vs-card-top">
                  <span className="vs-card-pos">
                    #{idx + 1} {v.minFret === 0 ? '開放' : `${v.minFret}F`}
                  </span>
                  <Volume2 size={12} className="vs-play-icon" />
                </div>
                <div className="vs-card-label">{v.positionLabel}</div>
                <MiniDiagram
                  frets={v.frets}
                  tuningStrings={tuningStrings}
                  capo={capo}
                  accidentalMode={accidentalMode}
                  showDegree={showDegreeOnDiagrams}
                  width={132}
                  height={120}
                />
                <div className="vs-card-footer">
                  <span className="vs-tab">{v.id}</span>
                  {v.omittedIntervals.includes(7) && (
                    <span className="voicing-omit-badge">5省</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
};
