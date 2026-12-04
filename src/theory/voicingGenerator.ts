import { ChordFormula } from './chordFormulas';
import { PitchClass, mod12 } from './musicData';

export interface GeneratedVoicing {
  id: string;
  /** 6弦(0) -> 1弦(5) のフレット番号 (null = mute, 0 = open) */
  frets: (number | null)[];
  /** 最小押弦フレット (開放弦除く、全部開放なら0) */
  minFret: number;
  /** 最大押弦フレット */
  maxFret: number;
  /** バレーが必要なら対象フレットと開始〜終了弦 */
  barre?: {
    fret: number;
    fromString: number; // 低音弦側 index
    toString: number; // 高音弦側 index
  };
  /** 弾きやすさ・音楽的自然さスコア */
  score: number;
  /** 省略された音 (例: 5th) */
  omittedIntervals: number[];
  /** ポジションラベル (例: "ローコード", "5弦ルート (A型)", "6弦ジャズ") */
  positionLabel: string;
  /** 代表的な定番押さえ方か */
  isStandard?: boolean;
}

interface FingerEstimate {
  fingersNeeded: number;
  barre?: { fret: number; fromString: number; toString: number };
}

interface StandardShapeTemplate {
  formulaId: string;
  /** 分数コード用: ルートからベース音への半音差 (0またはundefined=通常コード) */
  bassInterval?: number;
  /** 基準弦 (0=6弦, 1=5弦, 2=4弦) */
  anchorString: number;
  /** anchorString上の音がルート(または分数時はベース)から何半音上か (通常0) */
  anchorOffsetFromBass?: number;
  /** 基準フレット=0のときの各弦の相対フレット (6弦->1弦) */
  offsets: (number | null)[];
  /** 開放弦を含むローコード専用 (shift===0のときだけ適用) */
  openOnly?: boolean;
  /** フォーム名称 */
  label: string;
  /** 優先度 (高いほど1番目に選ばれる) */
  priority: number;
}

/**
 * 標準チューニングインターバル [5,5,5,4,5] で全12キーに平行移動できる
 * ギタリスト定番の代表コードフォーム (CAGED + ジャズ + 定番分数)
 */
