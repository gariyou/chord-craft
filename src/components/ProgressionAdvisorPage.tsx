import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  Drum,
  Eraser,
  Guitar,
  Lightbulb,
  Play,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import { BEAT_PATTERNS, BeatPatternId } from '../audio/beatPatterns';
import { GuitarTone, guitarSynth } from '../audio/guitarSynth';
import { CHORD_FORMULAS, FORMULA_MAP } from '../theory/chordFormulas';
import { getActiveNotes } from '../theory/chordEngine';
import {
  KeyMode,
  ParsedChord,
  createParsedChord,
  parseChordProgressionText,
} from '../theory/chordParser';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  mod12,
  preferFlatForRoot,
} from '../theory/musicData';
import {
  AdvisorMood,
  ContinuationSuggestion,
  MOOD_LABELS,
  SECTION_LABELS,
  SongSection,
  TARGET_SECTION_LABELS,
  TargetSection,
  adviseNextProgressions,
} from '../theory/progressionAdvisor';
import { generateVoicings } from '../theory/voicingGenerator';
import { exportProgressionToMidiFile } from '../utils/midiExport';

interface SavedSectionSlot {
  id: string;
  section: SongSection;
  keyRoot: PitchClass;
  keyMode: KeyMode;
  chords: ParsedChord[];
}

interface ProgressionAdvisorPageProps {
  tuningStrings: readonly number[];
  capo: number;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  tone: GuitarTone;
  beatPattern: BeatPatternId;
  bpm: number;
  withDrums: boolean;
  onChangeBeatPattern: (pattern: BeatPatternId) => void;
  onChangeBpm: (bpm: number) => void;
  onToggleDrums: () => void;
  onInspectChordOnFretboard: (
    rootPc: PitchClass,
    formulaId: string,
    bassPc: PitchClass | null
  ) => void;
  onNotify: (msg: string) => void;
}

const ALL_PCS: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const SECTIONS: SongSection[] = [
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'outro',
];
const TARGET_SECTIONS: TargetSection[] = [
  'same',
  'verse',
  'prechorus',
  'chorus',
  'bridge',
  'outro',
];
const MOODS: AdvisorMood[] = ['all', 'oudo', 'emo', 'citypop', 'rock', 'jazz'];

const EXAMPLE_STARTERS: {
  label: string;
  keyRoot: PitchClass;
  keyMode: KeyMode;
  section: SongSection;
  target: TargetSection;
  text: string;
}[] = [
  {
    label: 'Aメロ途中 (C - G/B - Am7)',
    keyRoot: 0,
    keyMode: 'major',
    section: 'verse',
    target: 'same',
    text: 'C - G/B - Am7',
  },
  {
    label: 'Bメロ→サビ前 (Fmaj7 - G/F - Em7 - Am7)',
    keyRoot: 0,
    keyMode: 'major',
    section: 'prechorus',
    target: 'chorus',
    text: 'Fmaj7 - G/F - Em7 - Am7',
  },
  {
    label: 'Key=G シティポップ途中 (Cmaj7 - B7)',
    keyRoot: 7,
    keyMode: 'major',
    section: 'chorus',
    target: 'same',
    text: 'Cmaj7 - B7',
  },
  {
    label: 'マイナーロック (Am - F - G)',
    keyRoot: 9,
    keyMode: 'minor',
    section: 'prechorus',
    target: 'chorus',
    text: 'Am - F - G',
  },
];

