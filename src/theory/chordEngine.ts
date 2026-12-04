import { CHORD_FORMULAS, ChordFormula, FORMULA_MAP } from './chordFormulas';
import {
  AccidentalMode,
  DEFAULT_INTERVAL_NAMES,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  formatRootName,
  mod12,
  preferFlatForRoot,
} from './musicData';

export type ChordMatchKind = 'root' | 'inversion' | 'hybrid' | 'rootless' | 'dynamic';

export interface ActiveStringNote {
  /** 0 = 6弦 (低音側) ... 5 = 1弦 (高音側) */
  stringIndex: number;
  /** 相対フレット番号 (0 = 開放 / カポ位置, 1..24 = 押弦) */
  fret: number;
  /** 実際のMIDIノート番号 (カポ加算済み) */
  midi: number;
  /** ピッチクラス (0..11) */
  pc: PitchClass;
}

export interface ChordMatch {
  id: string;
  rootPc: PitchClass;
  bassPc: PitchClass;
  formula: ChordFormula;
  kind: ChordMatchKind;
  isSlash: boolean;
  /** 省略されたインターバル (例: [7] = 5th省略) */
  omittedIntervals: number[];
  /** ルート基準でコード定義外だった追加インターバル（主にhybrid時のベース音やdynamic時） */
  extraIntervals: number[];
  /** ランキングスコア */
  score: number;
  /** ユーザー向けの分類バッジ文字列 */
  tag: string;
  /** 動的フォールバック時のカスタム記号 */
  customSymbol?: string;
}

export interface NoteRoleInfo {
  /** コードルートからの半音距離 (0..11) */
  semitonesFromRoot: number;
  /** 音楽理論に沿った度数ラベル (R, 3, b3, 5, b7, M7, 9, #11, 13...) */
  degreeLabel: string;
  /** ルート音か */
  isRoot: boolean;
  /** 最低音（ベース音）として鳴っているか */
  isBassNote: boolean;
  /** コード構成音か (hybridのベース音は別扱いフラグあり) */
  isChordTone: boolean;
  /** ベース音のみのハイブリッド構成か */
  isHybridBassOnly: boolean;
  /** カラー分類 */
  roleColor: 'root' | 'bass' | 'third' | 'fifth' | 'seventh' | 'tension' | 'outside';
}

export function getActiveNotes(
  frets: (number | null)[],
  tuningStrings: readonly number[],
  capo = 0
): ActiveStringNote[] {
  const notes: ActiveStringNote[] = [];
  for (let i = 0; i < frets.length; i++) {
    const f = frets[i];
    if (f === null || f < 0) continue;
    const baseMidi = tuningStrings[i] ?? 40;
    const midi = baseMidi + capo + f;
    notes.push({
      stringIndex: i,
      fret: f,
      midi,
      pc: mod12(midi),
    });
  }
  return notes;
}

export function formatChordName(
  match: ChordMatch,
  accidentalMode: AccidentalMode = 'auto',
  slashStyle: SlashStyle = 'slash'
): string {
  const rootName = formatRootName(match.rootPc, accidentalMode, match.formula.isMinorLike);
  const symbol = match.customSymbol ?? match.formula.symbol;
  const baseName = `${rootName}${symbol}`;

  if (match.kind === 'rootless') {
    return `${baseName} (no root)`;
  }

  if (match.isSlash && match.bassPc !== match.rootPc) {
    const useFlat = preferFlatForRoot(match.rootPc, match.formula.isMinorLike);
    const bassName = formatPitchClass(match.bassPc, accidentalMode, useFlat);
    return slashStyle === 'on' ? `${baseName} on ${bassName}` : `${baseName}/${bassName}`;
  }

  return baseName;
}

export function getChordTonePcs(match: ChordMatch): Set<PitchClass> {
  const pcs = new Set<PitchClass>();
  pcs.add(match.rootPc);
  for (const iv of match.formula.required) {
    pcs.add(mod12(match.rootPc + iv));
  }
  for (const iv of match.formula.optional) {
    pcs.add(mod12(match.rootPc + iv));
  }
  if (match.isSlash) {
    pcs.add(match.bassPc);
  }
  return pcs;
}

