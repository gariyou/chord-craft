import {
  KeyMode,
  ParsedChord,
  createParsedChord,
} from './chordParser';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  mod12,
  preferFlatForRoot,
} from './musicData';

export type SongSection =
  | 'intro'
  | 'verse'
  | 'prechorus'
  | 'chorus'
  | 'bridge'
  | 'outro';

export type TargetSection = 'same' | SongSection;

export type AdvisorMood = 'all' | 'oudo' | 'emo' | 'citypop' | 'rock' | 'jazz';

export const SECTION_LABELS: Record<SongSection, string> = {
  intro: 'イントロ',
  verse: 'Aメロ',
  prechorus: 'Bメロ',
  chorus: 'サビ',
  bridge: 'Cメロ (ブリッジ)',
  outro: 'アウトロ',
};

export const TARGET_SECTION_LABELS: Record<TargetSection, string> = {
  same: '同じセクションの続き',
  intro: 'イントロへ',
  verse: 'Aメロへ繋ぐ',
  prechorus: 'Bメロへ繋ぐ',
  chorus: 'サビへ繋ぐ',
  bridge: 'Cメロへ繋ぐ',
  outro: 'アウトロで締める',
};

export const MOOD_LABELS: Record<AdvisorMood, string> = {
  all: 'バランスよく提案',
  oudo: 'J-POP王道',
  emo: '切ない・エモ',
  citypop: 'おしゃれ・シティポップ',
  rock: 'ロック・疾走感',
  jazz: 'ジャズ・大人っぽい',
};

export interface ProgressionDiagnosis {
  summary: string;
  lastChordAdvice: string;
  bassTrendLabel: string;
  sectionTip: string;
}

export interface ContinuationSuggestion {
  id: string;
  title: string;
  styleTag:
    | '王道'
    | '分数ベース'
    | 'エモ・切ない'
    | 'シティポップ'
    | 'セクション転換'
    | '転調'
    | 'ジャズ'
    | 'ロック';
  mood: Exclude<AdvisorMood, 'all'>;
  chords: ParsedChord[];
  reasoning: string;
  score: number;
  modulationHint?: string;
}

export interface AdvisorResult {
  diagnosis: ProgressionDiagnosis;
  suggestions: ContinuationSuggestion[];
}

interface ChordSpec {
  rootOff: number;
  formulaId: string;
  bassOff?: number;
  beats?: number;
}

function getSectionTip(current: SongSection, target: TargetSection): string {
  if (target === 'chorus') {
    return 'サビ前（Bメロ末尾）のセオリー：最後は V7 や IV/V（分数ドミナント）で緊張を最大化し、サビ頭の I・IVmaj7・VIm で一気に解放すると強いフックが生まれます。';
  }
  if (target === 'prechorus') {
    return 'Aメロ→Bメロのセオリー：トニック(I)中心のAメロから視点を変えるため、IVmaj7 や VIm7 始まり、または I7（セカンダリードミナント）でBメロ頭の IV を呼び込むと自然に場面転換できます。';
  }
  if (target === 'bridge') {
    return 'Cメロ（ブリッジ）のセオリー：ここまでと景色を変えるため、平行短調(VIm)や同主短調の借用和音(bVI / bVII / IVm6)を混ぜるとドラマチックな対比が作れます。';
  }
  if (target === 'outro') {
    return 'アウトロ終止のセオリー：IVmaj7 → IVm6 → Imaj9（アーメン終止の切な版）や、IIm7 → IV/V → I6/9 のように緊張を優しく解きながらトニックへ着地させると余韻が残ります。';
  }
  if (current === 'verse') {
    return 'Aメロ展開のセオリー：メロディを聴かせるパートなので、過度な転調を避けつつベースライン下降（V/VII, VIm7/V等）や代理コードで滑らかに循環させると心地よくなります。';
  }
  if (current === 'prechorus') {
    return 'Bメロ展開のセオリー：IV や IIm7 で浮遊感を作り、徐々にベース音を上昇（IV → V → VIm や IV → #IVm7(b5) → V）させるとサビに向けた期待感が高まります。';
  }
  if (current === 'chorus') {
    return 'サビ展開のセオリー：前半で強い推進力（王道進行・小室進行・丸サ進行）を作り、後半は偽終止(V→VIm)やセカンダリードミナント(III7→VIm)で感情のピークを伸ばします。';
  }
  if (current === 'intro') {
    return 'イントロのセオリー：曲の顔になる2〜4小節の印象的なフックを作り、最後は V7 や IV/V で少し開いてAメロ頭の I へスムーズに渡します。';
  }
  return '機能和声（T：安定 → SD：広がり → D：緊張 → T：解決）の流れと、隣接するベース音の滑らかな繋がりを意識するとプロらしい進行になります。';
}