export const ProgressionAdvisorPage: React.FC<ProgressionAdvisorPageProps> = ({
  tuningStrings,
  capo,
  accidentalMode,
  slashStyle,
  tone,
  beatPattern,
  bpm,
  withDrums,
  onChangeBeatPattern,
  onChangeBpm,
  onToggleDrums,
  onInspectChordOnFretboard,
  onNotify,
}) => {
  const [keyRoot, setKeyRoot] = useState<PitchClass>(0); // C
  const [keyMode, setKeyMode] = useState<KeyMode>('major');
  const [currentSection, setCurrentSection] = useState<SongSection>('prechorus');
  const [targetSection, setTargetSection] = useState<TargetSection>('chorus');
  const [mood, setMood] = useState<AdvisorMood>('all');
  const [inputText, setInputText] = useState<string>('C - G/B - Am7');

  // 曲全体セクション構成リスト
  const [songSections, setSongSections] = useState<SavedSectionSlot[]>([]);

  // 試奏状態
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingChordIndex, setPlayingChordIndex] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const cfgRef = useRef({ bpm, beatPattern, withDrums, tone });
  useEffect(() => {
    cfgRef.current = { bpm, beatPattern, withDrums, tone };
  }, [bpm, beatPattern, withDrums, tone]);

  const stopPlayback = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    guitarSynth.stopAll();
    setPlayingId(null);
    setPlayingChordIndex(null);
  }, []);

  useEffect(() => stopPlayback, [stopPlayback]);

  // 入力進行をパース
  const { chords: inputChords, invalidTokens } = useMemo(
    () =>
      parseChordProgressionText(
        inputText,
        keyRoot,
        keyMode,
        accidentalMode,
        slashStyle
      ),
    [inputText, keyRoot, keyMode, accidentalMode, slashStyle]
  );

  // 考察＆続きの提案を算出
  const advisorResult = useMemo(
    () =>
      adviseNextProgressions({
        chords: inputChords,
        keyRoot,
        keyMode,
        currentSection,
        targetSection,
        mood,
        accidentalMode,
        slashStyle,
      }),
    [
      inputChords,
      keyRoot,
      keyMode,
      currentSection,
      targetSection,
      mood,
      accidentalMode,
      slashStyle,
    ]
  );

  // ワンタップ入力用パレット（現在のキーのダイアトニック＋定番分数・借用）
  const quickPalette = useMemo(() => {
    const specs: { rootOff: number; formulaId: string; bassOff?: number }[] =
      keyMode === 'major'
        ? [
            { rootOff: 0, formulaId: 'maj' },
            { rootOff: 2, formulaId: 'm7' },
            { rootOff: 4, formulaId: 'm7' },
            { rootOff: 5, formulaId: 'maj7' },
            { rootOff: 7, formulaId: 'maj' },
            { rootOff: 9, formulaId: 'm7' },
            { rootOff: 11, formulaId: 'm7b5' },
            // 定番分数＆借用
            { rootOff: 7, formulaId: 'maj', bassOff: 11 },
            { rootOff: 5, formulaId: 'maj', bassOff: 7 },
            { rootOff: 9, formulaId: 'm7', bassOff: 7 },
            { rootOff: 0, formulaId: 'maj', bassOff: 4 },
            { rootOff: 4, formulaId: '7' },
            { rootOff: 5, formulaId: 'm6' },
            { rootOff: 10, formulaId: 'maj' },
          ]
        : [
            { rootOff: 0, formulaId: 'm7' },
            { rootOff: 2, formulaId: 'm7b5' },
            { rootOff: 3, formulaId: 'maj7' },
            { rootOff: 5, formulaId: 'm7' },
            { rootOff: 7, formulaId: '7' },
            { rootOff: 8, formulaId: 'maj7' },
            { rootOff: 10, formulaId: 'maj' },
            { rootOff: 0, formulaId: 'min', bassOff: 11 },
            { rootOff: 0, formulaId: 'm7', bassOff: 10 },
            { rootOff: 7, formulaId: '7b9b13' },
          ];

    return specs.map((sp, i) =>
      createParsedChord(
        mod12(keyRoot + sp.rootOff),
        sp.formulaId,
        sp.bassOff !== undefined ? mod12(keyRoot + sp.bassOff) : null,
        keyRoot,
        keyMode,
        accidentalMode,
        slashStyle,
        4,
        `pal_${i}`
      )
    );
  }, [keyRoot, keyMode, accidentalMode, slashStyle]);

  const chordToMidis = useCallback(
    (ch: ParsedChord): number[] => {
      const f = FORMULA_MAP.get(ch.formulaId) ?? CHORD_FORMULAS[0];
      const voicings = generateVoicings(
        ch.rootPc,
        f,
        tuningStrings,
        capo,
        ch.isSlash ? ch.bassPc : null,
        3
      );
      const targetFrets = voicings[0]?.frets ?? [];
      return getActiveNotes(targetFrets, tuningStrings, capo).map((n) => n.midi);
    },
    [tuningStrings, capo]
  );

  const auditionSingleChord = useCallback(
    (ch: ParsedChord) => {
      const midis = chordToMidis(ch);
      if (midis.length > 0) {
        guitarSynth.playChord(midis, { style: 'strum-down', tone });
      }
    },
    [chordToMidis, tone]
  );

  // 任意のコード列を定番ビートで通し試奏（ドリフト補正付き）
  const togglePlayChordList = useCallback(
    (id: string, list: ParsedChord[]) => {
      if (playingId === id) {
        stopPlayback();
        return;
      }
      stopPlayback();
      if (list.length === 0) return;

      setPlayingId(id);

      const playAt = (idx: number, scheduledAtMs: number) => {
        if (idx >= list.length) {
          stopPlayback();
          return;
        }
        const ch = list[idx];
        setPlayingChordIndex(idx);
        const midis = chordToMidis(ch);
        const cfg = cfgRef.current;
        const durationMs = (60 / cfg.bpm) * ch.beats * 1000;

        guitarSynth.playBeatSpan(midis, {
          patternId: cfg.beatPattern,
          bpm: cfg.bpm,
          beats: ch.beats,
          tone: cfg.tone,
          withDrums: cfg.withDrums,
        });

        const nextTargetMs = scheduledAtMs + durationMs;
        const waitMs = Math.max(10, nextTargetMs - performance.now());
        timerRef.current = window.setTimeout(() => {
          playAt(idx + 1, nextTargetMs);
        }, waitMs);
      };

      playAt(0, performance.now());
    },
    [playingId, stopPlayback, chordToMidis]
  );

  const appendChordName = (name: string) => {
    const trimmed = inputText.trim();
    setInputText(trimmed ? `${trimmed} - ${name}` : name);
  };

  const handlePopLastChord = () => {
    if (inputChords.length === 0) return;
    const next = inputChords.slice(0, -1).map((c) => c.displayName).join(' - ');
    setInputText(next);
  };

  const handleAdoptSuggestion = (sug: ContinuationSuggestion) => {
    const added = sug.chords.map((c) => c.displayName).join(' - ');
    const trimmed = inputText.trim();
    setInputText(trimmed ? `${trimmed} - ${added}` : added);
    onNotify(`「${sug.title}」を進行に追加しました`);
  };

  const handleExportListMidi = (name: string, list: ParsedChord[]) => {
    if (list.length === 0) return;
    const bars = list.map((ch) => ({
      label: ch.displayName,
      midis: chordToMidis(ch),
      beats: ch.beats,
    }));
    exportProgressionToMidiFile(name, bars, bpm, beatPattern);
    onNotify(`MIDIファイル (.mid) を書き出しました`);
  };

  const handleSaveCurrentSection = () => {
    if (inputChords.length === 0) {
      onNotify('先にコードを入力してください');
      return;
    }
    const slot: SavedSectionSlot = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      section: currentSection,
      keyRoot,
      keyMode,
      chords: inputChords,
    };
    setSongSections((prev) => [...prev, slot]);
    onNotify(`「${SECTION_LABELS[currentSection]}」を曲構成に保存しました`);
  };

  const allSongChords = useMemo(
    () => songSections.flatMap((s) => s.chords),
    [songSections]
  );

  const handleCopySongText = async () => {
    if (songSections.length === 0) return;
    const lines = songSections.map((s) => {
      const kName = formatPitchClass(
        s.keyRoot,
        accidentalMode,
        preferFlatForRoot(s.keyRoot, s.keyMode === 'minor')
      );
      const prog = s.chords.map((c) => c.displayName).join(' - ');
      const degs = s.chords.map((c) => c.degreeLabel).join(' - ');
      return `[${SECTION_LABELS[s.section]} | Key=${kName}${s.keyMode === 'minor' ? 'm' : ''}]\n${prog}\n(${degs})`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      onNotify('曲構成のコード進行をクリップボードにコピーしました');
    } catch {
      onNotify('コピーに失敗しました');
    }
  };

  return (
    <div className="advisor-page no-print">
      {/* 上部：入力＆条件設定カード */}
      <section className="advisor-card">
        <div className="advisor-header">
          <div className="advisor-title-group">
            <Lightbulb size={20} className="advisor-icon" />
            <div>
              <h2 className="advisor-title">コード進行 推測ラボ</h2>
              <p className="advisor-sub">
                途中までのコード進行・キー・セクションから、機能和声とベースラインをもとに「その先の展開」を考察します
              </p>
            </div>
          </div>

          <div className="advisor-examples">
            <span className="adv-ex-label">サンプル入力:</span>
            {EXAMPLE_STARTERS.map((ex) => (
              <button
                type="button"
                key={ex.label}
                className="preset-mini-btn"
                onClick={() => {
                  stopPlayback();
                  setKeyRoot(ex.keyRoot);
                  setKeyMode(ex.keyMode);
                  setCurrentSection(ex.section);
                  setTargetSection(ex.target);
                  setInputText(ex.text);
                }}
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>

        {/* 条件設定グリッド：キー・セクション・繋ぎ先・テイスト */}
        <div className="advisor-controls-grid">
          <div className="adv-ctrl-box">
            <div className="adv-ctrl-label">1. 曲のキー (Key)</div>
            <div className="adv-key-row">
              <div className="adv-key-grid">
                {ALL_PCS.map((pc) => (
                  <button
                    type="button"
                    key={`ak-${pc}`}
                    className={`adv-mini-btn ${keyRoot === pc ? 'is-active' : ''}`}
                    onClick={() => setKeyRoot(pc)}
                  >
                    {formatPitchClass(
                      pc,
                      accidentalMode,
                      preferFlatForRoot(pc, keyMode === 'minor')
                    )}
                  </button>
                ))}
              </div>
              <div className="adv-mode-toggle">
                <button
                  type="button"
                  className={`seg-btn ${keyMode === 'major' ? 'is-active' : ''}`}
                  onClick={() => setKeyMode('major')}
                >
                  Major
                </button>
                <button
                  type="button"
                  className={`seg-btn ${keyMode === 'minor' ? 'is-active' : ''}`}
                  onClick={() => setKeyMode('minor')}
                >
                  Minor
                </button>
              </div>
            </div>
          </div>

          <div className="adv-ctrl-box">
            <div className="adv-ctrl-label">2. いま作っているセクション</div>
            <div className="adv-pill-wrap">
              {SECTIONS.map((sec) => (
                <button
                  type="button"
                  key={sec}
                  className={`adv-pill ${currentSection === sec ? 'is-active' : ''}`}
                  onClick={() => setCurrentSection(sec)}
                >
                  {SECTION_LABELS[sec]}
                </button>
              ))}
            </div>
          </div>

          <div className="adv-ctrl-box">
            <div className="adv-ctrl-label">3. どこへ繋げたい？</div>
            <div className="adv-pill-wrap">
              {TARGET_SECTIONS.map((t) => (
                <button
                  type="button"
                  key={t}
                  className={`adv-pill target ${targetSection === t ? 'is-active' : ''}`}
                  onClick={() => setTargetSection(t)}
                >
                  {TARGET_SECTION_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="adv-ctrl-box">
            <div className="adv-ctrl-label">4. 狙いたい雰囲気</div>
            <div className="adv-pill-wrap">
              {MOODS.map((m) => (
                <button
                  type="button"
                  key={m}
                  className={`adv-pill mood ${mood === m ? 'is-active' : ''}`}
                  onClick={() => setMood(m)}
                >
                  {MOOD_LABELS[m]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 途中までのコード進行入力 */}
        <div className="adv-input-section">
          <div className="adv-input-head">
            <span className="adv-ctrl-label">
              5. 途中までのコード進行（テキスト入力 または 下のボタンをタップ）
            </span>
            <div className="adv-input-actions">
              <button
                type="button"
                className="mini-tool-btn"
                onClick={() => togglePlayChordList('input', inputChords)}
                disabled={inputChords.length === 0}
              >
                {playingId === 'input' ? (
                  <>
                    <Square size={13} /> 停止
                  </>
                ) : (
                  <>
                    <Play size={13} /> 途中まで試奏
                  </>
                )}
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                onClick={handleSaveCurrentSection}
                disabled={inputChords.length === 0}
                title="このセクションを下部の曲構成シートに保存"
              >
                <Save size={13} /> 曲構成に保存
              </button>
              <button
                type="button"
                className="mini-tool-btn"
                onClick={handlePopLastChord}
                disabled={inputChords.length === 0}
              >
                <Undo2 size={13} /> 1つ戻す
              </button>
              <button
                type="button"
                className="mini-tool-btn danger"
                onClick={() => {
                  stopPlayback();
                  setInputText('');
                }}
                disabled={!inputText}
              >
                <Eraser size={13} /> クリア
              </button>
            </div>
          </div>

          <input
            type="text"
            className="adv-text-input"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="例: C - G/B - Am7 - Am7/G  (スペースやハイフン区切り、分数コード・7th・9th対応)"
          />

          {invalidTokens.length > 0 && (
            <div className="adv-parse-warn">
              認識できなかった表記: {invalidTokens.join(', ')}
            </div>
          )}

          {/* ワンタップ追加パレット（スマホでも超入力しやすい） */}
          <div className="adv-palette-row">
            <span className="adv-pal-label">ワンタップ追加:</span>
            <div className="adv-palette-chips">
              {quickPalette.map((ch) => (
                <button
                  type="button"
                  key={ch.id}
                  className={`adv-pal-btn ${ch.isSlash ? 'is-slash' : ''}`}
                  onClick={() => {
                    appendChordName(ch.displayName);
                    auditionSingleChord(ch);
                  }}
                  title={`${ch.degreeLabel} (${ch.funcLabel})`}
                >
                  <span className="ap-deg">{ch.degreeLabel}</span>
                  <span className="ap-name">{ch.displayName}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 解析済みコードチップ列 */}
          {inputChords.length > 0 && (
            <div className="adv-parsed-strip">
              {inputChords.map((ch, idx) => (
                <React.Fragment key={ch.id}>
                  <button
                    type="button"
                    className={`adv-chord-chip func-${ch.func} ${
                      playingId === 'input' && playingChordIndex === idx ? 'is-now' : ''
                    }`}
                    onClick={() => auditionSingleChord(ch)}
                    title={`${ch.displayName} (${ch.degreeLabel} / ${ch.funcLabel}) — クリックで試聴`}
                  >
                    <span className="acc-deg">{ch.degreeLabel}</span>
                    <span className="acc-name">{ch.displayName}</span>
                    <span className="acc-func">{ch.func}</span>
                  </button>
                  {idx < inputChords.length - 1 && (
                    <ArrowRight size={13} className="adv-arrow-icon" />
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 診断＆ビートバー */}
      <section className="advisor-diagnosis-card">
        <div className="diag-grid">
          <div className="diag-item">
            <span className="diag-badge">進行の診断</span>
            <p className="diag-main">{advisorResult.diagnosis.summary}</p>
            <p className="diag-sub">{advisorResult.diagnosis.lastChordAdvice}</p>
          </div>
          <div className="diag-item">
            <span className="diag-badge bass">ベースライン & セクション指針</span>
            <p className="diag-main">{advisorResult.diagnosis.bassTrendLabel}</p>
            <p className="diag-sub">{advisorResult.diagnosis.sectionTip}</p>
          </div>
        </div>

        {/* 試奏ビート・BPM・ドラムバー */}
        <div className="beat-control-bar" style={{ marginTop: 10 }}>
          <div className="beat-bar-left">
            <span className="beat-bar-label">試奏ビート:</span>
            <div className="beat-chip-list">
              {BEAT_PATTERNS.map((bp) => (
                <button
                  type="button"
                  key={bp.id}
                  className={`beat-chip ${beatPattern === bp.id ? 'is-active' : ''}`}
                  onClick={() => onChangeBeatPattern(bp.id)}
                >
                  {bp.shortName}
                </button>
              ))}
            </div>
          </div>
          <div className="beat-bar-right">
            <div className="seq-control-group">
              <label className="seq-label">BPM {bpm}</label>
              <input
                type="range"
                min={60}
                max={180}
                value={bpm}
                onChange={(e) => onChangeBpm(Number(e.target.value))}
              />
            </div>
            <button
              type="button"
              className={`btn-toggle-pill ${withDrums ? 'is-active' : ''}`}
              onClick={onToggleDrums}
            >
              <Drum size={14} /> ドラム {withDrums ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </section>

      {/* 続きのコード進行・考察提案カード */}
      <section className="advisor-suggestions-section">
        <div className="adv-sec-heading">
          <Sparkles size={17} />
          <span>この先のコード進行 考察案 ({advisorResult.suggestions.length}パターン)</span>
        </div>

        <div className="adv-sug-grid">
          {advisorResult.suggestions.map((sug) => {
            const combined = [...inputChords, ...sug.chords];
            const isThisPlaying = playingId === sug.id;
            const inputLen = inputChords.length;

            return (
              <div
                key={sug.id}
                className={`adv-sug-card ${isThisPlaying ? 'is-playing' : ''}`}
              >
                <div className="adv-sug-head">
                  <div>
                    <div className="adv-sug-title-row">
                      <span className={`adv-style-tag tag-${sug.mood}`}>
                        {sug.styleTag}
                      </span>
                      <h3 className="adv-sug-title">{sug.title}</h3>
                    </div>
                    {sug.modulationHint && (
                      <div className="adv-mod-pill">{sug.modulationHint}</div>
                    )}
                  </div>

                  <div className="adv-sug-btns">
                    <button
                      type="button"
                      className={`prog-play-btn ${isThisPlaying ? 'is-playing' : ''}`}
                      onClick={() => togglePlayChordList(sug.id, combined)}
                      title="途中までの進行＋この続きを繋げて試奏"
                    >
                      {isThisPlaying ? (
                        <>
                          <Square size={13} /> 停止
                        </>
                      ) : (
                        <>
                          <Play size={13} /> 繋げて試奏
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn-accent adv-adopt-btn"
                      onClick={() => handleAdoptSuggestion(sug)}
                      title="この続きを今の進行に追加して、さらに先を考察する"
                    >
                      <Plus size={14} /> 採用
                    </button>
                    <button
                      type="button"
                      className="prog-midi-btn"
                      onClick={() =>
                        handleExportListMidi(`advisor_${sug.id}`, combined)
                      }
                      title="途中まで＋続きを .mid ファイルで書き出し"
                    >
                      <Download size={12} /> MIDI
                    </button>
                  </div>
                </div>

                {/* 途中まで(薄) → 提案の続き(濃) */}
                <div className="adv-sug-flow">
                  {inputChords.slice(-2).map((ch, idx) => {
                    const realIdx = Math.max(0, inputLen - 2) + idx;
                    const isNow = isThisPlaying && playingChordIndex === realIdx;
                    return (
                      <React.Fragment key={`ctx-${ch.id}-${idx}`}>
                        <button
                          type="button"
                          className={`adv-flow-chip is-context ${isNow ? 'is-now' : ''}`}
                          onClick={() => auditionSingleChord(ch)}
                        >
                          <span className="af-deg">{ch.degreeLabel}</span>
                          <span className="af-name">{ch.displayName}</span>
                        </button>
                        <ArrowRight size={12} className="adv-arrow-icon" />
                      </React.Fragment>
                    );
                  })}

                  {sug.chords.map((ch, idx) => {
                    const realIdx = inputLen + idx;
                    const isNow = isThisPlaying && playingChordIndex === realIdx;
                    return (
                      <React.Fragment key={`${sug.id}-${idx}`}>
                        <button
                          type="button"
                          className={`adv-flow-chip is-proposed ${
                            ch.isSlash ? 'is-slash' : ''
                          } ${isNow ? 'is-now' : ''}`}
                          onClick={() => auditionSingleChord(ch)}
                          onDoubleClick={() =>
                            onInspectChordOnFretboard(
                              ch.rootPc,
                              ch.formulaId,
                              ch.isSlash ? ch.bassPc : null
                            )
                          }
                          title={`${ch.displayName} (${ch.degreeLabel}) — クリックで試聴 / ダブルクリックで指板表示`}
                        >
                          <span className="af-deg">{ch.degreeLabel}</span>
                          <span className="af-name">{ch.displayName}</span>
                          <Volume2 size={10} className="af-icon" />
                        </button>
                        {idx < sug.chords.length - 1 && (
                          <ArrowRight size={12} className="adv-arrow-icon" />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                <p className="adv-sug-reason">{sug.reasoning}</p>

                <div className="adv-sug-footer">
                  <button
                    type="button"
                    className="adv-link-btn"
                    onClick={() => {
                      const first = sug.chords[0];
                      if (first) {
                        onInspectChordOnFretboard(
                          first.rootPc,
                          first.formulaId,
                          first.isSlash ? first.bassPc : null
                        );
                      }
                    }}
                  >
                    <Guitar size={13} /> 先頭コードを指板で確認
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* セクション別・曲構成シート */}
      <section className="advisor-card">
        <div className="adv-song-head">
          <div className="adv-sec-heading" style={{ marginBottom: 0 }}>
            <Save size={16} />
            <span>曲全体のセクション構成シート ({songSections.length}セクション)</span>
          </div>
          <div className="adv-song-actions">
            <button
              type="button"
              className={`prog-play-btn ${playingId === 'full-song' ? 'is-playing' : ''}`}
              disabled={allSongChords.length === 0}
              onClick={() => togglePlayChordList('full-song', allSongChords)}
            >
              {playingId === 'full-song' ? (
                <>
                  <Square size={13} /> 停止
                </>
              ) : (
                <>
                  <Play size={13} /> 全曲通し試奏
                </>
              )}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={allSongChords.length === 0}
              onClick={() => handleExportListMidi('my-song-structure', allSongChords)}
            >
              <Download size={14} /> 全曲 MIDI 保存
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={songSections.length === 0}
              onClick={handleCopySongText}
            >
              <Copy size={14} /> テキストコピー
            </button>
          </div>
        </div>

        {songSections.length === 0 ? (
          <div className="empty-box" style={{ marginTop: 10 }}>
            上の「曲構成に保存」を押すと、Aメロ・Bメロ・サビごとのコード進行をここに並べて全曲通し試奏や LUNA 用 MIDI 書き出しができます。
          </div>
        ) : (
          <div className="adv-song-list">
            {songSections.map((slot) => {
              const kName = formatPitchClass(
                slot.keyRoot,
                accidentalMode,
                preferFlatForRoot(slot.keyRoot, slot.keyMode === 'minor')
              );
              return (
                <div key={slot.id} className="adv-song-row">
                  <div className="adv-song-row-meta">
                    <span className="adv-song-sec-badge">
                      {SECTION_LABELS[slot.section]}
                    </span>
                    <span className="adv-song-key">
                      Key={kName}
                      {slot.keyMode === 'minor' ? 'm' : ''}
                    </span>
                  </div>
                  <div className="adv-song-row-chords">
                    {slot.chords.map((c, i) => (
                      <span key={`${slot.id}-${i}`} className="adv-song-chord-pill">
                        <em>{c.degreeLabel}</em> {c.displayName}
                      </span>
                    ))}
                  </div>
                  <div className="adv-song-row-btns">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => togglePlayChordList(slot.id, slot.chords)}
                      title="このセクションを試奏"
                    >
                      {playingId === slot.id ? (
                        <Square size={14} />
                      ) : (
                        <Play size={14} />
                      )}
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() =>
                        setSongSections((prev) => prev.filter((s) => s.id !== slot.id))
                      }
                      title="削除"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