export function getNoteRoleForChord(
  pc: PitchClass,
  match: ChordMatch | null,
  isLowestSoundingNote = false
): NoteRoleInfo {
  if (!match) {
    return {
      semitonesFromRoot: 0,
      degreeLabel: isLowestSoundingNote ? 'Bass' : '•',
      isRoot: false,
      isBassNote: isLowestSoundingNote,
      isChordTone: false,
      isHybridBassOnly: false,
      roleColor: isLowestSoundingNote ? 'bass' : 'outside',
    };
  }

  const semi = mod12(pc - match.rootPc);
  const formulaLabel = match.formula.intervalLabels[semi];
  const isRoot = semi === 0;
  const isInFormula = isRoot || formulaLabel !== undefined;
  const isHybridBassOnly = match.kind === 'hybrid' && pc === match.bassPc && !isInFormula;

  const degreeLabel = isHybridBassOnly
    ? 'Bass'
    : formulaLabel ?? DEFAULT_INTERVAL_NAMES[semi] ?? `${semi}`;

  let roleColor: NoteRoleInfo['roleColor'] = 'outside';
  if (isHybridBassOnly) {
    roleColor = 'bass';
  } else if (isRoot) {
    roleColor = 'root';
  } else if (isLowestSoundingNote && match.isSlash) {
    roleColor = 'bass';
  } else if (semi === 3 || semi === 4) {
    // 7#9 のときは 3 はテンション
    roleColor = degreeLabel === '#9' ? 'tension' : 'third';
  } else if (semi === 7 || degreeLabel === 'b5' || degreeLabel === '#5') {
    roleColor = 'fifth';
  } else if (semi === 10 || semi === 11 || degreeLabel === 'bb7') {
    roleColor = 'seventh';
  } else if (isInFormula) {
    roleColor = 'tension';
  }

  return {
    semitonesFromRoot: semi,
    degreeLabel,
    isRoot,
    isBassNote: isLowestSoundingNote,
    isChordTone: isInFormula || isHybridBassOnly,
    isHybridBassOnly,
    roleColor,
  };
}

function matchFormulaAgainstIntervals(
  intervalsWithoutRoot: Set<number>,
  formula: ChordFormula
): { matched: boolean; omitted: number[] } {
  // 必須インターバルがすべて含まれているか
  for (const req of formula.required) {
    if (!intervalsWithoutRoot.has(req)) {
      return { matched: false, omitted: [] };
    }
  }
  // 押さえた音がすべて required ∪ optional に収まっているか
  const allowed = new Set<number>([...formula.required, ...formula.optional]);
  for (const iv of intervalsWithoutRoot) {
    if (!allowed.has(iv)) {
      return { matched: false, omitted: [] };
    }
  }
  // 省略された optional を記録
  const omitted = formula.optional.filter((opt) => !intervalsWithoutRoot.has(opt));
  return { matched: true, omitted };
}

