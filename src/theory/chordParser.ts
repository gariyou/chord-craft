import { CHORD_FORMULAS, ChordFormula, FORMULA_MAP } from './chordFormulas';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  formatRootName,
  mod12,
  preferFlatForRoot,
} from './musicData';

export type KeyMode = 'major' | 'minor';

export type HarmonicFunction =
  | 'T' // Tonic (I, VIm, IIIm / Im, bIII)
  | 'SD' // Subdominant (IV, IIm / IVm, bVI)
  | 'D' // Dominant (V, VIIdim / V7, bVII)
  | 'SDm' // Subdominant Minor (IVm, bVI, bVII, IIm7b5 in major)
  | 'SecD' // Secondary Dominant (III7, VI7, II7, I7)
  | 'Pass'; // Chromatic / Modal interchange / Other

export interface ParsedChord {
  id: string;
  rawText: string;
  rootPc: PitchClass;
  bassPc: PitchClass;
  formulaId: string;
  formula: ChordFormula;
  isSlash: boolean;
  /** 指定キーから見たルート半音差 (0..11) */
  rootOffsetInKey: number;
  /** 指定キーから見たベース半音差 (0..11) */
  bassOffsetInKey: number;
  /** 指定キーにおけるディグリー表記 (例: IVmaj7, V/VII, III7, IVm6) */
  degreeLabel: string;
  /** 和声機能 */
  func: HarmonicFunction;
  /** 機能日本語ラベル */
  funcLabel: string;
  /** 表示用コード名 */
  displayName: string;
  /** 拍数 */
  beats: number;
}

const NOTE_TO_PC: Record<string, PitchClass> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};

function parsePitchToken(token: string): PitchClass | null {
  const cleaned = token
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .toUpperCase();
  return NOTE_TO_PC[cleaned] ?? null;
}