function analyzeBassTrend(
  chords: ParsedChord[],
  accidentalMode: AccidentalMode,
  keyFlat: boolean
): { trend: 'descending' | 'ascending' | 'static' | 'mixed' | 'none'; label: string } {
  if (chords.length < 2) {
    return { trend: 'none', label: '2コード以上入力するとベースラインの動きも解析します。' };
  }
  const recent = chords.slice(-3);
  const diffs: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    let d = mod12(recent[i].bassPc - recent[i - 1].bassPc);
    if (d > 6) d -= 12; // -5..+6 の最短音程差
    diffs.push(d);
  }
  const names = recent
    .map((c) => formatPitchClass(c.bassPc, accidentalMode, keyFlat))
    .join(' → ');

  if (diffs.every((d) => d === 0)) {
    return {
      trend: 'static',
      label: `ペダルベース（${names}）で緊張感を溜めています。次はベース音を大きく動かすと爽快に解放されます。`,
    };
  }
  if (diffs.every((d) => d < 0 && d >= -3)) {
    return {
      trend: 'descending',
      label: `ベース音が滑らかに下降中（${names}）。このまま半音〜全音下へ降りる分数コード（クリシェ）を続けると極上の流れになります。`,
    };
  }
  if (diffs.every((d) => d > 0 && d <= 3)) {
    return {
      trend: 'ascending',
      label: `ベース音が上昇中（${names}）。高揚感が出ているので、このまま V や I へ駆け上がる展開がハマります。`,
    };
  }
  return {
    trend: 'mixed',
    label: `ベース音の動き（${names}）は跳躍を交えた安定したルート進行です。`,
  };
}

/**
 * 途中までのコード進行とキー・セクションから、現在の診断と「続きの進行案」を複数考察して返す
 */
