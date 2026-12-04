export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type AccidentalMode = 'auto' | 'sharp' | 'flat';
export type SlashStyle = 'slash' | 'on';

export const SHARP_NAMES: readonly string[] = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
];

export const FLAT_NAMES: readonly string[] = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
];

// ルート音の調性感覚に基づくデフォルト臨時記号の傾向
// 例: F, Bb, Eb, Ab, Db, Gb はフラット系、G, D, A, E, B, F# はシャープ系
export const FLAT_PREFER_MAJOR_ROOTS = new Set<number>([1, 3, 5, 6, 8, 10]); // Db, Eb, F, Gb, Ab, Bb
export const FLAT_PREFER_MINOR_ROOTS = new Set<number>([0, 2, 3, 5, 7, 8, 10]); // Cm, Dm, Ebm, Fm, Gm, Abm, Bbm

export function mod12(n: number): PitchClass {
  return (((n % 12) + 12) % 12) as PitchClass;
}

export function formatPitchClass(
  pc: number,
  mode: AccidentalMode = 'auto',
  preferFlatContext = false
): string {
  const normalized = mod12(pc);
  if (mode === 'sharp') return SHARP_NAMES[normalized];
  if (mode === 'flat') return FLAT_NAMES[normalized];
  return preferFlatContext ? FLAT_NAMES[normalized] : SHARP_NAMES[normalized];
}

export function preferFlatForRoot(rootPc: number, isMinorLike: boolean): boolean {
  const r = mod12(rootPc);
  return isMinorLike ? FLAT_PREFER_MINOR_ROOTS.has(r) : FLAT_PREFER_MAJOR_ROOTS.has(r);
}

export function formatRootName(
  rootPc: number,
  mode: AccidentalMode = 'auto',
  isMinorLike = false
): string {
  const r = mod12(rootPc);
  if (mode === 'sharp') return SHARP_NAMES[r];
  if (mode === 'flat') return FLAT_NAMES[r];
  // ギターで一般的なルート表記: Bb, Eb, Ab はフラット寄り、C#, F# は文脈次第
  if (r === 10 || r === 3) return FLAT_NAMES[r]; // Bb, Eb
  if (r === 8) return isMinorLike ? SHARP_NAMES[r] : FLAT_NAMES[r]; // G#m / Ab
  if (r === 1) return isMinorLike ? SHARP_NAMES[r] : FLAT_NAMES[r]; // C#m / Db
  if (r === 6) return SHARP_NAMES[r]; // F#
  return SHARP_NAMES[r];
}