function normalizeSymbolToFormulaId(rawSym: string): string {
  const s = rawSym
    .trim()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/△|Δ/g, 'maj')
    .replace(/ø/g, 'm7b5')
    .replace(/°/g, 'dim')
    .replace(/\s+/g, '');

  if (s === '' || s.toLowerCase() === 'maj' || s === 'M') return 'maj';
  if (s === 'm' || s === '-' || s.toLowerCase() === 'min') return 'min';

  // よくある表記揺れの直接マッピング
  const exactMap: Record<string, string> = {
    '5': '5',
    dim: 'dim',
    dim7: 'dim7',
    aug: 'aug',
    '+': 'aug',
    sus4: 'sus4',
    sus: 'sus4',
    sus2: 'sus2',
    '7sus4': '7sus4',
    '7sus': '7sus4',
    '9sus4': '9sus4',
    '13sus4': '13sus4',
    '6': '6',
    m6: 'm6',
    '6/9': '6_9',
    '69': '6_9',
    'm6/9': 'm6_9',
    add9: 'add9',
    add2: 'add9',
    madd9: 'm_add9',
    'm(add9)': 'm_add9',
    add11: 'add11',
    'm(add11)': 'm_add11',
    '7': '7',
    dom7: '7',
    maj7: 'maj7',
    M7: 'maj7',
    m7: 'm7',
    min7: 'm7',
    '-7': 'm7',
    mM7: 'mMaj7',
    mmaj7: 'mMaj7',
    'm(maj7)': 'mMaj7',
    'm(M7)': 'mMaj7',
    m7b5: 'm7b5',
    'm7-5': 'm7b5',
    'm7(b5)': 'm7b5',
    '-7b5': 'm7b5',
    '7#5': 'aug7',
    '7(#5)': 'aug7',
    '7+5': 'aug7',
    aug7: 'aug7',
    '+7': 'aug7',
    'maj7#5': 'maj7_sharp5',
    'M7#5': 'maj7_sharp5',
    '7b5': '7b5',
    '7(b5)': '7b5',
    '9': '9',
    '7(9)': '9',
    maj9: 'maj9',
    M9: 'maj9',
    m9: 'm9',
    min9: 'm9',
    '-9': 'm9',
    '7b9': '7b9',
    '7(b9)': '7b9',
    '7-9': '7b9',
    '7#9': '7_sharp9',
    '7(#9)': '7_sharp9',
    '7+9': '7_sharp9',
    '11': '11',
    m11: 'm11',
    'maj7#11': 'maj7_sharp11',
    'maj7(#11)': 'maj7_sharp11',
    'M7#11': 'maj7_sharp11',
    'maj9#11': 'maj9_sharp11',
    '7#11': '7_sharp11',
    '7(#11)': '7_sharp11',
    '9#11': '9_sharp11',
    '13': '13',
    '7(13)': '13',
    maj13: 'maj13',
    M13: 'maj13',
    m13: 'm13',
    '7b13': '7b13',
    '7(b13)': '7b13',
    '7b9b13': '7b9b13',
    '7(b9,b13)': '7b9b13',
    '7b9#5': '7b9b13',
    '7#9b13': '7_sharp9_b13',
    '7(#9,b13)': '7_sharp9_b13',
    '7#9#5': '7_sharp9_b13',
    '7alt': '7alt_full',
    alt: '7alt_full',
  };

  if (exactMap[s]) return exactMap[s];
  const lower = s.toLowerCase();
  if (exactMap[lower]) return exactMap[lower];

  // CHORD_FORMULAS の symbol / aliases と照合
  const stripParens = (str: string) => str.replace(/[()]/g, '').toLowerCase();
  const normInput = stripParens(s);
  for (const f of CHORD_FORMULAS) {
    if (stripParens(f.symbol) === normInput) return f.id;
    if (f.aliases?.some((a) => stripParens(a) === normInput)) return f.id;
  }

  // フォールバック推論
  if (lower.startsWith('m') && !lower.startsWith('maj')) {
    if (lower.includes('b5') || lower.includes('-5')) return 'm7b5';
    if (lower.includes('11')) return 'm11';
    if (lower.includes('9')) return 'm9';
    if (lower.includes('7')) return 'm7';
    if (lower.includes('6')) return 'm6';
    return 'min';
  }
  if (lower.includes('maj') || s.startsWith('M')) {
    if (lower.includes('9')) return 'maj9';
    return 'maj7';
  }
  if (lower.includes('dim')) return lower.includes('7') ? 'dim7' : 'dim';
  if (lower.includes('sus4') || lower.includes('sus')) return lower.includes('7') ? '7sus4' : 'sus4';
  if (lower.includes('13')) return '13';
  if (lower.includes('9')) return '9';
  if (lower.includes('7')) return '7';
  return 'maj';
}

const MAJOR_ROMAN: Record<number, string> = {
  0: 'I',
  1: 'bII',
  2: 'II',
  3: 'bIII',
  4: 'III',
  5: 'IV',
  6: '#IV',
  7: 'V',
  8: 'bVI',
  9: 'VI',
  10: 'bVII',
  11: 'VII',
};

const MINOR_ROMAN: Record<number, string> = {
  0: 'I',
  1: 'bII',
  2: 'II',
  3: 'bIII',
  4: 'III',
  5: 'IV',
  6: '#IV',
  7: 'V',
  8: 'bVI',
  9: 'VI',
  10: 'bVII',
  11: 'VII',
};

export function formatDegreeForChord(
  rootPc: PitchClass,
  formula: ChordFormula,
  bassPc: PitchClass,
  keyRoot: PitchClass,
  keyMode: KeyMode
): string {
  const rootOff = mod12(rootPc - keyRoot);
  const bassOff = mod12(bassPc - keyRoot);
  const table = keyMode === 'major' ? MAJOR_ROMAN : MINOR_ROMAN;
  const baseRoman = `${table[rootOff]}${formula.symbol}`;
  if (bassPc !== rootPc) {
    return `${baseRoman}/${table[bassOff]}`;
  }
  return baseRoman;
}