function buildDynamicFallback(
  bassPc: PitchClass,
  allPcs: Set<PitchClass>
): ChordMatch {
  const intervals = Array.from(allPcs)
    .map((pc) => mod12(pc - bassPc))
    .filter((iv) => iv !== 0)
    .sort((a, b) => a - b);

  const hasM3 = intervals.includes(4);
  const hasm3 = intervals.includes(3);
  const hasP5 = intervals.includes(7);
  const hasb5 = intervals.includes(6);
  const hass5 = intervals.includes(8);
  const hasb7 = intervals.includes(10);
  const hasM7 = intervals.includes(11);
  const has9 = intervals.includes(2);
  const hasb9 = intervals.includes(1);
  const has11 = intervals.includes(5);
  const has13 = intervals.includes(9);

  let core = '';
  const labels: Record<number, string> = { 0: 'R' };
  const extras: string[] = [];

  if (hasM3) {
    labels[4] = '3';
    if (hasM7) {
      core = 'maj7';
      labels[11] = 'M7';
    } else if (hasb7) {
      core = '7';
      labels[10] = 'b7';
    }
    if (hasm3) {
      extras.push('#9');
      labels[3] = '#9';
    }
  } else if (hasm3) {
    labels[3] = 'b3';
    if (hasM7) {
      core = 'm(maj7)';
      labels[11] = 'M7';
    } else if (hasb7) {
      core = 'm7';
      labels[10] = 'b7';
    } else {
      core = 'm';
    }
  } else if (has11 && !hasM3 && !hasm3) {
    labels[5] = '4';
    if (hasb7) {
      core = '7sus4';
      labels[10] = 'b7';
    } else if (hasM7) {
      core = 'maj7sus4';
      labels[11] = 'M7';
    } else {
      core = 'sus4';
    }
  } else if (has9 && !hasM3 && !hasm3) {
    labels[2] = '2';
    core = hasb7 ? '7sus2' : 'sus2';
    if (hasb7) labels[10] = 'b7';
  } else if (hasb7) {
    core = '7(no3)';
    labels[10] = 'b7';
  } else if (hasM7) {
    core = 'maj7(no3)';
    labels[11] = 'M7';
  }

  if (hasP5) labels[7] = '5';
  if (hasb9) {
    extras.push('b9');
    labels[1] = 'b9';
  }
  if (has9 && labels[2] !== '2') {
    extras.push(hasb7 || hasM7 ? '9' : 'add9');
    labels[2] = '9';
  }
  if (has11 && labels[5] !== '4') {
    extras.push(hasb7 || hasM7 ? '11' : 'add11');
    labels[5] = '11';
  }
  if (hasb5) {
    if (hasP5 || hasM7 || hasb7) {
      extras.push('#11');
      labels[6] = '#11';
    } else {
      extras.push('b5');
      labels[6] = 'b5';
    }
  }
  if (hass5) {
    if (hasP5) {
      extras.push('b13');
      labels[8] = 'b13';
    } else {
      extras.push('#5');
      labels[8] = '#5';
    }
  }
  if (has13) {
    extras.push(hasb7 || hasM7 ? '13' : '6');
    labels[9] = hasb7 || hasM7 ? '13' : '6';
  }

  const customSymbol = extras.length > 0 ? `${core}(${extras.join(',')})` : core || '(cluster)';
  const dynamicFormula: ChordFormula = {
    id: `dynamic_${intervals.join('_')}`,
    symbol: customSymbol,
    displayName: 'カスタム解析コード',
    category: 'altered',
    required: intervals,
    optional: [],
    intervalLabels: labels,
    priority: 30,
    isMinorLike: hasm3 && !hasM3,
    description: '押さえた全構成音の度数から自動生成されたコード表記です',
  };

  return {
    id: `dyn_${bassPc}_${intervals.join('_')}`,
    rootPc: bassPc,
    bassPc,
    formula: dynamicFormula,
    kind: 'dynamic',
    isSlash: false,
    omittedIntervals: !hasP5 && !hasb5 && !hass5 ? [7] : [],
    extraIntervals: [],
    score: 25,
    tag: '構成音解析',
    customSymbol,
  };
}

/**
 * 指板上の鳴っている音から、分数コード・転回形・ハイブリッド・5th省略を含めて
 * 網羅的にコード候補を解析し、スコア順に返す
 */
