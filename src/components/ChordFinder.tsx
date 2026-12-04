import React, { useMemo } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import { CHORD_FORMULAS, ChordFormula, FORMULA_MAP } from '../theory/chordFormulas';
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

interface ChordFinderProps {
  rootPc: PitchClass;
  formulaId: string;
  slashBassPc: PitchClass | null;
  voicings: GeneratedVoicing[];
  activeVoicingIndex: number;
  tuningStrings: readonly number[];
  capo: number;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  showDegreeOnDiagrams: boolean;
  onSelectChord: (
    root: PitchClass,
    formulaId: string,
    bass: PitchClass | null
  ) => void;
  onSelectVoicingIndex: (index: number) => void;
}

const QUICK_SLASH_PRESETS: {
  label: string;
  root: PitchClass;
  formulaId: string;
  bass: PitchClass | null;
}[] = [
  { label: 'F/G', root: 5, formulaId: 'maj', bass: 7 },
  { label: 'Dm7/G', root: 2, formulaId: 'm7', bass: 7 },
  { label: 'Fmaj7/G', root: 5, formulaId: 'maj7', bass: 7 },
  { label: 'C/E', root: 0, formulaId: 'maj', bass: 4 },
  { label: 'D/F#', root: 2, formulaId: 'maj', bass: 6 },
  { label: 'G/B', root: 7, formulaId: 'maj', bass: 11 },
  { label: 'Am7/G', root: 9, formulaId: 'm7', bass: 7 },
  { label: 'Bm/C', root: 11, formulaId: 'min', bass: 0 },
  { label: 'C13', root: 0, formulaId: '13', bass: null },
  { label: 'G7(#9,b13)', root: 7, formulaId: '7_sharp9_b13', bass: null },
];

export const ChordFinder: React.FC<ChordFinderProps> = ({
  rootPc,
  formulaId,
  slashBassPc,
  voicings,
  activeVoicingIndex,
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

  const targetChordLabel = useMemo(() => {
    const rName = formatRootName(rootPc, accidentalMode, selectedFormula.isMinorLike);
    const base = `${rName}${selectedFormula.symbol}`;
    if (slashBassPc !== null && slashBassPc !== rootPc) {
      const useFlat = preferFlatForRoot(rootPc, selectedFormula.isMinorLike);
      const bName = formatPitchClass(slashBassPc, accidentalMode, useFlat);
      return slashStyle === 'on' ? `${base} on ${bName}` : `${base}/${bName}`;
    }
    return base;
  }, [rootPc, selectedFormula, slashBassPc, accidentalMode, slashStyle]);

  return (
    <div className="finder-panel">
      {/* クイック分数＆テンション例 */}
      <div className="finder-quick-row">
        <span className="finder-quick-label">
          <Sparkles size={14} /> 定番分数・テンション例:
        </span>
        <div className="finder-quick-chips">
          {QUICK_SLASH_PRESETS.map((p) => (
            <button
              type="button"
              key={p.label}
              className="quick-preset-chip"
              onClick={() => onSelectChord(p.root, p.formulaId, p.bass)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 生成結果ヘッダー */}
      <div className="voicing-results-header">
        <div>
          <span className="voicing-target-name">{targetChordLabel}</span>
          <span className="voicing-target-desc">
            {' '}
            — {selectedFormula.description}（左上のコード選択メニューと連動しています）
          </span>
        </div>
        <span className="voicing-count">{voicings.length} パターン生成</span>
      </div>

      {voicings.length === 0 ? (
        <div className="empty-box">
          現在のチューニング・カポ設定で4本指以内に収まる実用ボイシングが見つかりませんでした。
          指板上で直接クリックしてオリジナルフォームを作成できます。
        </div>
      ) : (
        <div className="voicing-card-grid">
          {voicings.map((v, idx) => (
            <button
              type="button"
              key={v.id}
              className={`voicing-card ${idx === activeVoicingIndex ? 'is-selected' : ''}`}
              onClick={() => onSelectVoicingIndex(idx)}
              title="クリックしてメイン指板に読み込み＆試聴"
            >
              <div className="voicing-card-top">
                <span className="voicing-pos">
                  #{idx + 1} • {v.positionLabel}
                </span>
                <span className="voicing-play-hint">
                  <Volume2 size={13} />
                </span>
              </div>
              <MiniDiagram
                frets={v.frets}
                tuningStrings={tuningStrings}
                capo={capo}
                accidentalMode={accidentalMode}
                showDegree={showDegreeOnDiagrams}
                width={154}
                height={142}
              />
              <div className="voicing-card-footer">
                <span className="voicing-tab-str">{v.id}</span>
                {v.omittedIntervals.includes(7) && (
                  <span className="voicing-omit-badge">5th省略</span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