export function formatMidiNote(
  midi: number,
  mode: AccidentalMode = 'auto',
  preferFlatContext = false
): string {
  const pc = mod12(midi);
  const octave = Math.floor(midi / 12) - 1;
  return `${formatPitchClass(pc, mode, preferFlatContext)}${octave}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface TuningPreset {
  id: string;
  name: string;
  shortName: string;
  /** 6弦(index 0) -> 1弦(index 5) の開放弦MIDIノート番号 */
  strings: [number, number, number, number, number, number];
}

export const TUNING_PRESETS: TuningPreset[] = [
  {
    id: 'standard',
    name: 'レギュラー (E A D G B E)',
    shortName: 'Standard',
    strings: [40, 45, 50, 55, 59, 64], // E2 A2 D3 G3 B3 E4
  },
  {
    id: 'half-step-down',
    name: '半音下げ (Eb Ab Db Gb Bb Eb)',
    shortName: 'Eb Std',
    strings: [39, 44, 49, 54, 58, 63],
  },
  {
    id: 'whole-step-down',
    name: '全音下げ (D G C F A D)',
    shortName: 'D Std',
    strings: [38, 43, 48, 53, 57, 62],
  },
  {
    id: 'drop-d',
    name: 'ドロップD (D A D G B E)',
    shortName: 'Drop D',
    strings: [38, 45, 50, 55, 59, 64],
  },
  {
    id: 'drop-db',
    name: 'ドロップDb (Db Ab Db Gb Bb Eb)',
    shortName: 'Drop Db',
    strings: [37, 44, 49, 54, 58, 63],
  },
  {
    id: 'drop-c',
    name: 'ドロップC (C G C F A D)',
    shortName: 'Drop C',
    strings: [36, 43, 48, 53, 57, 62],
  },
  {
    id: 'dadgad',
    name: 'DADGAD (D A D G A D)',
    shortName: 'DADGAD',
    strings: [38, 45, 50, 55, 57, 62],
  },
  {
    id: 'open-g',
    name: 'オープンG (D G D G B D)',
    shortName: 'Open G',
    strings: [38, 43, 50, 55, 59, 62],
  },
  {
    id: 'open-d',
    name: 'オープンD (D A D F# A D)',
    shortName: 'Open D',
    strings: [38, 45, 50, 54, 57, 62],
  },
  {
    id: 'open-e',
    name: 'オープンE (E B E G# B E)',
    shortName: 'Open E',
    strings: [40, 47, 52, 56, 59, 64],
  },
];

export const DEFAULT_INTERVAL_NAMES: Record<number, string> = {
  0: 'R',
  1: 'b9',
  2: '9',
  3: 'b3',
  4: '3',
  5: '11',
  6: 'b5',
  7: '5',
  8: '#5',
  9: '6',
  10: 'b7',
  11: 'M7',
};

export interface ScaleDefinition {
  id: string;
  name: string;
  intervals: number[];
  labels: Record<number, string>;
}

export const SCALE_DEFINITIONS: ScaleDefinition[] = [
  {
    id: 'major',
    name: 'メジャースケール (Ionian)',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    labels: { 0: 'R', 2: '2', 4: '3', 5: '4', 7: '5', 9: '6', 11: 'M7' },
  },
  {
    id: 'natural-minor',
    name: 'ナチュラルマイナー (Aeolian)',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    labels: { 0: 'R', 2: '2', 3: 'b3', 5: '4', 7: '5', 8: 'b6', 10: 'b7' },
  },
  {
    id: 'major-pentatonic',
    name: 'メジャーペンタトニック',
    intervals: [0, 2, 4, 7, 9],
    labels: { 0: 'R', 2: '2', 4: '3', 7: '5', 9: '6' },
  },
  {
    id: 'minor-pentatonic',
    name: 'マイナーペンタトニック',
    intervals: [0, 3, 5, 7, 10],
    labels: { 0: 'R', 3: 'b3', 5: '4', 7: '5', 10: 'b7' },
  },
  {
    id: 'dorian',
    name: 'ドリアン (Dorian)',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    labels: { 0: 'R', 2: '2', 3: 'b3', 5: '4', 7: '5', 9: '6', 10: 'b7' },
  },
  {
    id: 'mixolydian',
    name: 'ミクソリディアン (Mixolydian)',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    labels: { 0: 'R', 2: '2', 4: '3', 5: '4', 7: '5', 9: '6', 10: 'b7' },
  },
  {
    id: 'lydian',
    name: 'リディアン (Lydian)',
    intervals: [0, 2, 4, 6, 7, 9, 11],
    labels: { 0: 'R', 2: '2', 4: '3', 6: '#4', 7: '5', 9: '6', 11: 'M7' },
  },
  {
    id: 'harmonic-minor',
    name: 'ハーモニックマイナー',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    labels: { 0: 'R', 2: '2', 3: 'b3', 5: '4', 7: '5', 8: 'b6', 11: 'M7' },
  },
  {
    id: 'altered',
    name: 'オルタードスケール',
    intervals: [0, 1, 3, 4, 6, 8, 10],
    labels: { 0: 'R', 1: 'b9', 3: '#9', 4: '3', 6: 'b5', 8: '#5', 10: 'b7' },
  },
];