const STANDARD_TEMPLATES: StandardShapeTemplate[] = [
  // ---- MAJOR ----
  { formulaId: 'maj', anchorString: 1, offsets: [null, 3, 2, 0, 1, 0], openOnly: true, label: 'ローコード (C型)', priority: 230 },
  { formulaId: 'maj', anchorString: 0, offsets: [3, 2, 0, 0, 0, 3], openOnly: true, label: 'ローコード (G型)', priority: 230 },
  { formulaId: 'maj', anchorString: 0, offsets: [3, 2, 0, 0, 3, 3], openOnly: true, label: 'ロックG (G型)', priority: 222 },
  { formulaId: 'maj', anchorString: 2, offsets: [null, null, 0, 2, 3, 2], openOnly: true, label: 'ローコード (D型)', priority: 228 },
  { formulaId: 'maj', anchorString: 1, offsets: [null, 0, 2, 2, 2, 0], openOnly: true, label: 'ローコード (A型)', priority: 228 },
  { formulaId: 'maj', anchorString: 0, offsets: [0, 2, 2, 1, 0, 0], openOnly: true, label: 'ローコード (E型)', priority: 230 },
  { formulaId: 'maj', anchorString: 0, offsets: [0, 2, 2, 1, 0, 0], label: '6弦ルート (E型)', priority: 210 },
  { formulaId: 'maj', anchorString: 1, offsets: [null, 0, 2, 2, 2, 0], label: '5弦ルート (A型)', priority: 208 },
  { formulaId: 'maj', anchorString: 1, offsets: [null, 3, 2, 0, 1, 0], label: '5弦ルート (C型)', priority: 196 },
  { formulaId: 'maj', anchorString: 2, offsets: [null, null, 0, 2, 3, 2], label: '4弦ルート (D型)', priority: 194 },
  { formulaId: 'maj', anchorString: 2, offsets: [null, null, 2, 1, 0, 0], label: '省略トライアド', priority: 185 },

  // ---- MINOR ----
  { formulaId: 'min', anchorString: 1, offsets: [null, 0, 2, 2, 1, 0], openOnly: true, label: 'ローコード (Am型)', priority: 230 },
  { formulaId: 'min', anchorString: 0, offsets: [0, 2, 2, 0, 0, 0], openOnly: true, label: 'ローコード (Em型)', priority: 230 },
  { formulaId: 'min', anchorString: 2, offsets: [null, null, 0, 2, 3, 1], openOnly: true, label: 'ローコード (Dm型)', priority: 228 },
  { formulaId: 'min', anchorString: 0, offsets: [0, 2, 2, 0, 0, 0], label: '6弦ルート (Em型)', priority: 210 },
  { formulaId: 'min', anchorString: 1, offsets: [null, 0, 2, 2, 1, 0], label: '5弦ルート (Am型)', priority: 208 },
  { formulaId: 'min', anchorString: 2, offsets: [null, null, 0, 2, 3, 1], label: '4弦ルート (Dm型)', priority: 194 },

  // ---- DOMINANT 7 ----
  { formulaId: '7', anchorString: 1, offsets: [null, 3, 2, 3, 1, 0], openOnly: true, label: 'ローコード (C7型)', priority: 228 },
  { formulaId: '7', anchorString: 0, offsets: [3, 2, 0, 0, 0, 1], openOnly: true, label: 'ローコード (G7型)', priority: 228 },
  { formulaId: '7', anchorString: 2, offsets: [null, null, 0, 2, 1, 2], openOnly: true, label: 'ローコード (D7型)', priority: 226 },
  { formulaId: '7', anchorString: 1, offsets: [null, 0, 2, 0, 2, 0], openOnly: true, label: 'ローコード (A7型)', priority: 226 },
  { formulaId: '7', anchorString: 0, offsets: [0, 2, 0, 1, 0, 0], openOnly: true, label: 'ローコード (E7型)', priority: 228 },
  { formulaId: '7', anchorString: 1, offsets: [null, 2, 1, 2, 0, 2], openOnly: true, label: 'ローコード (B7型)', priority: 226 },
  { formulaId: '7', anchorString: 0, offsets: [0, 2, 0, 1, 0, 0], label: '6弦ルート (E7型)', priority: 210 },
  { formulaId: '7', anchorString: 1, offsets: [null, 0, 2, 0, 2, 0], label: '5弦ルート (A7型)', priority: 208 },
  { formulaId: '7', anchorString: 0, offsets: [0, null, 0, 1, 0, null], label: '6弦ジャズ (シェル)', priority: 200 },
  { formulaId: '7', anchorString: 1, offsets: [null, 3, 2, 3, 1, null], label: '5弦ルート (C7型)', priority: 198 },
  { formulaId: '7', anchorString: 2, offsets: [null, null, 0, 2, 1, 2], label: '4弦ルート (D7型)', priority: 192 },

  // ---- MAJOR 7 ----
  { formulaId: 'maj7', anchorString: 1, offsets: [null, 3, 2, 0, 0, 0], openOnly: true, label: 'ローコード (Cmaj7型)', priority: 228 },
  { formulaId: 'maj7', anchorString: 0, offsets: [1, null, 2, 2, 1, 0], openOnly: true, label: 'ローコード (Fmaj7型)', priority: 226 },
  { formulaId: 'maj7', anchorString: 1, offsets: [null, 0, 2, 1, 2, 0], openOnly: true, label: 'ローコード (Amaj7型)', priority: 226 },
  { formulaId: 'maj7', anchorString: 2, offsets: [null, null, 0, 2, 2, 2], openOnly: true, label: 'ローコード (Dmaj7型)', priority: 226 },
  { formulaId: 'maj7', anchorString: 0, offsets: [3, 2, 0, 0, 0, 2], openOnly: true, label: 'ローコード (Gmaj7型)', priority: 226 },
  { formulaId: 'maj7', anchorString: 0, offsets: [0, null, 1, 1, 0, null], label: '6弦ルート (ジャズ型)', priority: 212 },
  { formulaId: 'maj7', anchorString: 1, offsets: [null, 0, 2, 1, 2, 0], label: '5弦ルート (A型)', priority: 210 },
  { formulaId: 'maj7', anchorString: 2, offsets: [null, null, 0, 2, 2, 2], label: '4弦ルート (D型)', priority: 198 },
  { formulaId: 'maj7', anchorString: 1, offsets: [null, 2, 1, 3, 3, null], label: '5弦クローズ', priority: 190 },

  // ---- MINOR 7 ----
  { formulaId: 'm7', anchorString: 1, offsets: [null, 0, 2, 0, 1, 0], openOnly: true, label: 'ローコード (Am7型)', priority: 230 },
  { formulaId: 'm7', anchorString: 0, offsets: [0, 2, 0, 0, 0, 0], openOnly: true, label: 'ローコード (Em7型)', priority: 230 },
  { formulaId: 'm7', anchorString: 2, offsets: [null, null, 0, 2, 1, 1], openOnly: true, label: 'ローコード (Dm7型)', priority: 228 },
  { formulaId: 'm7', anchorString: 0, offsets: [0, 2, 0, 0, 0, 0], label: '6弦バレー (Em7型)', priority: 210 },
  { formulaId: 'm7', anchorString: 0, offsets: [0, null, 0, 0, 0, null], label: '6弦ジャズ定番', priority: 212 },
  { formulaId: 'm7', anchorString: 1, offsets: [null, 0, 2, 0, 1, 0], label: '5弦ルート (Am7型)', priority: 209 },
  { formulaId: 'm7', anchorString: 2, offsets: [null, null, 0, 2, 1, 1], label: '4弦ルート (Dm7型)', priority: 196 },

  // ---- m7(b5) ----
  { formulaId: 'm7b5', anchorString: 1, offsets: [null, 0, 1, 0, 1, null], label: '5弦ルート定番', priority: 215 },
  { formulaId: 'm7b5', anchorString: 0, offsets: [1, null, 1, 1, 0, null], anchorOffsetFromBass: 0, label: '6弦ルート定番', priority: 212 },
  { formulaId: 'm7b5', anchorString: 2, offsets: [null, null, 0, 1, 1, 1], label: '4弦ルート', priority: 202 },

  // ---- dim7 ----
  { formulaId: 'dim7', anchorString: 1, offsets: [null, 1, 2, 0, 2, null], label: '5弦ルート定番', priority: 214 },
  { formulaId: 'dim7', anchorString: 0, offsets: [1, null, 0, 1, 0, null], label: '6弦ルート定番', priority: 212 },
  { formulaId: 'dim7', anchorString: 2, offsets: [null, null, 0, 1, 0, 1], label: '4弦ルート', priority: 204 },

  // ---- SUS4 / 7SUS4 / ADD9 ----
  { formulaId: 'sus4', anchorString: 1, offsets: [null, 0, 2, 2, 3, 0], label: '5弦ルート (Asus4型)', priority: 212 },
  { formulaId: 'sus4', anchorString: 0, offsets: [0, 2, 2, 2, 0, 0], label: '6弦ルート (Esus4型)', priority: 210 },
  { formulaId: 'sus4', anchorString: 2, offsets: [null, null, 0, 2, 3, 3], label: '4弦ルート (Dsus4型)', priority: 204 },
  { formulaId: '7sus4', anchorString: 1, offsets: [null, 0, 2, 0, 3, 0], label: '5弦ルート定番', priority: 212 },
  { formulaId: '7sus4', anchorString: 0, offsets: [0, 2, 0, 2, 0, 0], label: '6弦ルート定番', priority: 210 },
  { formulaId: 'add9', anchorString: 1, offsets: [null, 3, 2, 0, 3, 0], openOnly: true, label: 'ローコード (Cadd9型)', priority: 228 },
  { formulaId: 'add9', anchorString: 0, offsets: [3, 2, 0, 2, 0, 3], openOnly: true, label: 'ローコード (Gadd9型)', priority: 224 },
  { formulaId: 'add9', anchorString: 1, offsets: [null, 2, 1, 3, 2, null], label: '5弦ルート', priority: 202 },
  { formulaId: 'add9', anchorString: 0, offsets: [0, 2, 4, 1, 0, 0], label: '6弦ストレッチ', priority: 196 },

  // ---- 9 / maj9 / m9 / m11 / 13 / 7#9 / 7b9 ----
  { formulaId: '9', anchorString: 1, offsets: [null, 1, 0, 1, 1, 1], label: '5弦ファンク定番', priority: 218 },
  { formulaId: '9', anchorString: 1, offsets: [null, 1, 0, 1, 1, null], label: '5弦コンパクト', priority: 212 },
  { formulaId: '9', anchorString: 0, offsets: [0, null, 0, 1, 0, 2], label: '6弦ルート', priority: 204 },
  { formulaId: 'maj9', anchorString: 1, offsets: [null, 1, 0, 2, 1, null], label: '5弦ジャズ定番', priority: 218 },
  { formulaId: 'maj9', anchorString: 0, offsets: [0, null, 1, 1, 0, 2], label: '6弦ルート', priority: 206 },
  { formulaId: 'm9', anchorString: 1, offsets: [null, 2, 0, 2, 2, null], label: '5弦ジャズ定番', priority: 218 },
  { formulaId: 'm9', anchorString: 0, offsets: [0, null, 0, 0, 0, 2], label: '6弦ルート定番', priority: 214 },
  { formulaId: 'm11', anchorString: 0, offsets: [2, null, 2, 2, 0, null], label: '6弦ジャズ定番', priority: 218 },
  { formulaId: 'm11', anchorString: 1, offsets: [null, 0, 0, 0, 1, 0], label: '5弦ルート', priority: 208 },
  { formulaId: '13', anchorString: 0, offsets: [0, null, 0, 1, 2, null], label: '6弦ジャズ定番', priority: 220 },
  { formulaId: '13', anchorString: 0, offsets: [0, null, 0, 1, 2, 2], label: '6弦フル13th', priority: 212 },
  { formulaId: '13', anchorString: 1, offsets: [null, 1, 0, 1, 1, 3], label: '5弦ルート', priority: 208 },
  { formulaId: '7_sharp9', anchorString: 1, offsets: [null, 1, 0, 1, 2, null], label: '5弦ジミヘン型', priority: 220 },
  { formulaId: '7_sharp9', anchorString: 0, offsets: [0, null, 0, 1, 3, null], label: '6弦ルート', priority: 204 },
  { formulaId: '7b9', anchorString: 1, offsets: [null, 1, 0, 1, 0, null], label: '5弦ジャズ定番', priority: 218 },
  { formulaId: '7b9', anchorString: 0, offsets: [1, null, 1, 2, 0, null], label: '6弦ルート', priority: 208 },
  { formulaId: '7_sharp9_b13', anchorString: 0, offsets: [0, null, 0, 1, 1, 3], label: '6弦オルタード定番', priority: 218 },
  { formulaId: '7b9b13', anchorString: 0, offsets: [0, null, 0, 1, 1, 1], label: '6弦オルタード定番', priority: 218 },
  { formulaId: '6_9', anchorString: 1, offsets: [null, 1, 0, 0, 1, 1], label: '5弦ボサノバ定番', priority: 218 },
  { formulaId: '6_9', anchorString: 0, offsets: [1, null, 0, 0, 1, 1], label: '6弦ルート', priority: 210 },

  // ==========================================================
  // 定番 分数コード (Slash Chord) 移動テンプレート
  // ==========================================================
  // IV/V (例: F/G, C/D, G/A, Bb/C) -> bass = root + 2
  { formulaId: 'maj', bassInterval: 2, anchorString: 0, offsets: [2, null, 2, 1, 0, 0], label: '6弦定番 (F/G型)', priority: 226 },
  { formulaId: 'maj', bassInterval: 2, anchorString: 0, offsets: [2, null, 2, 1, 0, null], label: '6弦コンパクト', priority: 216 },
  { formulaId: 'maj', bassInterval: 2, anchorString: 1, offsets: [null, 0, 0, 0, 0, null], label: '5弦バレー型', priority: 218 },
  { formulaId: 'maj', bassInterval: 2, anchorString: 0, offsets: [2, 2, 2, 1, 0, 0], label: '6弦フル型', priority: 208 },

  // IIm7/V (例: Dm7/G, Am7/D, Gm7/C) -> bass = root + 5
  { formulaId: 'm7', bassInterval: 5, anchorString: 0, offsets: [3, null, 0, 2, 1, 1], openOnly: true, label: 'ロー定番 (Dm7/G型)', priority: 230 },
  { formulaId: 'm7', bassInterval: 5, anchorString: 1, offsets: [null, 0, 0, 0, 0, 0], label: '5弦バレー定番', priority: 222 },
  { formulaId: 'm7', bassInterval: 5, anchorString: 0, offsets: [0, null, 0, 2, 0, 2], label: '6弦ハイ型', priority: 212 },

  // IVmaj7/V (例: Fmaj7/G, Cmaj7/D) -> bass = root + 2
  { formulaId: 'maj7', bassInterval: 2, anchorString: 0, offsets: [3, null, 3, 2, 1, 0], openOnly: true, label: 'ロー定番 (Fmaj7/G型)', priority: 230 },
  { formulaId: 'maj7', bassInterval: 2, anchorString: 1, offsets: [null, 0, 0, 0, 0, 2], label: '5弦バレー型', priority: 216 },

  // I/III 第1転回形 (例: C/E, D/F#, G/B, F/A) -> bass = root + 4
  { formulaId: 'maj', bassInterval: 4, anchorString: 0, offsets: [0, 3, 2, 0, 1, 0], openOnly: true, label: 'ロー定番 (C/E型)', priority: 232 },
  { formulaId: 'maj', bassInterval: 4, anchorString: 0, offsets: [2, 0, 0, 2, 3, 2], openOnly: true, label: 'ロー定番 (D/F#型)', priority: 232 },
  { formulaId: 'maj', bassInterval: 4, anchorString: 0, offsets: [2, null, 0, 2, 3, 2], openOnly: true, label: '5弦ミュート (D/F#)', priority: 224 },
  { formulaId: 'maj', bassInterval: 4, anchorString: 1, offsets: [null, 2, 0, 0, 3, 3], openOnly: true, label: 'ロー定番 (G/B型)', priority: 232 },
  { formulaId: 'maj', bassInterval: 4, anchorString: 1, offsets: [null, 2, 0, 0, 0, 3], openOnly: true, label: 'オープン (G/B)', priority: 225 },
  { formulaId: 'maj', bassInterval: 4, anchorString: 0, offsets: [2, null, 0, 2, 3, null], label: '6弦ベース転回形', priority: 214 },
  { formulaId: 'maj', bassInterval: 4, anchorString: 1, offsets: [null, 2, 0, 0, 1, null], label: '5弦ベース転回形', priority: 212 },

  // I/V 第2転回形 (例: C/G, D/A) -> bass = root + 7
  { formulaId: 'maj', bassInterval: 7, anchorString: 0, offsets: [3, 3, 2, 0, 1, 0], openOnly: true, label: 'ロー定番 (C/G型)', priority: 230 },
  { formulaId: 'maj', bassInterval: 7, anchorString: 1, offsets: [null, 0, 0, 2, 3, 2], openOnly: true, label: 'ロー定番 (D/A型)', priority: 230 },
  { formulaId: 'maj', bassInterval: 7, anchorString: 0, offsets: [0, 0, 2, 2, 2, 0], label: '6弦ベース (A型)', priority: 214 },

  // Im7/bVII (例: Am7/G, Em7/D, Dm7/C) -> bass = root + 10
  { formulaId: 'm7', bassInterval: 10, anchorString: 0, offsets: [3, 0, 2, 0, 1, 0], openOnly: true, label: 'ロー定番 (Am7/G型)', priority: 232 },
  { formulaId: 'm7', bassInterval: 10, anchorString: 0, offsets: [0, null, 2, 2, 2, null], label: '6弦b7ベース型', priority: 214 },
  { formulaId: 'm7', bassInterval: 10, anchorString: 1, offsets: [null, 0, 2, 2, 3, null], label: '5弦b7ベース型', priority: 212 },
];