export function classifyHarmonicFunction(
  rootOff: number,
  formula: ChordFormula,
  bassOff: number,
  keyMode: KeyMode
): { func: HarmonicFunction; label: string } {
  const isDom7 =
    formula.id === '7' ||
    formula.id === '9' ||
    formula.id === '13' ||
    formula.id === '7b9' ||
    formula.id === '7_sharp9' ||
    formula.id === '7b9b13' ||
    formula.id === '7_sharp9_b13' ||
    formula.id === '7alt_full' ||
    formula.id === 'aug7';
  const isMinor = formula.isMinorLike;

  if (keyMode === 'major') {
    // 分数ドミナント (IV/V, IIm7/V) はドミナント機能！
    if (bassOff === 7 && (rootOff === 5 || rootOff === 2)) {
      return { func: 'D', label: 'ドミナント (分数)' };
    }
    if (rootOff === 0) {
      if (isDom7) return { func: 'SecD', label: 'セカンダリーD (→IV)' };
      return { func: 'T', label: 'トニック' };
    }
    if (rootOff === 9) {
      if (isDom7) return { func: 'SecD', label: 'セカンダリーD (→IIm)' };
      return { func: 'T', label: 'トニック代理' };
    }
    if (rootOff === 4) {
      if (isDom7 || !isMinor) return { func: 'SecD', label: 'セカンダリーD (→VIm)' };
      return { func: 'T', label: 'トニック代理' };
    }
    if (rootOff === 5) {
      if (isMinor) return { func: 'SDm', label: 'サブドミナントマイナー' };
      return { func: 'SD', label: 'サブドミナント' };
    }
    if (rootOff === 2) {
      if (isDom7 || !isMinor) return { func: 'SecD', label: 'セカンダリーD (→V)' };
      if (formula.id === 'm7b5' || formula.id === 'dim') {
        return { func: 'SDm', label: 'サブドミナントマイナー' };
      }
      return { func: 'SD', label: 'サブドミナント代理' };
    }
    if (rootOff === 7) {
      if (isMinor) return { func: 'Pass', label: '借用 (Vm→I7)' };
      return { func: 'D', label: 'ドミナント' };
    }
    if (rootOff === 8 || rootOff === 10) {
      return { func: 'SDm', label: 'サブドミナントマイナー' };
    }
    if (rootOff === 11) {
      return { func: 'D', label: 'ドミナント代理' };
    }
    if (rootOff === 1 && isDom7) {
      return { func: 'D', label: '裏コード (SubV7)' };
    }
    return { func: 'Pass', label: '経過・借用和音' };
  }

  // Minor Key
  if (bassOff === 7 && (rootOff === 5 || rootOff === 2)) {
    return { func: 'D', label: 'ドミナント (分数)' };
  }
  if (rootOff === 0 || rootOff === 3) return { func: 'T', label: 'トニック' };
  if (rootOff === 5 || rootOff === 2 || rootOff === 8) {
    return { func: 'SD', label: 'サブドミナント' };
  }
  if (rootOff === 7 || rootOff === 10 || rootOff === 11) {
    return { func: 'D', label: 'ドミナント' };
  }
  return { func: 'Pass', label: '経過・借用和音' };
}