export function analyzeChord(activeNotes: ActiveStringNote[]): ChordMatch[] {
  if (activeNotes.length === 0) return [];

  // 最低音（Bass）を特定
  let lowestNote = activeNotes[0];
  for (const n of activeNotes) {
    if (n.midi < lowestNote.midi) lowestNote = n;
  }
  const bassPc = lowestNote.pc;

  // ユニークなピッチクラス集合
  const allPcs = new Set<PitchClass>(activeNotes.map((n) => n.pc));

  // 単音のみ
  if (allPcs.size === 1) {
    const singleFormula: ChordFormula = {
      id: 'single',
      symbol: ' (単音)',
      displayName: '単音 / ユニゾン',
      category: 'basic',
      required: [],
      optional: [],
      intervalLabels: { 0: 'R' },
      priority: 50,
      isMinorLike: false,
      description: '1種類の音（またはオクターブ重ね）のみ鳴っています',
    };
    return [
      {
        id: `single_${bassPc}`,
        rootPc: bassPc,
        bassPc,
        formula: singleFormula,
        kind: 'root',
        isSlash: false,
        omittedIntervals: [],
        extraIntervals: [],
        score: 50,
        tag: '単音',
      },
    ];
  }

  // 上声部（最低音になっている弦以外の音）のピッチクラス集合
  const upperNotes = activeNotes.filter((n) => n !== lowestNote);
  const upperPcs = new Set<PitchClass>(upperNotes.map((n) => n.pc));

  const candidates = new Map<string, ChordMatch>();

  const registerCandidate = (match: ChordMatch) => {
    const key = `${match.rootPc}_${match.formula.id}_${match.bassPc}_${match.kind === 'rootless' ? 'rl' : 'std'}`;
    const existing = candidates.get(key);
    if (!existing || match.score > existing.score) {
      candidates.set(key, match);
    }
  };

  // ---------------------------------------------------
  // 1. ルート位置コード (Root == Bass)
  // ---------------------------------------------------
  {
    const intervals = new Set<number>();
    for (const pc of allPcs) {
      const iv = mod12(pc - bassPc);
      if (iv !== 0) intervals.add(iv);
    }

    for (const formula of CHORD_FORMULAS) {
      const res = matchFormulaAgainstIntervals(intervals, formula);
      if (!res.matched) continue;

      let score = formula.priority + 28;
      if (res.omitted.length === 0) {
        score += 3;
      } else {
        for (const om of res.omitted) {
          score -= om === 7 ? 2 : 1.5;
        }
      }

      registerCandidate({
        id: `root_${bassPc}_${formula.id}`,
        rootPc: bassPc,
        bassPc,
        formula,
        kind: 'root',
        isSlash: false,
        omittedIntervals: res.omitted,
        extraIntervals: [],
        score,
        tag: res.omitted.includes(7) ? 'ルート位置 (5th省略)' : 'ルート位置',
      });
    }
  }

  // ---------------------------------------------------
  // 2. 分数コード：転回形 (Inversion: Root ∈ allPcs, Root != Bass)
  // ---------------------------------------------------
  if (allPcs.size >= 3) {
    for (const candidateRoot of allPcs) {
      if (candidateRoot === bassPc) continue;

      const intervals = new Set<number>();
      for (const pc of allPcs) {
        const iv = mod12(pc - candidateRoot);
        if (iv !== 0) intervals.add(iv);
      }

      const bassInterval = mod12(bassPc - candidateRoot);

      for (const formula of CHORD_FORMULAS) {
        // パワーコードやomit5の転回形はノイズになりやすいので除外
        if (formula.id === '5' || formula.id === 'maj_no5' || formula.id === 'min_no5') continue;

        const res = matchFormulaAgainstIntervals(intervals, formula);
        if (!res.matched) continue;

        let bassBonus = 6;
        if (bassInterval === 3 || bassInterval === 4) {
          bassBonus = 20; // 第1転回形 (3rd bass)
        } else if (bassInterval === 7) {
          bassBonus = 18; // 第2転回形 (5th bass)
        } else if (bassInterval === 10 || bassInterval === 11) {
          bassBonus = 17; // 第3転回形 (7th bass)
        } else if (bassInterval === 9 || bassInterval === 6 || bassInterval === 2 || bassInterval === 5) {
          bassBonus = 11;
        }

        let score = formula.priority + bassBonus;
        if (res.omitted.length === 0) {
          score += 2;
        } else {
          for (const om of res.omitted) {
            score -= om === 7 ? 2.5 : 2;
          }
        }

        const bassDeg = formula.intervalLabels[bassInterval] ?? DEFAULT_INTERVAL_NAMES[bassInterval];
        registerCandidate({
          id: `inv_${candidateRoot}_${formula.id}_${bassPc}`,
          rootPc: candidateRoot,
          bassPc,
          formula,
          kind: 'inversion',
          isSlash: true,
          omittedIntervals: res.omitted,
          extraIntervals: [],
          score,
          tag: `転回形 (${bassDeg}ベース)`,
        });
      }
    }
  }

  // ---------------------------------------------------
  // 3. 分数コード：ハイブリッド / アッパーストラクチャー
  //    最低音を除いた上声部(upperPcs)が綺麗なコードを構成するケース
  //    例: F/G, Dm7/G, Fmaj7/G, C/D, D/C, G/A, Bm/C, F#/E
  // ---------------------------------------------------
  if (upperPcs.size >= 3) {
    for (const upperRoot of upperPcs) {
      if (upperRoot === bassPc) continue;

      const upperIntervals = new Set<number>();
      for (const pc of upperPcs) {
        const iv = mod12(pc - upperRoot);
        if (iv !== 0) upperIntervals.add(iv);
      }

      for (const formula of CHORD_FORMULAS) {
        if (!formula.goodUpperStructure) continue;

        const res = matchFormulaAgainstIntervals(upperIntervals, formula);
        if (!res.matched) continue;

        // もし bassPc がすでに上声部コードの純粋な構成音なら、モード2（転回形）で扱われているので重複回避
        const bassSemiFromUpperRoot = mod12(bassPc - upperRoot);
        const formulaAllIntervals = new Set<number>([0, ...formula.required, ...formula.optional]);
        if (formulaAllIntervals.has(bassSemiFromUpperRoot)) {
          continue;
        }

        let upperBonus = 15;
        if (formula.id === 'maj' || formula.id === 'min') {
          upperBonus = 20; // 例: F/G, C/D, D/C, Bm/C, G/A は超定番！
        } else if (formula.id === 'm7' || formula.id === 'maj7' || formula.id === '7') {
          upperBonus = 18; // 例: Dm7/G, Fmaj7/G, Em7/A
        } else if (formula.id === 'dim' || formula.id === 'aug' || formula.id === 'sus4' || formula.id === 'add9') {
          upperBonus = 13;
        }

        // 上声部の最低音がルートだとさらに上声部トライアドとして聞こえやすい
        const upperLowest = upperNotes.reduce((a, b) => (a.midi < b.midi ? a : b));
        const upperRootInUpperBassBonus = upperLowest.pc === upperRoot ? 2 : 0;

        let score = formula.priority + upperBonus + upperRootInUpperBassBonus;
        for (const om of res.omitted) {
          score -= om === 7 ? 3 : 2;
        }

        registerCandidate({
          id: `hyb_${upperRoot}_${formula.id}_${bassPc}`,
          rootPc: upperRoot,
          bassPc,
          formula,
          kind: 'hybrid',
          isSlash: true,
          omittedIntervals: res.omitted,
          extraIntervals: [bassSemiFromUpperRoot],
          score,
          tag: '分数コード (ハイブリッド)',
        });
      }
    }
  }

  // ---------------------------------------------------
  // 4. ルート省略ボイシング（ジャズ・別解として低優先で添える）
  // ---------------------------------------------------
  if (allPcs.size >= 3 && allPcs.size <= 5) {
    const rootlessFormulaIds = ['maj9', 'm9', '9', '13', '7b9', '7_sharp9', 'm11', 'maj7', 'm7', '7'];
    const rootlessCandidates: ChordMatch[] = [];

    for (let r = 0; r < 12; r++) {
      const virtualRoot = r as PitchClass;
      if (allPcs.has(virtualRoot)) continue;

      const intervals = new Set<number>();
      for (const pc of allPcs) {
        intervals.add(mod12(pc - virtualRoot));
      }

      for (const fid of rootlessFormulaIds) {
        const formula = FORMULA_MAP.get(fid);
        if (!formula) continue;
        // ルート省略時は最低でも3音以上（例: 3, 5, 7 や 3, 7, 9）が必要
        const res = matchFormulaAgainstIntervals(intervals, formula);
        if (!res.matched) continue;
        // 3rd と 7th を両方含むボイシングのみルートレスとして価値が高い
        const has3 = intervals.has(3) || intervals.has(4);
        const has7 = intervals.has(10) || intervals.has(11);
        if (!has3 || !has7) continue;

        const score = Math.min(72, formula.priority * 0.65 + (res.omitted.length === 0 ? 4 : 0));
        rootlessCandidates.push({
          id: `rl_${virtualRoot}_${formula.id}`,
          rootPc: virtualRoot,
          bassPc,
          formula,
          kind: 'rootless',
          isSlash: false,
          omittedIntervals: [0, ...res.omitted],
          extraIntervals: [],
          score,
          tag: 'ルート省略 (ジャズ別解)',
        });
      }
    }

    rootlessCandidates.sort((a, b) => b.score - a.score);
    for (const rc of rootlessCandidates.slice(0, 2)) {
      registerCandidate(rc);
    }
  }

  const sorted = Array.from(candidates.values()).sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.01) return b.score - a.score;
    // 同点ならルート位置 > ハイブリッド > 転回形 > ルート省略
    const kindOrder: Record<ChordMatchKind, number> = {
      root: 4,
      hybrid: 3,
      inversion: 2,
      rootless: 1,
      dynamic: 0,
    };
    return kindOrder[b.kind] - kindOrder[a.kind];
  });

  // 1件もマッチしなければ動的フォールバックを生成
  if (sorted.length === 0) {
    sorted.push(buildDynamicFallback(bassPc, allPcs));
  }

  return sorted.slice(0, 12);
}