function isStandardIntervalTuning(openMidis: readonly number[]): boolean {
  if (openMidis.length !== 6) return false;
  const expected = [5, 5, 5, 4, 5];
  for (let i = 0; i < 5; i++) {
    if (openMidis[i + 1] - openMidis[i] !== expected[i]) return false;
  }
  return true;
}

function estimateFingers(frets: (number | null)[]): FingerEstimate {
  const pressed: { s: number; f: number }[] = [];
  for (let s = 0; s < frets.length; s++) {
    const f = frets[s];
    if (f !== null && f > 0) {
      pressed.push({ s, f });
    }
  }
  if (pressed.length === 0) return { fingersNeeded: 0 };

  const minFret = Math.min(...pressed.map((p) => p.f));
  const atMin = pressed.filter((p) => p.f === minFret);

  if (atMin.length >= 2) {
    const fromS = Math.min(...atMin.map((p) => p.s));
    const toS = Math.max(...atMin.map((p) => p.s));
    let blockedByOpen = false;
    for (let s = fromS; s <= toS; s++) {
      if (frets[s] === 0) {
        blockedByOpen = true;
        break;
      }
    }
    if (!blockedByOpen) {
      const aboveCount = pressed.filter((p) => p.f > minFret).length;
      return {
        fingersNeeded: 1 + aboveCount,
        barre: { fret: minFret, fromString: fromS, toString: toS },
      };
    }
  }

  return { fingersNeeded: pressed.length };
}

