import React, { useMemo, useState } from 'react';
import { Guitar, Search, Sparkles } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CHORD_FORMULAS,
  ChordCategory,
  ChordFormula,
  FORMULA_MAP,
} from '../theory/chordFormulas';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  formatRootName,
  preferFlatForRoot,
} from '../theory/musicData';

interface ChordSelectorMenuProps {
  rootPc: PitchClass;
  formulaId: string;
  slashBassPc: PitchClass | null;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  onSelectChord: (
    nextRoot: PitchClass,
    nextFormulaId: string,
    nextSlashBass: PitchClass | null
  ) => void;
}

const ALL_PCS: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const POPULAR_FORMULA_IDS = new Set([
  'maj',
  'min',
  '7',
  'maj7',
  'm7',
  'sus4',
  '7sus4',
  'add9',
  'm_add9',
  '6',
  'm6',
  '6_9',
  '9',
  'maj9',
  'm9',
  'm7b5',
  'dim7',
  'aug',
  'mMaj7',
  'm11',
  '13',
  '7_sharp9',
  '7b9',
  '9sus4',
  'maj7_sharp11',
  '7_sharp9_b13',
]);

type MenuCategory = 'popular' | 'all' | ChordCategory;

const MENU_CATEGORIES: { id: MenuCategory; label: string }[] = [
  { id: 'popular', label: '定番' },
  { id: 'all', label: 'すべて' },
  { id: 'basic', label: '基本' },
  { id: 'seventh', label: '7th' },
  { id: 'sixth', label: '6th' },
  { id: 'suspended', label: 'sus' },
  { id: 'add', label: 'add' },
  { id: 'ninth', label: '9th' },
  { id: 'eleventh', label: '11th' },
  { id: 'thirteenth', label: '13th' },
  { id: 'altered', label: 'Alt' },
];

const QUICK_SLASH_ITEMS: {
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
  { label: 'C13', root: 0, formulaId: '13', bass: null },
];

export const ChordSelectorMenu: React.FC<ChordSelectorMenuProps> = ({
  rootPc,
  formulaId,
  slashBassPc,
  accidentalMode,
  slashStyle,
  onSelectChord,
}) => {
  const [category, setCategory] = useState<MenuCategory>('popular');
  const [searchText, setSearchText] = useState('');

  const selectedFormula: ChordFormula =
    FORMULA_MAP.get(formulaId) ?? CHORD_FORMULAS[0];

  const filteredFormulas = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return CHORD_FORMULAS.filter((f) => {
      if (q) {
        return (
          f.symbol.toLowerCase().includes(q) ||
          f.displayName.toLowerCase().includes(q) ||
          (f.aliases?.some((a) => a.toLowerCase().includes(q)) ?? false)
        );
      }
      if (category === 'popular') return POPULAR_FORMULA_IDS.has(f.id);
      if (category === 'all') return true;
      return f.category === category;
    });
  }, [category, searchText]);

  const selectedLabel = useMemo(() => {
    const rName = formatRootName(rootPc, accidentalMode, selectedFormula.isMinorLike);
    const base = `${rName}${selectedFormula.symbol}`;
    if (slashBassPc !== null && slashBassPc !== rootPc) {
      const useFlat = preferFlatForRoot(rootPc, selectedFormula.isMinorLike);
      const bName = formatPitchClass(slashBassPc, accidentalMode, useFlat);
      return slashStyle === 'on' ? `${base} on ${bName}` : `${base}/${bName}`;
    }
    return base;
  }, [rootPc, selectedFormula, slashBassPc, accidentalMode, slashStyle]);

  const useFlatForBass = preferFlatForRoot(rootPc, selectedFormula.isMinorLike);

  return (
    <aside className="chord-menu-sidebar no-print" aria-label="コード選択メニュー">
      <div className="menu-header">
        <div className="menu-header-title">
          <Guitar size={15} />
          <span>コード選択</span>
        </div>
        <span className="menu-selected-pill" title={selectedFormula.displayName}>
          {selectedLabel}
        </span>
      </div>

      {/* 1. ルート音 (Root) */}
      <div className="menu-section">
        <div className="menu-section-label">ルート (Root)</div>
        <div className="menu-pitch-grid">
          {ALL_PCS.map((pc) => (
            <button
              type="button"
              key={`m-r-${pc}`}
              className={`menu-pitch-btn ${rootPc === pc ? 'is-active' : ''}`}
              onClick={() =>
                onSelectChord(pc, formulaId, slashBassPc === pc ? null : slashBassPc)
              }
            >
              {formatRootName(pc, accidentalMode, selectedFormula.isMinorLike)}
            </button>
          ))}
        </div>
      </div>

      {/* 2. コードタイプ */}
      <div className="menu-section">
        <div className="menu-section-head">
          <span className="menu-section-label">タイプ ({CHORD_FORMULAS.length}種)</span>
          <div className="menu-search-mini">
            <Search size={12} />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="絞り込み..."
            />
          </div>
        </div>

        <div className="menu-cat-tabs">
          {MENU_CATEGORIES.map((cat) => (
            <button
              type="button"
              key={cat.id}
              className={`menu-cat-btn ${
                category === cat.id && !searchText ? 'is-active' : ''
              }`}
              onClick={() => {
                setCategory(cat.id);
                setSearchText('');
              }}
              title={
                cat.id !== 'popular' && cat.id !== 'all'
                  ? CATEGORY_LABELS[cat.id]
                  : cat.label
              }
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="menu-formula-grid">
          {filteredFormulas.map((f) => (
            <button
              type="button"
              key={f.id}
              className={`menu-formula-btn ${formulaId === f.id ? 'is-active' : ''}`}
              onClick={() => onSelectChord(rootPc, f.id, slashBassPc)}
              title={`${f.displayName} — ${f.description}`}
            >
              {f.symbol || 'Maj'}
            </button>
          ))}
        </div>
      </div>

      {/* 3. 分数コード (ベース音) */}
      <div className="menu-section">
        <div className="menu-section-head">
          <span className="menu-section-label">ベース音 (分数 / on)</span>
          {slashBassPc !== null && slashBassPc !== rootPc && (
            <button
              type="button"
              className="menu-clear-slash"
              onClick={() => onSelectChord(rootPc, formulaId, null)}
            >
              解除
            </button>
          )}
        </div>
        <div className="menu-slash-grid">
          <button
            type="button"
            className={`menu-pitch-btn menu-slash-none ${
              slashBassPc === null || slashBassPc === rootPc ? 'is-active' : ''
            }`}
            onClick={() => onSelectChord(rootPc, formulaId, null)}
          >
            通常
          </button>
          {ALL_PCS.map((pc) => (
            <button
              type="button"
              key={`m-b-${pc}`}
              className={`menu-pitch-btn ${
                slashBassPc === pc && pc !== rootPc ? 'is-active is-slash' : ''
              }`}
              onClick={() =>
                onSelectChord(rootPc, formulaId, pc === rootPc ? null : pc)
              }
            >
              /{formatPitchClass(pc, accidentalMode, useFlatForBass)}
            </button>
          ))}
        </div>
      </div>

      {/* クイック分数プリセット */}
      <div className="menu-quick-footer">
        <span className="menu-quick-title">
          <Sparkles size={12} /> 定番分数・テンション:
        </span>
        <div className="menu-quick-list">
          {QUICK_SLASH_ITEMS.map((item) => (
            <button
              type="button"
              key={item.label}
              className="menu-quick-btn"
              onClick={() => onSelectChord(item.root, item.formulaId, item.bass)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
