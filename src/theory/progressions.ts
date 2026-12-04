import { FORMULA_MAP } from './chordFormulas';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  formatRootName,
  mod12,
  preferFlatForRoot,
} from './musicData';

export interface ProgressionStep {
  /** ディグリー表記 (例: IVmaj7, V/VII, IIIm7, VIm7, IV/V) */
  degree: string;
  /** キーのトニック(0)からのルート半音差 (0..11) */
  rootOffset: number;
  /** chordFormulas.ts の formulaId */
  formulaId: string;
  /** 分数コードの場合、キーのトニック(0)からのベース半音差 (0..11) */
  bassOffset?: number;
  /** 拍数 (標準4拍、ハーフチェンジは2拍) */
  beats: number;
}

export interface ChordProgressionPreset {
  id: string;
  name: string;
  category: 'jpop' | 'citypop' | 'rock' | 'jazz' | 'slash';
  categoryLabel: string;
  description: string;
  steps: ProgressionStep[];
}

export interface ResolvedProgressionStep {
  step: ProgressionStep;
  rootPc: PitchClass;
  bassPc: PitchClass | null;
  chordName: string;
  formulaId: string;
}

export const PROGRESSION_PRESETS: ChordProgressionPreset[] = [
  {
    id: 'oudo',
    name: '王道進行 (IV - V - IIIm - VIm)',
    category: 'jpop',
    categoryLabel: 'J-POP定番',
    description: 'J-POP・アニソンで最も愛される感動的でエモーショナルな王道パターン',
    steps: [
      { degree: 'IV', rootOffset: 5, formulaId: 'maj', beats: 4 },
      { degree: 'V', rootOffset: 7, formulaId: 'maj', beats: 4 },
      { degree: 'IIIm', rootOffset: 4, formulaId: 'min', beats: 4 },
      { degree: 'VIm', rootOffset: 9, formulaId: 'min', beats: 4 },
    ],
  },
  {
    id: 'oudo-7th-slash',
    name: '王道進行・おしゃれ分数版',
    category: 'slash',
    categoryLabel: '分数アレンジ',
    description: '王道進行にmaj7と分数ドミナント(V/IV・IV/V)を加えた都会的な響き',
    steps: [
      { degree: 'IVmaj7', rootOffset: 5, formulaId: 'maj7', beats: 4 },
      { degree: 'V/IV', rootOffset: 7, formulaId: 'maj', bassOffset: 5, beats: 4 },
      { degree: 'IIIm7', rootOffset: 4, formulaId: 'm7', beats: 4 },
      { degree: 'VIm7', rootOffset: 9, formulaId: 'm7', beats: 4 },
      { degree: 'IIm7', rootOffset: 2, formulaId: 'm7', beats: 4 },
      { degree: 'IV/V', rootOffset: 5, formulaId: 'maj', bassOffset: 7, beats: 4 },
      { degree: 'Imaj7', rootOffset: 0, formulaId: 'maj7', beats: 8 },
    ],
  },
  {
    id: 'marusa',
    name: '丸サ進行 (Just the Two of Us)',
    category: 'citypop',
    categoryLabel: 'シティポップ',
    description: '都会的でグルーヴィー。ボカロ・ネオソウル・シティポップの超定番',
    steps: [
      { degree: 'IVmaj7', rootOffset: 5, formulaId: 'maj7', beats: 4 },
      { degree: 'III7', rootOffset: 4, formulaId: '7', beats: 4 },
      { degree: 'VIm7', rootOffset: 9, formulaId: 'm7', beats: 4 },
      { degree: 'Vm7', rootOffset: 7, formulaId: 'm7', beats: 2 },
      { degree: 'I7', rootOffset: 0, formulaId: '7', beats: 2 },
    ],
  },
  {
    id: 'canon-slash',
    name: 'カノン進行（ベース下降分数入り）',
    category: 'slash',
    categoryLabel: '分数定番',
    description: 'ベース音がスケールに沿って滑らかに下降する永遠の名曲コード進行',
    steps: [
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
      { degree: 'V/VII', rootOffset: 7, formulaId: 'maj', bassOffset: 11, beats: 4 },
      { degree: 'VIm', rootOffset: 9, formulaId: 'min', beats: 4 },
      { degree: 'IIIm/V', rootOffset: 4, formulaId: 'min', bassOffset: 7, beats: 4 },
      { degree: 'IV', rootOffset: 5, formulaId: 'maj', beats: 4 },
      { degree: 'I/III', rootOffset: 0, formulaId: 'maj', bassOffset: 4, beats: 4 },
      { degree: 'IIm7', rootOffset: 2, formulaId: 'm7', beats: 4 },
      { degree: 'IV/V', rootOffset: 5, formulaId: 'maj', bassOffset: 7, beats: 4 },
    ],
  },
  {
    id: 'komuro',
    name: '小室進行 (VIm - IV - V - I)',
    category: 'jpop',
    categoryLabel: 'J-POP定番',
    description: '90年代J-POP〜現代アニソンまで疾走感と切なさを生む鉄板進行',
    steps: [
      { degree: 'VIm', rootOffset: 9, formulaId: 'min', beats: 4 },
      { degree: 'IV', rootOffset: 5, formulaId: 'maj', beats: 4 },
      { degree: 'V', rootOffset: 7, formulaId: 'maj', beats: 4 },
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
    ],
  },
  {
    id: 'pop-4chord',
    name: '洋楽・ポップス4コード (I - V - VIm - IV)',
    category: 'rock',
    categoryLabel: 'ポップス/ロック',
    description: '世界中のヒット曲で使われる明るく開放的な王道4コード進行',
    steps: [
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
      { degree: 'V', rootOffset: 7, formulaId: 'maj', beats: 4 },
      { degree: 'VIm', rootOffset: 9, formulaId: 'min', beats: 4 },
      { degree: 'IV', rootOffset: 5, formulaId: 'maj', beats: 4 },
    ],
  },
  {
    id: 'bass-walkdown',
    name: 'J-POP ベース下降クリシェ進行',
    category: 'slash',
    categoryLabel: '分数定番',
    description: 'I → V/VII → VIm7 → VIm7/V とベースが1音ずつ降りる名バラード進行',
    steps: [
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
      { degree: 'V/VII', rootOffset: 7, formulaId: 'maj', bassOffset: 11, beats: 4 },
      { degree: 'VIm7', rootOffset: 9, formulaId: 'm7', beats: 4 },
      { degree: 'VIm7/V', rootOffset: 9, formulaId: 'm7', bassOffset: 7, beats: 4 },
      { degree: 'IVmaj7', rootOffset: 5, formulaId: 'maj7', beats: 4 },
      { degree: 'I/III', rootOffset: 0, formulaId: 'maj', bassOffset: 4, beats: 4 },
      { degree: 'IIm7/V', rootOffset: 2, formulaId: 'm7', bassOffset: 7, beats: 4 },
      { degree: 'Iadd9', rootOffset: 0, formulaId: 'add9', beats: 4 },
    ],
  },
  {
    id: 'subdominant-minor',
    name: '切ないサブドミナントマイナー (IV → IVm)',
    category: 'jpop',
    categoryLabel: 'エモ・バラード',
    description: 'IVからIVm6へ切なく変化し、Iへドラマチックに着地する泣き進行',
    steps: [
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
      { degree: 'Imaj7', rootOffset: 0, formulaId: 'maj7', beats: 4 },
      { degree: 'IVmaj7', rootOffset: 5, formulaId: 'maj7', beats: 4 },
      { degree: 'IVm6', rootOffset: 5, formulaId: 'm6', beats: 4 },
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
    ],
  },
  {
    id: 'citypop-night',
    name: 'シティポップ IIIm - IIm - IVmaj7/V',
    category: 'citypop',
    categoryLabel: 'シティポップ',
    description: '7th・9th・分数ドミナントが織りなす爽やかで都会的なループ',
    steps: [
      { degree: 'IVmaj7', rootOffset: 5, formulaId: 'maj7', beats: 4 },
      { degree: 'IIIm7', rootOffset: 4, formulaId: 'm7', beats: 4 },
      { degree: 'IIm9', rootOffset: 2, formulaId: 'm9', beats: 4 },
      { degree: 'IVmaj7/V', rootOffset: 5, formulaId: 'maj7', bassOffset: 7, beats: 4 },
      { degree: 'Imaj9', rootOffset: 0, formulaId: 'maj9', beats: 4 },
    ],
  },
  {
    id: 'jazz-251',
    name: 'ジャズ ツーファイブワン (II-V-I-VI)',
    category: 'jazz',
    categoryLabel: 'ジャズ',
    description: 'IIm9 → V13 → Imaj9 → VI7(b9,b13) の洗練されたテンション循環',
    steps: [
      { degree: 'IIm9', rootOffset: 2, formulaId: 'm9', beats: 4 },
      { degree: 'V13', rootOffset: 7, formulaId: '13', beats: 4 },
      { degree: 'Imaj9', rootOffset: 0, formulaId: 'maj9', beats: 4 },
      { degree: 'VI7(b9,b13)', rootOffset: 9, formulaId: '7b9b13', beats: 4 },
    ],
  },
  {
    id: 'turnaround',
    name: '循環コード (I - VIm - IIm - V)',
    category: 'jpop',
    categoryLabel: 'スタンダード',
    description: 'オールディーズからポップス・ジャズまで使える王道の循環進行',
    steps: [
      { degree: 'Imaj7', rootOffset: 0, formulaId: 'maj7', beats: 4 },
      { degree: 'VIm7', rootOffset: 9, formulaId: 'm7', beats: 4 },
      { degree: 'IIm7', rootOffset: 2, formulaId: 'm7', beats: 4 },
      { degree: 'V7', rootOffset: 7, formulaId: '7', beats: 4 },
    ],
  },
  {
    id: 'rock-b7',
    name: 'ロック定番 bVII 進行 (I - bVII - IV - I)',
    category: 'rock',
    categoryLabel: 'ロック',
    description: 'ミクソリディアン由来の力強く抜けの良いロック＆ギター定番進行',
    steps: [
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
      { degree: 'bVII', rootOffset: 10, formulaId: 'maj', beats: 4 },
      { degree: 'IV', rootOffset: 5, formulaId: 'maj', beats: 4 },
      { degree: 'I', rootOffset: 0, formulaId: 'maj', beats: 4 },
    ],
  },
];