function buildFriendlyLabel(
  frets: (number | null)[],
  actualMinFret: number,
  openCount: number,
  lowestString: number,
  isClassicJazzMute: boolean
): string {
  if (actualMinFret === 0) return '開放フォーム';
  if (actualMinFret <= 2 && openCount > 0) return 'ローコード';
  if (isClassicJazzMute) return `6弦ジャズ (${actualMinFret}F)`;
  const strLabel = 6 - lowestString;
  return `${strLabel}弦ベース (${actualMinFret}F)`;
}

/**
 * 指定したルート・コードタイプ・任意のベース音（分数コード）・チューニングから
 * ギターで実用的に押さえられる代表的なボイシングを自動生成する
 */
export function generateVoicings(
  rootPc: PitchClass,
  formula: ChordFormula,
  tuningStrings: readonly number[],
  capo = 0,
  slashBassPc: PitchClass | null = null,
  maxResults = 14
): GeneratedVoicing[] {
  const effectiveBassPc = slashBassPc !== null ? slashBassPc : rootPc;
  const isSlash = slashBassPc !== null && slashBassPc !== rootPc;
  const bassIntervalFromRoot = mod12(effectiveBassPc - rootPc);

  const requiredPcs = new Set<PitchClass>([rootPc]);
  for (const iv of formula.required) {
    requiredPcs.add(mod12(rootPc + iv));
  }

  const allowedPcs = new Set<PitchClass>(requiredPcs);
  for (const iv of formula.optional) {
    allowedPcs.add(mod12(rootPc + iv));
  }
  allowedPcs.add(effectiveBassPc);

  const upperAllowedPcs = new Set<PitchClass>(requiredPcs);
  for (const iv of formula.optional) {
    upperAllowedPcs.add(mod12(rootPc + iv));
  }
  const bassIsInFormula = upperAllowedPcs.has(effectiveBassPc);

  const openMidis = tuningStrings.map((m) => m + capo);
  const numStrings = openMidis.length;

  const found = new Map<string, GeneratedVoicing>();

  // ---------------------------------------------------------------
  // 1. 定番 CAGED / オープン / 分数シェイプの優先適用
  // ---------------------------------------------------------------
  if (isStandardIntervalTuning(openMidis)) {
    for (const tpl of STANDARD_TEMPLATES) {
      if (tpl.formulaId !== formula.id) continue;
      const tplBassIv = tpl.bassInterval ?? 0;
      if (tplBassIv !== bassIntervalFromRoot) continue;

      const anchorFretInTpl = tpl.offsets[tpl.anchorString];
      if (anchorFretInTpl === null) continue;

      const anchorNoteAtZero = mod12(openMidis[tpl.anchorString] + anchorFretInTpl);
      const shift = mod12(effectiveBassPc - anchorNoteAtZero);

      if (tpl.openOnly && shift !== 0) continue;

      // 移動シェイプは開放弦そのまま (shift===0) か 1..12F の範囲で評価
      const candidateShifts = shift === 0 && !tpl.openOnly ? [0, 12] : [shift];

      for (const sh of candidateShifts) {
        const concrete = tpl.offsets.map((o) => (o === null ? null : o + sh));
        if (concrete.some((f) => f !== null && (f < 0 || f > 15))) continue;

        // 実際に鳴る音を検証（誤設定やチューニングずれを防ぐ）
        let lowestMidi = Infinity;
        let lowestString = -1;
        const presentPcs = new Set<PitchClass>();
        const upperPcs = new Set<PitchClass>();
        let minPressed = Infinity;
        let maxPressed = 0;

        for (let i = 0; i < numStrings; i++) {
          const f = concrete[i];
          if (f === null) continue;
          const midi = openMidis[i] + f;
          if (midi < lowestMidi) {
            lowestMidi = midi;
            lowestString = i;
          }
          if (f > 0) {
            if (f < minPressed) minPressed = f;
            if (f > maxPressed) maxPressed = f;
          }
        }
        if (lowestString === -1 || mod12(lowestMidi) !== effectiveBassPc) continue;

        let invalidNote = false;
        for (let i = 0; i < numStrings; i++) {
          const f = concrete[i];
          if (f === null) continue;
          const pc = mod12(openMidis[i] + f);
          if (!allowedPcs.has(pc)) {
            invalidNote = true;
            break;
          }
          presentPcs.add(pc);
          if (i !== lowestString) upperPcs.add(pc);
        }
        if (invalidNote) continue;

        let missingReq = false;
        for (const reqPc of requiredPcs) {
          if (isSlash && !bassIsInFormula) {
            if (!upperPcs.has(reqPc)) missingReq = true;
          } else if (!presentPcs.has(reqPc)) {
            missingReq = true;
          }
        }
        if (missingReq) continue;

        const actualMinFret = minPressed === Infinity ? 0 : minPressed;
        const fingerEst = estimateFingers(concrete);
        const omittedIntervals = formula.optional.filter(
          (opt) => !presentPcs.has(mod12(rootPc + opt))
        );

        const key = concrete.map((f) => (f === null ? 'x' : String(f))).join('-');
        const shiftPenalty = sh === 12 ? 18 : sh * 0.6;
        const score = tpl.priority - shiftPenalty;

        const prev = found.get(key);
        if (!prev || score > prev.score) {
          found.set(key, {
            id: key,
            frets: concrete,
            minFret: actualMinFret,
            maxFret: maxPressed,
            barre: fingerEst.barre,
            score,
            omittedIntervals,
            positionLabel:
              sh > 0 && !tpl.openOnly ? `${tpl.label} ${actualMinFret}F` : tpl.label,
            isStandard: true,
          });
        }
      }
    }
  }

  // ---------------------------------------------------------------
  // 2. 全チューニング・全分数・全テンション対応の網羅的探索
  // ---------------------------------------------------------------
  const windows: { min: number; max: number; allowOpen: boolean }[] = [
    { min: 1, max: 4, allowOpen: true },
  ];
  for (let start = 1; start <= 12; start++) {
    windows.push({ min: start, max: start + 3, allowOpen: false });
  }
  windows.push({ min: 3, max: 6, allowOpen: true });
  windows.push({ min: 5, max: 8, allowOpen: true });

  for (const win of windows) {
    const stringChoices: (number | null)[][] = [];
    for (let s = 0; s < numStrings; s++) {
      const choices: (number | null)[] = [null];
      if (win.allowOpen) {
        const pc = mod12(openMidis[s]);
        if (allowedPcs.has(pc)) {
          choices.push(0);
        }
      }
      for (let f = win.min; f <= win.max; f++) {
        const pc = mod12(openMidis[s] + f);
        if (allowedPcs.has(pc)) {
          choices.push(f);
        }
      }
      stringChoices.push(choices.slice(0, 4));
    }

    const current: (number | null)[] = new Array(numStrings).fill(null);

    const dfs = (s: number) => {
      if (s === numStrings) {
        let lowestString = -1;
        let lowestMidi = Infinity;
        let soundingCount = 0;
        let minPressed = Infinity;
        let maxPressed = 0;

        for (let i = 0; i < numStrings; i++) {
          const f = current[i];
          if (f === null) continue;
          soundingCount++;
          const midi = openMidis[i] + f;
          if (midi < lowestMidi) {
            lowestMidi = midi;
            lowestString = i;
          }
          if (f > 0) {
            if (f < minPressed) minPressed = f;
            if (f > maxPressed) maxPressed = f;
          }
        }

        const minSounding = formula.id === '5' ? 2 : Math.max(3, requiredPcs.size);
        if (soundingCount < minSounding || lowestString === -1) return;

        const lowestPc = mod12(lowestMidi);
        if (lowestPc !== effectiveBassPc) return;

        const presentPcs = new Set<PitchClass>();
        const upperPresentPcs = new Set<PitchClass>();
        for (let i = 0; i < numStrings; i++) {
          const f = current[i];
          if (f === null) continue;
          const pc = mod12(openMidis[i] + f);
          presentPcs.add(pc);
          if (i !== lowestString) {
            upperPresentPcs.add(pc);
            if (isSlash && !bassIsInFormula && pc === effectiveBassPc) {
              return;
            }
          }
        }

        for (const reqPc of requiredPcs) {
          if (isSlash && !bassIsInFormula) {
            if (!upperPresentPcs.has(reqPc)) return;
          } else {
            if (!presentPcs.has(reqPc)) return;
          }
        }

        const actualMinFret = minPressed === Infinity ? 0 : minPressed;
        const span = maxPressed > 0 ? maxPressed - actualMinFret : 0;
        if (span > 3) return;

        const openCount = current.filter((f) => f === 0).length;
        if (openCount > 0 && maxPressed >= 5) return;

        const fingerEst = estimateFingers(current);
        if (fingerEst.fingersNeeded > 4) return;

        if (fingerEst.barre) {
          for (let i = 0; i < fingerEst.barre.fromString; i++) {
            const f = current[i];
            if (f !== null && f >= fingerEst.barre.fret + 2) {
              return;
            }
          }
        }

        let firstSounding = -1;
        let lastSounding = -1;
        for (let i = 0; i < numStrings; i++) {
          if (current[i] !== null) {
            if (firstSounding === -1) firstSounding = i;
            lastSounding = i;
          }
        }
        let internalMutes = 0;
        for (let i = firstSounding + 1; i < lastSounding; i++) {
          if (current[i] === null) internalMutes++;
        }
        if (internalMutes > 1) return;
        const isClassicJazzMute =
          internalMutes === 1 && firstSounding === 0 && current[1] === null && current[2] !== null;

        const soundingMidis: number[] = [];
        for (let i = 0; i < numStrings; i++) {
          if (current[i] !== null) soundingMidis.push(openMidis[i] + current[i]!);
        }
        soundingMidis.sort((a, b) => a - b);
        const lowGap = soundingMidis.length >= 2 ? soundingMidis[1] - soundingMidis[0] : 12;

        let score = 100;
        score -= span * 6;
        score -= fingerEst.fingersNeeded * 4;
        if (fingerEst.barre) score -= 3;
        if (actualMinFret <= 3 && openCount > 0) score += openCount * 4;

        if (soundingMidis[0] < 52 && lowGap <= 2) {
          score -= 22;
        } else if (soundingMidis[0] < 48 && lowGap <= 4) {
          score -= 8;
        }

        if (soundingCount >= 4 && soundingCount <= 6) score += soundingCount * 3.5;
        if (soundingCount === 3 && requiredPcs.size >= 3) score -= 4;

        if (internalMutes === 0) {
          score += 9;
        } else if (isClassicJazzMute) {
          score += 11;
        } else {
          score -= 18;
        }

        score -= actualMinFret * 1.4;

        if (lowestString === 0 || lowestString === 1) score += 7;
        else if (lowestString === 2) score += 3;
        else score -= 10;

        const omittedIntervals: number[] = [];
        for (const opt of formula.optional) {
          const optPc = mod12(rootPc + opt);
          if (!presentPcs.has(optPc)) {
            omittedIntervals.push(opt);
            score -= opt === 7 ? 2.5 : 1.5;
          } else {
            score += 2;
          }
        }

        const key = current.map((f) => (f === null ? 'x' : String(f))).join('-');
        const prev = found.get(key);
        if (!prev || score > prev.score) {
          found.set(key, {
            id: key,
            frets: [...current],
            minFret: actualMinFret,
            maxFret: maxPressed,
            barre: fingerEst.barre,
            score,
            omittedIntervals,
            positionLabel: buildFriendlyLabel(
              current,
              actualMinFret,
              openCount,
              lowestString,
              isClassicJazzMute
            ),
          });
        }
        return;
      }

      for (const choice of stringChoices[s]) {
        current[s] = choice;
        dfs(s + 1);
      }
    };

    dfs(0);
  }

  // 代表フォームを最優先しつつ、ロー〜ハイまで異なるポジションがバランスよく並ぶように抽出
  const sorted = Array.from(found.values()).sort((a, b) => b.score - a.score);
  const selected: GeneratedVoicing[] = [];
  const positionBucketCount = new Map<number, number>();

  for (const v of sorted) {
    const bucket = Math.floor(v.minFret / 2);
    const count = positionBucketCount.get(bucket) ?? 0;
    // 定番テンプレート(isStandard)は優先採用、それ以外は同帯域の偏りを防ぐ
    if (!v.isStandard && count >= 3 && sorted.length > maxResults) continue;
    selected.push(v);
    positionBucketCount.set(bucket, count + 1);
    if (selected.length >= maxResults) break;
  }

  return selected;
}
