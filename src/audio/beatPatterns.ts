export type BeatPatternId =
  | 'whole'
  | 'four-beat'
  | 'eight-pop'
  | 'eight-rock'
  | 'sixteen-funk'
  | 'bossa'
  | 'arpeggio-8'
  | 'shuffle';

export type StrokeAction =
  | 'down'
  | 'up'
  | 'down-high'
  | 'down-low'
  | 'mute-down'
  | 'mute-up'
  | 'bass'
  | 'upper'
  | 'arp';

/** どの鳴っている音グループを直前に消音（チョーク）するか */
export type ChokeGroup = 'none' | 'all' | 'upper' | 'bass';

export interface BeatHit {
  /** 4/4小節内の開始位置 (0.0 〜 <4.0 拍) */
  beat: number;
  action: StrokeAction;
  /** 音の強さ (0..1) */
  velocity: number;
  /** 音の長さ (拍数基準) */
  durationBeats: number;
  /** このヒットの直前に前の音を切るグループ */
  choke: ChokeGroup;
  /** 弦ごとのストラム時間差 (ms)。速い刻みほど短くタイトにする */
  strumMs?: number;
  /** アルペジオ時のパターン位置 */
  arpIndex?: number;
}

export type DrumKind = 'kick' | 'snare' | 'rim' | 'hat' | 'shaker';

export interface DrumHit {
  beat: number;
  kind: DrumKind;
  velocity: number;
}

export interface BeatPatternDef {
  id: BeatPatternId;
  name: string;
  shortName: string;
  rhythmHint: string;
  hits: BeatHit[];
  drums: DrumHit[];
}