export function adviseNextProgressions(params: {
  chords: ParsedChord[];
  keyRoot: PitchClass;
  keyMode: KeyMode;
  currentSection: SongSection;
  targetSection: TargetSection;
  mood: AdvisorMood;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
}): AdvisorResult {
  const {
    chords,
    keyRoot,
    keyMode,
    currentSection,
    targetSection,
    mood,
    accidentalMode,
    slashStyle,
  } = params;

  const keyFlat = preferFlatForRoot(keyRoot, keyMode === 'minor');
  const keyLabel = `${formatPitchClass(keyRoot, accidentalMode, keyFlat)} ${
    keyMode === 'major' ? 'Major' : 'Minor'
  }`;

  const buildChords = (specs: ChordSpec[], keyShift = 0): ParsedChord[] => {
    const effKey = mod12(keyRoot + keyShift);
    return specs.map((sp, i) =>
      createParsedChord(
        mod12(effKey + sp.rootOff),
        sp.formulaId,
        sp.bassOff !== undefined ? mod12(effKey + sp.bassOff) : null,
        keyRoot, // 元のキーからのディグリーも把握しやすいよう元キー基準
        keyMode,
        accidentalMode,
        slashStyle,
        sp.beats ?? 4,
        `sug_${i}`
      )
    );
  };

  const last = chords.length > 0 ? chords[chords.length - 1] : null;
  const bassInfo = analyzeBassTrend(chords, accidentalMode, keyFlat);
  const sectionTip = getSectionTip(currentSection, targetSection);

  // 診断テキスト構築
  let summary = '';
  let lastChordAdvice = '';

  if (!last) {
    summary = `Key = ${keyLabel} の「${SECTION_LABELS[currentSection]}」の書き出し候補を提案します。`;
    lastChordAdvice =
      '上の入力欄に途中までのコードを1つ以上入れると、最後のコードの機能とベースラインを踏まえてピンポイントに続きを考察します。';
  } else {
    const degSeq = chords.map((c) => c.degreeLabel).join(' → ');
    summary = `Key = ${keyLabel} で ${chords.length}コード（${degSeq}）を解析しました。`;

    if (last.func === 'T') {
      lastChordAdvice = `末尾が「${last.displayName} (${last.degreeLabel} / ${last.funcLabel})」で安定状態。次はサブドミナント(IV / IIm)で広げるか、ベース下降の分数コードで推進力を付けると自然です。`;
    } else if (last.func === 'SD') {
      lastChordAdvice = `末尾が「${last.displayName} (${last.degreeLabel} / ${last.funcLabel})」で広がりが出た状態。V や IV/V でピークを作るか、IVm6・III7 で切なく色付けするとグッと惹きつけられます。`;
    } else if (last.func === 'D') {
      lastChordAdvice = `末尾が「${last.displayName} (${last.degreeLabel} / ${last.funcLabel})」で強い解決欲求があります。王道の I 解決、エモい VIm への偽終止、あるいは IVmaj7 への爽やかな着地が効果的です。`;
    } else if (last.func === 'SDm') {
      lastChordAdvice = `末尾が「${last.displayName} (${last.degreeLabel} / 借用サブドミナントマイナー)」で切ない色彩が出ています。I への美しいアーメン解決や、IIIm7 → VIm7 への流れが絶品です。`;
    } else if (last.func === 'SecD') {
      lastChordAdvice = `末尾が「${last.displayName} (${last.degreeLabel} / ${last.funcLabel})」。狙った解決先（完全4度上のコード）へ素直に着地させると極めて気持ちよく繋がります！`;
    } else {
      lastChordAdvice = `末尾「${last.displayName} (${last.degreeLabel})」から滑らかにダイアトニックへ戻す展開と、さらに都会的に伸ばす展開の両面で考察しました。`;
    }
  }

  const rawSuggestions: ContinuationSuggestion[] = [];
  const pushSug = (s: ContinuationSuggestion) => {
    // 入力の末尾と1個目のコードが完全一致してしまう不自然なダブりを回避
    if (
      last &&
      s.chords.length > 0 &&
      s.chords[0].rootPc === last.rootPc &&
      s.chords[0].bassPc === last.bassPc &&
      s.chords[0].formulaId === last.formulaId
    ) {
      return;
    }
    rawSuggestions.push(s);
  };

  const lastRootOff = last ? last.rootOffsetInKey : -1;
  const lastBassOff = last ? last.bassOffsetInKey : -1;
  const lastFunc = last ? last.func : null;

  // =========================================================================
  // MAJOR KEY 考察ルール
  // =========================================================================
  if (keyMode === 'major') {
    // --- 1. セクション転換専用ルール（最優先） ---
    if (targetSection === 'chorus') {
      // サビ前盛り上げ（ドミナント保留）
      pushSug({
        id: 'to-chorus-oudo',
        title: 'サビ頭へ爆発させる王道ドミナント保留',
        styleTag: 'セクション転換',
        mood: 'oudo',
        chords: buildChords(
          lastRootOff === 5
            ? [
                { rootOff: 7, formulaId: 'maj', bassOff: 5 },
                { rootOff: 4, formulaId: 'm7' },
                { rootOff: 2, formulaId: 'm7' },
                { rootOff: 5, formulaId: 'maj', bassOff: 7 },
              ]
            : [
                { rootOff: 5, formulaId: 'maj7' },
                { rootOff: 2, formulaId: 'm7' },
                { rootOff: 5, formulaId: 'maj', bassOff: 7 },
                { rootOff: 7, formulaId: '7' },
              ]
        ),
        reasoning:
          'Bメロの最後を IV/V → V7 でしっかり溜めることで、サビ頭の I や IVmaj7 に入った瞬間の解放感が最大化します。',
        score: 98,
      });

      // サビ前・切ないサブドミナントマイナー溜め
      pushSug({
        id: 'to-chorus-sdm',
        title: '切なさを極める IVm6 → V7sus4 サビ繋ぎ',
        styleTag: 'エモ・切ない',
        mood: 'emo',
        chords: buildChords([
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 5, formulaId: 'm6' },
          { rootOff: 7, formulaId: '7sus4' },
          { rootOff: 7, formulaId: '7' },
        ]),
        reasoning:
          'IVmaj7 から半音下がる IVm6 を挟んで胸を締め付けてから、V7sus4 → V7 でサビへ一気に駆け上がるJ-POP屈指の名展開です。',
        score: 95,
      });

      // 半音上転調サビ（+1キー）への橋渡し！
      const nextKeyName = formatPitchClass(
        mod12(keyRoot + 1),
        accidentalMode,
        preferFlatForRoot(mod12(keyRoot + 1), false)
      );
      pushSug({
        id: 'to-chorus-mod-up1',
        title: `ラスサビ向け：半音上転調 (Key=${nextKeyName}) への橋渡し`,
        styleTag: '転調',
        mood: 'oudo',
        chords: [
          ...buildChords([
            { rootOff: 8, formulaId: 'maj' },
            { rootOff: 10, formulaId: 'maj' },
          ]),
          ...buildChords(
            [
              { rootOff: 5, formulaId: 'maj', bassOff: 7 },
              { rootOff: 0, formulaId: 'maj' },
            ],
            1
          ),
        ],
        reasoning: `bVI → bVII から新キー(Key=${nextKeyName})の分数ドミナント(IV/V)を経由し、そのまま半音上のトニックへ劇的に転調してサビ頭へ突入します！`,
        modulationHint: `後半から Key=${nextKeyName} (+1半音) へ転調`,
        score: 92,
      });
    }

    if (targetSection === 'prechorus') {
      pushSug({
        id: 'to-pre-secd',
        title: 'I7 でBメロ頭の IVmaj7 を呼び込む王道転換',
        styleTag: 'セクション転換',
        mood: 'oudo',
        chords: buildChords([
          { rootOff: 0, formulaId: '7' },
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 7, formulaId: 'maj', bassOff: 5 },
          { rootOff: 4, formulaId: 'm7' },
        ]),
        reasoning:
          'Aメロの終わりに I7（セカンダリードミナント）を差し込むと、自然に「場面が切り替わった！」感覚が生まれてBメロ頭の IVmaj7 に吸い込まれます。',
        score: 96,
      });

      pushSug({
        id: 'to-pre-climb',
        title: 'ベース上昇で期待感を煽るBメロ導入',
        styleTag: '分数ベース',
        mood: 'citypop',
        chords: buildChords([
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 6, formulaId: 'm7b5' },
          { rootOff: 7, formulaId: '7sus4' },
          { rootOff: 4, formulaId: '7', bassOff: 8 },
        ]),
        reasoning:
          'IV → #IVm7(b5) → V → III7/#V とベースが半音ずつ上昇していくことで、Bメロらしい緊張と高揚感がグッと生まれます。',
        score: 93,
      });
    }

    if (targetSection === 'bridge') {
      pushSug({
        id: 'to-bridge-modal',
        title: 'bVI → bVII で一気に景色を変えるCメロ展開',
        styleTag: 'セクション転換',
        mood: 'rock',
        chords: buildChords([
          { rootOff: 8, formulaId: 'maj7' },
          { rootOff: 10, formulaId: 'maj' },
          { rootOff: 0, formulaId: 'maj' },
          { rootOff: 7, formulaId: 'maj', bassOff: 11 },
        ]),
        reasoning:
          '同主短調から借りた bVImaj7 → bVII を使うことで、A/B/サビとはまったく違う映画的で壮大な空気感のCメロへ切り替えられます。',
        score: 96,
      });
    }

    if (targetSection === 'outro') {
      pushSug({
        id: 'to-outro-amen',
        title: '余韻が美しい IVmaj7 → IVm6 → Imaj9 終止',
        styleTag: 'エモ・切ない',
        mood: 'emo',
        chords: buildChords([
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 5, formulaId: 'm6' },
          { rootOff: 0, formulaId: 'maj9', beats: 8 },
        ]),
        reasoning:
          'サブドミナントマイナー(IVm6)から Imaj9 へ優しく溶ける定番エンディング。切なさと温かさが同時に残ります。',
        score: 97,
      });

      pushSug({
        id: 'to-outro-69',
        title: '洗練された IIm9 → IVmaj7/V → I6/9 終止',
        styleTag: 'シティポップ',
        mood: 'citypop',
        chords: buildChords([
          { rootOff: 2, formulaId: 'm9' },
          { rootOff: 5, formulaId: 'maj7', bassOff: 7 },
          { rootOff: 0, formulaId: '6_9', beats: 8 },
        ]),
        reasoning:
          '都会的な分数ドミナントから 6/9 コードに着地させることで、ボサノバやシティポップのようなお洒落な後味で曲を締められます。',
        score: 94,
      });
    }

    // --- 2. 最後のコードの機能＆ベース音に応じたピンポイント接続 ---
    // セカンダリードミナントからの自然な解決
    if (lastFunc === 'SecD') {
      if (lastRootOff === 4) {
        // III7 の後 -> VIm7 解決 + 丸サ継続
        pushSug({
          id: 'secd-iii7-resolve',
          title: 'III7 → VIm7 へ解決＆丸サ風クリシェ展開',
          styleTag: 'シティポップ',
          mood: 'citypop',
          chords: buildChords([
            { rootOff: 9, formulaId: 'm7' },
            { rootOff: 7, formulaId: 'm7', beats: 2 },
            { rootOff: 0, formulaId: '7', beats: 2 },
            { rootOff: 5, formulaId: 'maj7' },
          ]),
          reasoning:
            'III7 の強い引力を VIm7 で気持ちよく受け止め、Vm7 → I7 のツーファイブで次の IVmaj7 へ滑らかに繋ぐ超定番の都会的グルーヴです。',
          score: 96,
        });
      } else if (lastRootOff === 0) {
        // I7 の後 -> IVmaj7 解決
        pushSug({
          id: 'secd-i7-resolve',
          title: 'I7 → IVmaj7 へ鮮やかに解決する王道展開',
          styleTag: '王道',
          mood: 'oudo',
          chords: buildChords([
            { rootOff: 5, formulaId: 'maj7' },
            { rootOff: 7, formulaId: 'maj', bassOff: 5 },
            { rootOff: 4, formulaId: 'm7' },
            { rootOff: 9, formulaId: 'm7' },
          ]),
          reasoning:
            'I7 が呼び込んだ IVmaj7 へ着地し、そのまま V/IV → IIIm7 → VIm7 と王道進行の流れに乗せる鉄板ルートです。',
          score: 95,
        });
      } else if (lastRootOff === 9) {
        // VI7 の後 -> IIm7 → V7 → I
        pushSug({
          id: 'secd-vi7-resolve',
          title: 'VI7 → IIm7 → IV/V → Imaj7 循環解決',
          styleTag: 'ジャズ',
          mood: 'jazz',
          chords: buildChords([
            { rootOff: 2, formulaId: 'm9' },
            { rootOff: 5, formulaId: 'maj', bassOff: 7 },
            { rootOff: 0, formulaId: 'maj9' },
          ]),
          reasoning:
            'VI7 の緊張を IIm9 で受け止め、分数ドミナント経由で Imaj9 へ帰着する黄金の循環進行です。',
          score: 95,
        });
      } else if (lastRootOff === 2) {
        // II7 の後 -> V7sus4 → V7 → I
        pushSug({
          id: 'secd-ii7-resolve',
          title: 'II7 → IV/V → V7 → I の明るいドミナント連鎖',
          styleTag: '王道',
          mood: 'oudo',
          chords: buildChords([
            { rootOff: 5, formulaId: 'maj', bassOff: 7 },
            { rootOff: 7, formulaId: '7' },
            { rootOff: 0, formulaId: 'maj' },
          ]),
          reasoning:
            'II7（ドッペルドミナント）の明るさを受けて V へ進み、トニックへ爽快に着地します。',
          score: 94,
        });
      }
    }

    // ベース下降ライン継続（分数コードの醍醐味！）
    if (lastBassOff === 0) {
      pushSug({
        id: 'bass-desc-from-1',
        title: 'ベース下降クリシェ (V/VII → VIm7 → VIm7/V → IVmaj7)',
        styleTag: '分数ベース',
        mood: 'oudo',
        chords: buildChords([
          { rootOff: 7, formulaId: 'maj', bassOff: 11 },
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 9, formulaId: 'm7', bassOff: 7 },
          { rootOff: 5, formulaId: 'maj7' },
        ]),
        reasoning:
          '今のベース音(I)から VII → VI → V → IV とスケールに沿って滑らかに下降する、J-POPバラードや弾き語りで無敵の分数ベースラインです。',
        score: bassInfo.trend === 'descending' ? 95 : 90,
      });
    } else if (lastBassOff === 9) {
      pushSug({
        id: 'bass-desc-from-6',
        title: 'ベース下降継続 (VIm7/V → IVmaj7 → I/III → IIm7/V)',
        styleTag: '分数ベース',
        mood: 'emo',
        chords: buildChords([
          { rootOff: 9, formulaId: 'm7', bassOff: 7 },
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 0, formulaId: 'maj', bassOff: 4 },
          { rootOff: 2, formulaId: 'm7', bassOff: 7 },
        ]),
        reasoning:
          'ベース音 VI から V → IV → III と一歩ずつ降りていき、IIm7/V で綺麗に折り返す叙情的な分数進行です。',
        score: 94,
      });
    } else if (lastBassOff === 7) {
      pushSug({
        id: 'bass-desc-from-5',
        title: 'Vベースから着地＆折り返し (IVmaj7 → I/III → IIm7 → IV/V)',
        styleTag: '分数ベース',
        mood: 'oudo',
        chords: buildChords([
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 0, formulaId: 'maj', bassOff: 4 },
          { rootOff: 2, formulaId: 'm7' },
          { rootOff: 5, formulaId: 'maj', bassOff: 7 },
        ]),
        reasoning:
          'ベース音 V から IV → III → II と滑らかに下降を続け、最後に IV/V で再び次へ渡すカノン型の美しい接続です。',
        score: 93,
      });
    } else if (lastBassOff === 5) {
      pushSug({
        id: 'bass-from-4-pedal',
        title: 'Fペダル＆下降分数 (V/IV → IIIm7 → VIm7 → IIm7/V)',
        styleTag: '分数ベース',
        mood: 'citypop',
        chords: buildChords([
          { rootOff: 7, formulaId: 'maj', bassOff: 5 },
          { rootOff: 4, formulaId: 'm7' },
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 2, formulaId: 'm7', bassOff: 7 },
        ]),
        reasoning:
          'ベース音を IV に据え置いたまま上声部だけ V に変える「V/IV」は、一瞬で切なく洗練されたJ-POP／シティポップ感を出せます。',
        score: 93,
      });
    }

    // 汎用：王道・エモ・シティポップ・ロック・ジャズ（最後のコードに合わせて最適化）
    if (lastFunc === 'D') {
      pushSug({
        id: 'from-d-deceptive',
        title: 'VIm7 への偽終止でドラマを伸ばすエモ展開',
        styleTag: 'エモ・切ない',
        mood: 'emo',
        chords: buildChords([
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 5, formulaId: 'm6' },
          { rootOff: 0, formulaId: 'maj9' },
        ]),
        reasoning:
          'ドミナントから I へすぐ終わらず VIm7 に裏切る（偽終止）ことで、切なさと物語性をもう一段伸ばしてから着地できます。',
        score: 92,
      });

      pushSug({
        id: 'from-d-royal-launch',
        title: 'トニック解決から新フレーズへ (I → V/VII → VIm7 → IV)',
        styleTag: '王道',
        mood: 'oudo',
        chords: buildChords([
          { rootOff: 0, formulaId: 'maj' },
          { rootOff: 7, formulaId: 'maj', bassOff: 11 },
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 5, formulaId: 'maj7' },
        ]),
        reasoning:
          'ドミナントを I でスッキリ解決させ、そのまま軽やかなポップス定番4コードへ繋ぐ王道パターンです。',
        score: 90,
      });
    } else if (lastFunc === 'SD') {
      pushSug({
        id: 'from-sd-oudo',
        title: '王道進行へ繋ぐ (V → IIIm7 → VIm7 → IIm7)',
        styleTag: '王道',
        mood: 'oudo',
        chords: buildChords([
          { rootOff: 7, formulaId: 'maj' },
          { rootOff: 4, formulaId: 'm7' },
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 2, formulaId: 'm7' },
        ]),
        reasoning:
          'サブドミナントの広がりから V → IIIm7 → VIm7 と抜ける、メロディが乗せやすく最も安定感のある王道進行です。',
        score: 91,
      });

      pushSug({
        id: 'from-sd-marusa',
        title: 'III7 を差し込む丸サ・シティポップ展開',
        styleTag: 'シティポップ',
        mood: 'citypop',
        chords: buildChords([
          { rootOff: 4, formulaId: '7' },
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 7, formulaId: 'm7', beats: 2 },
          { rootOff: 0, formulaId: '7', beats: 2 },
        ]),
        reasoning:
          'サブドミナントから直接 III7 へ進むことで一気に大人っぽいグルーヴが生まれ、VIm7 → Vm7 → I7 で極上のループに繋がります。',
        score: 91,
      });

      pushSug({
        id: 'from-sd-sdm',
        title: 'IVm6 借用で胸を締め付ける泣きの解決',
        styleTag: 'エモ・切ない',
        mood: 'emo',
        chords: buildChords([
          { rootOff: 5, formulaId: 'm6' },
          { rootOff: 4, formulaId: 'm7' },
          { rootOff: 9, formulaId: 'm7' },
          { rootOff: 2, formulaId: 'm9' },
        ]),
        reasoning:
          '長3度が半音下がる IVm6 の哀愁を挟んで IIIm7 → VIm7 へ着地させる、バラード屈指の泣きコード展開です。',
        score: 90,
      });
    } else {
      // T / SDm / Empty からの定番展開
      pushSug({
        id: 'from-t-oudo',
        title: '王道進行 (IVmaj7 → V → IIIm7 → VIm7)',
        styleTag: '王道',
        mood: 'oudo',
        chords: buildChords([
          { rootOff: 5, formulaId: 'maj7' },
          { rootOff: 7, formulaId: 'maj' },
          { rootOff: 4, formulaId: 'm7' },
          { rootOff: 9, formulaId: 'm7' },
        ]),
        reasoning:
          'トニックから IVmaj7 へ気持ちよく視界を開き、J-POP最定番の感動的な流れへ乗せる万能ルートです。',
        score: 88,
      });

      pushSug({
        id: 'from-t-citypop',
        title: 'シティポップおしゃれ進行 (IIm9 → IVmaj7/V → Imaj9 → VI7)',
        styleTag: 'シティポップ',
        mood: 'citypop',
        chords: buildChords([
          { rootOff: 2, formulaId: 'm9' },
          { rootOff: 5, formulaId: 'maj7', bassOff: 7 },
          { rootOff: 0, formulaId: 'maj9' },
          { rootOff: 9, formulaId: '7_sharp9_b13' },
        ]),
        reasoning:
          '9thと分数ドミナントで都会的な透明感を出しつつ、末尾の VI7(#9,b13) で次の IIm へ色気たっぷりに引き込みます。',
        score: 87,
      });
    }

    // ロック系・ジャズ系の個性案も常に候補に用意
    pushSug({
      id: 'major-rock-b7',
      title: 'ロック疾走感 (bVII → IV → I → V)',
      styleTag: 'ロック',
      mood: 'rock',
      chords: buildChords([
        { rootOff: 10, formulaId: 'maj' },
        { rootOff: 5, formulaId: 'maj' },
        { rootOff: 0, formulaId: 'maj' },
        { rootOff: 7, formulaId: 'maj' },
      ]),
      reasoning:
        'ミクソリディアン由来の bVII を噛ませることで、ギターストローク映えする力強く抜けの良いロック感が出ます。',
      score: 83,
    });

    pushSug({
      id: 'major-jazz-subv',
      title: 'ジャズ裏コード解決 (IIm9 → bII7(#11) → Imaj9)',
      styleTag: 'ジャズ',
      mood: 'jazz',
      chords: buildChords([
        { rootOff: 2, formulaId: 'm9' },
        { rootOff: 1, formulaId: '7_sharp11' },
        { rootOff: 0, formulaId: 'maj9' },
      ]),
      reasoning:
        'V7 の代わりに裏コード(bII7#11)を置くことで、ベース音が II → bII → I と半音ずつ滑らかに着地する大人のジャズ解決になります。',
      score: 84,
    });
  } else {
    // =========================================================================
    // MINOR KEY 考察ルール
    // =========================================================================
    if (targetSection === 'chorus') {
      pushSug({
        id: 'minor-to-chorus',
        title: 'マイナーサビ前の緊迫ドミナント (IVm7 → IIm7(b5) → V7(b9,b13))',
        styleTag: 'セクション転換',
        mood: 'emo',
        chords: buildChords([
          { rootOff: 5, formulaId: 'm7' },
          { rootOff: 2, formulaId: 'm7b5' },
          { rootOff: 7, formulaId: '7sus4' },
          { rootOff: 7, formulaId: '7b9b13' },
        ]),
        reasoning:
          'ハーモニックマイナー由来の IIm7(b5) → V7(b9,b13) でドラマチックに緊張を高め、サビ頭の Im や bVImaj7 へ爆発させます。',
        score: 97,
      });
    }

    pushSug({
      id: 'minor-oudo',
      title: '哀愁マイナー王道 (bVI → bVII → Im → V7)',
      styleTag: '王道',
      mood: 'oudo',
      chords: buildChords([
        { rootOff: 8, formulaId: 'maj7' },
        { rootOff: 10, formulaId: 'maj' },
        { rootOff: 0, formulaId: 'm7' },
        { rootOff: 7, formulaId: '7' },
      ]),
      reasoning:
        'アニソン・ボカロ・ロックで大人気の疾走感あるマイナー進行。力強さと切なさのバランスが抜群です。',
      score: 92,
    });

    pushSug({
      id: 'minor-cliche',
      title: 'マイナー・ベース下降クリシェ (Im → Im/VII → Im7/bVII → bVImaj7)',
      styleTag: '分数ベース',
      mood: 'emo',
      chords: buildChords([
        { rootOff: 0, formulaId: 'min', bassOff: 11 },
        { rootOff: 0, formulaId: 'm7', bassOff: 10 },
        { rootOff: 8, formulaId: 'maj7' },
        { rootOff: 7, formulaId: '7' },
      ]),
      reasoning:
        'ベース音が半音ずつ降りていく（I → VII → bVII → bVI）定番のマイナークリシェ。妖艶でシネマティックな雰囲気になります。',
      score: 91,
    });

    pushSug({
      id: 'minor-relative-bright',
      title: '平行長調(bIII)へ一瞬抜けて光を差す展開',
      styleTag: 'シティポップ',
      mood: 'citypop',
      chords: buildChords([
        { rootOff: 5, formulaId: 'm7' },
        { rootOff: 10, formulaId: '7' },
        { rootOff: 3, formulaId: 'maj7' },
        { rootOff: 8, formulaId: 'maj7' },
      ]),
      reasoning:
        '暗いマイナーの中に bVII7 → bIIImaj7（平行長調のトニック）を挟むと、パッと霧が晴れるような爽やかなコントラストが生まれます。',
      score: 89,
    });

    pushSug({
      id: 'minor-jazz-251',
      title: 'マイナー・ツーファイブワン (IIm7(b5) → V7(#9,b13) → Im9)',
      styleTag: 'ジャズ',
      mood: 'jazz',
      chords: buildChords([
        { rootOff: 2, formulaId: 'm7b5' },
        { rootOff: 7, formulaId: '7_sharp9_b13' },
        { rootOff: 0, formulaId: 'm9' },
      ]),
      reasoning:
        'ジャズ／R&B の王道マイナー解決。オルタードテンション V7(#9,b13) から Im9 へ艶っぽく着地します。',
      score: 88,
    });

    pushSug({
      id: 'minor-rock-andalusian',
      title: 'アンダルシア下降 (Im → bVII → bVI → V7)',
      styleTag: 'ロック',
      mood: 'rock',
      chords: buildChords([
        { rootOff: 10, formulaId: 'maj' },
        { rootOff: 8, formulaId: 'maj' },
        { rootOff: 7, formulaId: '7' },
        { rootOff: 0, formulaId: 'min' },
      ]),
      reasoning:
        'スパニッシュかつ情熱的な下降ライン。ロックギターのアルペジオや強ストロークに強烈に映えます。',
      score: 86,
    });
  }

  // ムード指定によるブースト＆重複整理
  const scored = rawSuggestions.map((s) => {
    let finalScore = s.score;
    if (mood !== 'all') {
      if (s.mood === mood) finalScore += 22;
      else finalScore -= 6;
    }
    return { ...s, score: finalScore };
  });

  scored.sort((a, b) => b.score - a.score);

  // 最大6案に絞る
  return {
    diagnosis: {
      summary,
      lastChordAdvice,
      bassTrendLabel: bassInfo.label,
      sectionTip,
    },
    suggestions: scored.slice(0, 6),
  };
}