export function resolveProgressionSteps(
  keyRoot: PitchClass,
  steps: ProgressionStep[],
  accidentalMode: AccidentalMode,
  slashStyle: SlashStyle
): ResolvedProgressionStep[] {
  const keyPrefersFlat = preferFlatForRoot(keyRoot, false);

  return steps.map((step) => {
    const rootPc = mod12(keyRoot + step.rootOffset);
    const bassPc =
      step.bassOffset !== undefined ? mod12(keyRoot + step.bassOffset) : null;
    const formula = FORMULA_MAP.get(step.formulaId);
    const sym = formula?.symbol ?? '';

    const rootName =
      accidentalMode === 'auto'
        ? formatPitchClass(rootPc, 'auto', keyPrefersFlat)
        : formatRootName(rootPc, accidentalMode, formula?.isMinorLike ?? false);

    let chordName = `${rootName}${sym}`;
    if (bassPc !== null && bassPc !== rootPc) {
      const bassName = formatPitchClass(bassPc, accidentalMode, keyPrefersFlat);
      chordName =
        slashStyle === 'on'
          ? `${chordName} on ${bassName}`
          : `${chordName}/${bassName}`;
    }

    return {
      step,
      rootPc,
      bassPc,
      chordName,
      formulaId: step.formulaId,
    };
  });
}