export const BEAT_PATTERNS: BeatPatternDef[] = [
  // 1. 1小節1回（ゆったりジャラーン）
  {
    id: 'whole',
    name: '1小節 1回 (ジャラーン)',
    shortName: '1小節1回',
    rhythmHint: 'D - - -',
    hits: [
      {
        beat: 0,
        action: 'down',
        velocity: 0.9,
        durationBeats: 4.0,
        choke: 'all',
        strumMs: 26,
      },
    ],
    drums: [
      { beat: 0, kind: 'kick', velocity: 0.68 },
      { beat: 1, kind: 'hat', velocity: 0.22 },
      { beat: 2, kind: 'hat', velocity: 0.26 },
      { beat: 3, kind: 'hat', velocity: 0.22 },
    ],
  },

  // 2. 4つ打ち（歯切れのよい4ビート刻み）
  {
    id: 'four-beat',
    name: '4つ打ち (ジャッ・ジャッ・ジャッ・ジャッ)',
    shortName: '4つ打ち',
    rhythmHint: 'D D D D',
    hits: [
      { beat: 0, action: 'down', velocity: 0.9, durationBeats: 0.88, choke: 'all', strumMs: 11 },
      { beat: 1, action: 'down-high', velocity: 0.78, durationBeats: 0.85, choke: 'all', strumMs: 9 },
      { beat: 2, action: 'down', velocity: 0.86, durationBeats: 0.88, choke: 'all', strumMs: 11 },
      { beat: 3, action: 'down-high', velocity: 0.78, durationBeats: 0.85, choke: 'all', strumMs: 9 },
    ],
    drums: [
      { beat: 0, kind: 'kick', velocity: 0.85 },
      { beat: 0, kind: 'hat', velocity: 0.35 },
      { beat: 1, kind: 'kick', velocity: 0.65 },
      { beat: 1, kind: 'snare', velocity: 0.65 },
      { beat: 2, kind: 'kick', velocity: 0.85 },
      { beat: 2, kind: 'hat', velocity: 0.35 },
      { beat: 3, kind: 'kick', velocity: 0.65 },
      { beat: 3, kind: 'snare', velocity: 0.65 },
    ],
  },

  // 3. 8ビート王道（アコギ弾き語り最定番：D - D U - U D U）
  // 1拍目しっかり、2・4拍目に中高音アクセント、裏拍は軽快なアップ、各ストロークで前音をスッキリチョーク
  {
    id: 'eight-pop',
    name: '8ビート王道 (D - D U - U D U)',
    shortName: '8ビート王道',
    rhythmHint: 'D - DU - UDU',
    hits: [
      { beat: 0.0, action: 'down', velocity: 0.9, durationBeats: 0.95, choke: 'all', strumMs: 11 },
      { beat: 1.0, action: 'down-high', velocity: 0.86, durationBeats: 0.46, choke: 'all', strumMs: 8 },
      { beat: 1.5, action: 'up', velocity: 0.68, durationBeats: 0.95, choke: 'all', strumMs: 7 },
      { beat: 2.5, action: 'up', velocity: 0.72, durationBeats: 0.46, choke: 'all', strumMs: 7 },
      { beat: 3.0, action: 'down-high', velocity: 0.88, durationBeats: 0.46, choke: 'all', strumMs: 8 },
      { beat: 3.5, action: 'up', velocity: 0.66, durationBeats: 0.45, choke: 'all', strumMs: 7 },
    ],
    drums: [
      { beat: 0.0, kind: 'kick', velocity: 0.85 },
      { beat: 0.0, kind: 'hat', velocity: 0.38 },
      { beat: 0.5, kind: 'hat', velocity: 0.22 },
      { beat: 1.0, kind: 'snare', velocity: 0.76 },
      { beat: 1.0, kind: 'hat', velocity: 0.32 },
      { beat: 1.5, kind: 'hat', velocity: 0.22 },
      { beat: 2.0, kind: 'kick', velocity: 0.78 },
      { beat: 2.0, kind: 'hat', velocity: 0.38 },
      { beat: 2.5, kind: 'kick', velocity: 0.66 },
      { beat: 2.5, kind: 'hat', velocity: 0.24 },
      { beat: 3.0, kind: 'snare', velocity: 0.8 },
      { beat: 3.0, kind: 'hat', velocity: 0.32 },
      { beat: 3.5, kind: 'hat', velocity: 0.22 },
    ],
  },

  // 4. 8ビートロック（低音弦タイトなダウン刻み＋2・4拍アクセント）
  {
    id: 'eight-rock',
    name: '8ビートロック (タイトな8分ダウン刻み)',
    shortName: '8ビートロック',
    rhythmHint: 'D d D d D d D d',
    hits: [
      { beat: 0.0, action: 'down-low', velocity: 0.88, durationBeats: 0.42, choke: 'all', strumMs: 5 },
      { beat: 0.5, action: 'down-low', velocity: 0.64, durationBeats: 0.38, choke: 'all', strumMs: 5 },
      { beat: 1.0, action: 'down', velocity: 0.94, durationBeats: 0.45, choke: 'all', strumMs: 6 },
      { beat: 1.5, action: 'down-low', velocity: 0.66, durationBeats: 0.38, choke: 'all', strumMs: 5 },
      { beat: 2.0, action: 'down-low', velocity: 0.86, durationBeats: 0.42, choke: 'all', strumMs: 5 },
      { beat: 2.5, action: 'down-low', velocity: 0.66, durationBeats: 0.38, choke: 'all', strumMs: 5 },
      { beat: 3.0, action: 'down', velocity: 0.94, durationBeats: 0.45, choke: 'all', strumMs: 6 },
      { beat: 3.5, action: 'down-low', velocity: 0.7, durationBeats: 0.38, choke: 'all', strumMs: 5 },
    ],
    drums: [
      { beat: 0.0, kind: 'kick', velocity: 0.9 },
      { beat: 0.0, kind: 'hat', velocity: 0.42 },
      { beat: 0.5, kind: 'hat', velocity: 0.26 },
      { beat: 1.0, kind: 'snare', velocity: 0.86 },
      { beat: 1.0, kind: 'hat', velocity: 0.36 },
      { beat: 1.5, kind: 'kick', velocity: 0.62 },
      { beat: 1.5, kind: 'hat', velocity: 0.26 },
      { beat: 2.0, kind: 'kick', velocity: 0.85 },
      { beat: 2.0, kind: 'hat', velocity: 0.42 },
      { beat: 2.5, kind: 'kick', velocity: 0.72 },
      { beat: 2.5, kind: 'hat', velocity: 0.26 },
      { beat: 3.0, kind: 'snare', velocity: 0.88 },
      { beat: 3.0, kind: 'hat', velocity: 0.36 },
      { beat: 3.5, kind: 'hat', velocity: 0.3 },
    ],
  },

  // 5. 16ビート定番（やりすぎない自然なポップス／シティポップ16ビート）
  // 2・4拍目に控えめなブラッシングを1回ずつ置き、16分裏の「ダカ」で気持ちよくドライブさせる
  // グリッド: 1 - - a | 2(x) - & a | - - & a | 4(x) - & a
  {
    id: 'sixteen-funk',
    name: '16ビート定番 (ポップス / シティポップ)',
    shortName: '16ビート',
    rhythmHint: 'D - - u | x - Du | - - Du | x - Du',
    hits: [
      // Beat 1: しっかり鳴らして16分裏で軽く引っ掛ける
      { beat: 0.0, action: 'down', velocity: 0.88, durationBeats: 0.72, choke: 'all', strumMs: 9 },
      { beat: 0.75, action: 'up', velocity: 0.62, durationBeats: 0.24, choke: 'all', strumMs: 5 },
      // Beat 2: スネア位置に控えめなブラッシング → 2拍裏から「ダカ」
      { beat: 1.0, action: 'mute-down', velocity: 0.36, durationBeats: 0.14, choke: 'all' },
      { beat: 1.5, action: 'down-high', velocity: 0.78, durationBeats: 0.24, choke: 'all', strumMs: 6 },
      { beat: 1.75, action: 'up', velocity: 0.68, durationBeats: 0.7, choke: 'all', strumMs: 5 },
      // Beat 3: 3拍頭は2拍末の余韻で抜き（タイ）→ 3拍裏から「ダカ」
      { beat: 2.5, action: 'down-high', velocity: 0.78, durationBeats: 0.24, choke: 'all', strumMs: 6 },
      { beat: 2.75, action: 'up', velocity: 0.64, durationBeats: 0.24, choke: 'all', strumMs: 5 },
      // Beat 4: スネア位置に控えめなブラッシング → 4拍裏「ダカ」で次コードへ繋ぐ
      { beat: 3.0, action: 'mute-down', velocity: 0.36, durationBeats: 0.14, choke: 'all' },
      { beat: 3.5, action: 'down-high', velocity: 0.8, durationBeats: 0.24, choke: 'all', strumMs: 6 },
      { beat: 3.75, action: 'up', velocity: 0.66, durationBeats: 0.23, choke: 'all', strumMs: 5 },
    ],
    drums: [
      { beat: 0.0, kind: 'kick', velocity: 0.82 },
      { beat: 0.0, kind: 'hat', velocity: 0.32 },
      { beat: 0.5, kind: 'hat', velocity: 0.22 },
      { beat: 1.0, kind: 'snare', velocity: 0.74 },
      { beat: 1.0, kind: 'hat', velocity: 0.3 },
      { beat: 1.5, kind: 'hat', velocity: 0.22 },
      { beat: 1.75, kind: 'kick', velocity: 0.58 },
      { beat: 2.0, kind: 'hat', velocity: 0.3 },
      { beat: 2.5, kind: 'kick', velocity: 0.76 },
      { beat: 2.5, kind: 'hat', velocity: 0.22 },
      { beat: 3.0, kind: 'snare', velocity: 0.76 },
      { beat: 3.0, kind: 'hat', velocity: 0.3 },
      { beat: 3.5, kind: 'hat', velocity: 0.24 },
    ],
  },

  // 6. ボサノバ（王道バチーダ：親指ベースは1・3拍を安定キープ、上声部は3本指同時摘まみでシンコペーション）
  {
    id: 'bossa',
    name: 'ボサノバ / カフェ風 (王道バチーダ)',
    shortName: 'ボサノバ',
    rhythmHint: 'Bass(1,3) + 和音(1,1a,2&,3&,4e)',
    hits: [
      // 親指ベース: 1拍目(0.0)と3拍目(2.0)を2拍ずつしっかり伸ばす（上声部のチョークに影響されない独立グループ！）
      { beat: 0.0, action: 'bass', velocity: 0.86, durationBeats: 1.92, choke: 'bass', strumMs: 0 },
      { beat: 2.0, action: 'bass', velocity: 0.8, durationBeats: 1.92, choke: 'bass', strumMs: 0 },

      // 上声部コンピング（同時摘まみ strumMs: 2ms、タイトに切ってボサノバ特有のバウンス感を出す）
      { beat: 0.0, action: 'upper', velocity: 0.74, durationBeats: 0.42, choke: 'upper', strumMs: 2 },
      { beat: 0.75, action: 'upper', velocity: 0.78, durationBeats: 0.62, choke: 'upper', strumMs: 2 },
      { beat: 1.5, action: 'upper', velocity: 0.72, durationBeats: 0.44, choke: 'upper', strumMs: 2 },
      { beat: 2.5, action: 'upper', velocity: 0.76, durationBeats: 0.46, choke: 'upper', strumMs: 2 },
      { beat: 3.25, action: 'upper', velocity: 0.74, durationBeats: 0.52, choke: 'upper', strumMs: 2 },
    ],
    drums: [
      // ボサノバ定番の柔らかキック (スルド風: 1, 1a, 3, 3a)
      { beat: 0.0, kind: 'kick', velocity: 0.66 },
      { beat: 1.75, kind: 'kick', velocity: 0.44 },
      { beat: 2.0, kind: 'kick', velocity: 0.64 },
      { beat: 3.75, kind: 'kick', velocity: 0.44 },
      // サイドスティック（リムクリック）のボサノバ・クラーベ
      { beat: 0.0, kind: 'rim', velocity: 0.52 },
      { beat: 0.75, kind: 'rim', velocity: 0.58 },
      { beat: 1.5, kind: 'rim', velocity: 0.54 },
      { beat: 2.5, kind: 'rim', velocity: 0.56 },
      { beat: 3.25, kind: 'rim', velocity: 0.52 },
      // 優しい8分シェイカー
      { beat: 0.0, kind: 'shaker', velocity: 0.24 },
      { beat: 0.5, kind: 'shaker', velocity: 0.16 },
      { beat: 1.0, kind: 'shaker', velocity: 0.22 },
      { beat: 1.5, kind: 'shaker', velocity: 0.16 },
      { beat: 2.0, kind: 'shaker', velocity: 0.24 },
      { beat: 2.5, kind: 'shaker', velocity: 0.16 },
      { beat: 3.0, kind: 'shaker', velocity: 0.22 },
      { beat: 3.5, kind: 'shaker', velocity: 0.16 },
    ],
  },

  // 7. 8ビート・アルペジオ（バラード定番の指弾き分散和音、余韻を重ねて美しく響かせる）
  {
    id: 'arpeggio-8',
    name: '8ビート・アルペジオ (バラード指弾き)',
    shortName: 'アルペジオ',
    rhythmHint: '♪ ベース→中→高→最上→中→高',
    hits: [
      { beat: 0.0, action: 'arp', arpIndex: 0, velocity: 0.88, durationBeats: 3.8, choke: 'all' },
      { beat: 0.5, action: 'arp', arpIndex: 1, velocity: 0.7, durationBeats: 1.8, choke: 'none' },
      { beat: 1.0, action: 'arp', arpIndex: 2, velocity: 0.75, durationBeats: 1.6, choke: 'none' },
      { beat: 1.5, action: 'arp', arpIndex: 3, velocity: 0.72, durationBeats: 1.5, choke: 'none' },
      { beat: 2.0, action: 'arp', arpIndex: 4, velocity: 0.82, durationBeats: 1.6, choke: 'none' },
      { beat: 2.5, action: 'arp', arpIndex: 2, velocity: 0.7, durationBeats: 1.4, choke: 'none' },
      { beat: 3.0, action: 'arp', arpIndex: 3, velocity: 0.74, durationBeats: 1.1, choke: 'none' },
      { beat: 3.5, action: 'arp', arpIndex: 1, velocity: 0.68, durationBeats: 0.7, choke: 'none' },
    ],
    drums: [
      { beat: 0.0, kind: 'kick', velocity: 0.55 },
      { beat: 2.0, kind: 'rim', velocity: 0.32 },
      { beat: 3.0, kind: 'shaker', velocity: 0.16 },
    ],
  },

  // 8. シャッフル / ブルース（3連跳ね、1拍頭を少し長め＋3連3つ目を短く跳ねる）
  {
    id: 'shuffle',
    name: 'シャッフル / ブルース (3連跳ね)',
    shortName: 'シャッフル',
    rhythmHint: 'D - u D - u D - u D - u',
    hits: [
      { beat: 0.0, action: 'down', velocity: 0.9, durationBeats: 0.58, choke: 'all', strumMs: 8 },
      { beat: 0.667, action: 'up', velocity: 0.66, durationBeats: 0.28, choke: 'all', strumMs: 5 },
      { beat: 1.0, action: 'down-high', velocity: 0.84, durationBeats: 0.56, choke: 'all', strumMs: 7 },
      { beat: 1.667, action: 'up', velocity: 0.66, durationBeats: 0.28, choke: 'all', strumMs: 5 },
      { beat: 2.0, action: 'down', velocity: 0.88, durationBeats: 0.58, choke: 'all', strumMs: 8 },
      { beat: 2.667, action: 'up', velocity: 0.66, durationBeats: 0.28, choke: 'all', strumMs: 5 },
      { beat: 3.0, action: 'down-high', velocity: 0.84, durationBeats: 0.56, choke: 'all', strumMs: 7 },
      { beat: 3.667, action: 'up', velocity: 0.68, durationBeats: 0.28, choke: 'all', strumMs: 5 },
    ],
    drums: [
      { beat: 0.0, kind: 'kick', velocity: 0.8 },
      { beat: 0.0, kind: 'hat', velocity: 0.34 },
      { beat: 0.667, kind: 'hat', velocity: 0.26 },
      { beat: 1.0, kind: 'snare', velocity: 0.74 },
      { beat: 1.0, kind: 'hat', velocity: 0.34 },
      { beat: 1.667, kind: 'hat', velocity: 0.26 },
      { beat: 2.0, kind: 'kick', velocity: 0.78 },
      { beat: 2.0, kind: 'hat', velocity: 0.34 },
      { beat: 2.667, kind: 'hat', velocity: 0.26 },
      { beat: 3.0, kind: 'snare', velocity: 0.76 },
      { beat: 3.0, kind: 'hat', velocity: 0.34 },
      { beat: 3.667, kind: 'hat', velocity: 0.26 },
    ],
  },
];

export const BEAT_PATTERN_MAP = new Map<BeatPatternId, BeatPatternDef>(
  BEAT_PATTERNS.map((p) => [p.id, p])
);