export function createParsedChord(
  rootPc: PitchClass,
  formulaId: string,
  bassPc: PitchClass | null,
  keyRoot: PitchClass,
  keyMode: KeyMode,
  accidentalMode: AccidentalMode = 'auto',
  slashStyle: SlashStyle = 'slash',
  beats = 4,
  idSuffix = ''
): ParsedChord {
  const formula = FORMULA_MAP.get(formulaId) ?? CHORD_FORMULAS[0];
  const actualBass = bassPc !== null ? bassPc : rootPc;
  const isSlash = actualBass !== rootPc;
  const rootOff = mod12(rootPc - keyRoot);
  const bassOff = mod12(actualBass - keyRoot);
  const keyFlat = preferFlatForRoot(keyRoot, keyMode === 'minor');
  // bII(1), bIII(3), bVI(8), bVII(10) は調性上フラット表記 (Db, Eb, Ab, Bb) が自然
  const preferFlatForThisChord =
    keyFlat || rootOff === 1 || rootOff === 3 || rootOff === 8 || rootOff === 10;

  const rootName =
    accidentalMode === 'auto'
      ? formatPitchClass(rootPc, 'auto', preferFlatForThisChord)
      : formatRootName(rootPc, accidentalMode, formula.isMinorLike);

  let displayName = `${rootName}${formula.symbol}`;
  if (isSlash) {
    const preferFlatBass =
      preferFlatForThisChord ||
      bassOff === 1 ||
      bassOff === 3 ||
      bassOff === 8 ||
      bassOff === 10;
    const bassName = formatPitchClass(actualBass, accidentalMode, preferFlatBass);
    displayName =
      slashStyle === 'on' ? `${displayName} on ${bassName}` : `${displayName}/${bassName}`;
  }

  const degreeLabel = formatDegreeForChord(rootPc, formula, actualBass, keyRoot, keyMode);
  const fn = classifyHarmonicFunction(rootOff, formula, bassOff, keyMode);

  return {
    id: `${rootPc}_${formula.id}_${actualBass}_${idSuffix || Math.random().toString(36).slice(2, 6)}`,
    rawText: displayName,
    rootPc,
    bassPc: actualBass,
    formulaId: formula.id,
    formula,
    isSlash,
    rootOffsetInKey: rootOff,
    bassOffsetInKey: bassOff,
    degreeLabel,
    func: fn.func,
    funcLabel: fn.label,
    displayName,
    beats,
  };
}

/**
 * 自由入力テキスト (例: "C - G/B - Am7 - Fmaj7" や "Fmaj7 Em7 Dm7/G") をパースする
 */
export function parseChordProgressionText(
  text: string,
  keyRoot: PitchClass,
  keyMode: KeyMode,
  accidentalMode: AccidentalMode = 'auto',
  slashStyle: SlashStyle = 'slash'
): { chords: ParsedChord[]; invalidTokens: string[] } {
  // "C on E" を "C/E" に正規化してから分割
  const normalized = text
    .replace(/\s+on\s+/gi, '/')
    .replace(/[→⇒>|,、。・\n\t]+/g, ' ')
    .replace(/\s+-\s+/g, ' ');

  const tokens = normalized
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const chords: ParsedChord[] = [];
  const invalidTokens: string[] = [];

  tokens.forEach((raw, idx) => {
    // ベース音分離 (ただし 6/9 は分数コードではなくコード記号!)
    let mainPart = raw;
    let bassPart: string | null = null;

    const slashMatch = raw.match(/^(.+?)\/([A-Ga-g][#b♯♭]?)$/);
    if (slashMatch) {
      mainPart = slashMatch[1];
      bassPart = slashMatch[2];
    }

    const rootMatch = mainPart.match(/^([A-Ga-g][#b♯♭]?)(.*)$/);
    if (!rootMatch) {
      invalidTokens.push(raw);
      return;
    }

    const rootPc = parsePitchToken(rootMatch[1]);
    if (rootPc === null) {
      invalidTokens.push(raw);
      return;
    }

    let bassPc: PitchClass | null = null;
    if (bassPart) {
      bassPc = parsePitchToken(bassPart);
      if (bassPc === null) {
        invalidTokens.push(raw);
        return;
      }
    }

    const formulaId = normalizeSymbolToFormulaId(rootMatch[2]);
    chords.push(
      createParsedChord(
        rootPc,
        formulaId,
        bassPc,
        keyRoot,
        keyMode,
        accidentalMode,
        slashStyle,
        4,
        String(idx)
      )
    );
  });

  return { chords, invalidTokens };
}
