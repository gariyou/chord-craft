import React, { useMemo, useState } from 'react';
import { Compass, Download, Drum, Play, Square, Volume2 } from 'lucide-react';
import { BEAT_PATTERNS, BeatPatternId } from '../audio/beatPatterns';
import {
  AccidentalMode,
  PitchClass,
  SlashStyle,
  formatPitchClass,
  mod12,
  preferFlatForRoot,
} from '../theory/musicData';
import {
  ChordProgressionPreset,
  PROGRESSION_PRESETS,
  ResolvedProgressionStep,
  resolveProgressionSteps,
} from '../theory/progressions';

interface ProgressionPanelProps {
  keyRoot: PitchClass;
  currentChordRoot: PitchClass;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  playingProgId: string | null;
  playingStepIndex: number | null;
  beatPattern: BeatPatternId;
  bpm: number;
  withDrums: boolean;
  onChangeBeatPattern: (pattern: BeatPatternId) => void;
  onChangeBpm: (bpm: number) => void;
  onToggleDrums: () => void;
  onChangeKeyRoot: (keyRoot: PitchClass) => void;
  onSelectStepChord: (
    rootPc: PitchClass,
    formulaId: string,
    bassPc: PitchClass | null
  ) => void;
  onTogglePlayProgression: (
    preset: ChordProgressionPreset,
    resolvedSteps: ResolvedProgressionStep[]
  ) => void;
  onExportProgressionMidi: (
    preset: ChordProgressionPreset,
    resolvedSteps: ResolvedProgressionStep[]
  ) => void;
}

const ALL_PCS: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const PROG_CATEGORIES: {
  id: 'all' | ChordProgressionPreset['category'];
  label: string;
}[] = [
  { id: 'all', label: 'すべて' },
  { id: 'jpop', label: 'J-POP定番' },
  { id: 'slash', label: '分数コード入り' },
  { id: 'citypop', label: 'シティポップ' },
  { id: 'rock', label: 'ポップス/ロック' },
  { id: 'jazz', label: 'ジャズ' },
];

const DIATONIC_TRIADS = [
  { degree: 'I', offset: 0, formulaId: 'maj', suffix: '' },
  { degree: 'IIm', offset: 2, formulaId: 'min', suffix: 'm' },
  { degree: 'IIIm', offset: 4, formulaId: 'min', suffix: 'm' },
  { degree: 'IV', offset: 5, formulaId: 'maj', suffix: '' },
  { degree: 'V', offset: 7, formulaId: 'maj', suffix: '' },
  { degree: 'VIm', offset: 9, formulaId: 'min', suffix: 'm' },
  { degree: 'VIIdim', offset: 11, formulaId: 'dim', suffix: 'dim' },
];

const DIATONIC_SEVENTHS = [
  { degree: 'Imaj7', offset: 0, formulaId: 'maj7', suffix: 'maj7' },
  { degree: 'IIm7', offset: 2, formulaId: 'm7', suffix: 'm7' },
  { degree: 'IIIm7', offset: 4, formulaId: 'm7', suffix: 'm7' },
  { degree: 'IVmaj7', offset: 5, formulaId: 'maj7', suffix: 'maj7' },
  { degree: 'V7', offset: 7, formulaId: '7', suffix: '7' },
  { degree: 'VIm7', offset: 9, formulaId: 'm7', suffix: 'm7' },
  { degree: 'VIIm7(b5)', offset: 11, formulaId: 'm7b5', suffix: 'm7(b5)' },
];

export const ProgressionPanel: React.FC<ProgressionPanelProps> = ({
  keyRoot,
  currentChordRoot,
  accidentalMode,
  slashStyle,
  playingProgId,
  playingStepIndex,
  beatPattern,
  bpm,
  withDrums,
  onChangeBeatPattern,
  onChangeBpm,
  onToggleDrums,
  onChangeKeyRoot,
  onSelectStepChord,
  onTogglePlayProgression,
  onExportProgressionMidi,
}) => {
  const [category, setCategory] = useState<'all' | ChordProgressionPreset['category']>('all');
  const [diatonicSeventh, setDiatonicSeventh] = useState<boolean>(false);

  const keyPrefersFlat = preferFlatForRoot(keyRoot, false);
  const keyName = formatPitchClass(keyRoot, accidentalMode, keyPrefersFlat);

  const filteredPresets = useMemo(() => {
    if (category === 'all') return PROGRESSION_PRESETS;
    return PROGRESSION_PRESETS.filter((p) => p.category === category);
  }, [category]);

  const diatonicList = diatonicSeventh ? DIATONIC_SEVENTHS : DIATONIC_TRIADS;

  return (
    <div className="progression-panel no-print">
      {/* キー選択ヘッダー */}
      <div className="prog-key-bar">
        <div className="prog-key-left">
          <div className="prog-key-title">
            <Compass size={16} />
            <span>キー (Key = {keyName} Major / {formatPitchClass(mod12(keyRoot + 9), accidentalMode, keyPrefersFlat)}m)</span>
          </div>
          <div className="prog-key-grid">
            {ALL_PCS.map((pc) => {
              const label = formatPitchClass(pc, accidentalMode, preferFlatForRoot(pc, false));
              return (
                <button
                  type="button"
                  key={`key-${pc}`}
                  className={`prog-key-btn ${keyRoot === pc ? 'is-active' : ''}`}
                  onClick={() => onChangeKeyRoot(pc)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="btn-secondary prog-sync-btn"
          onClick={() => onChangeKeyRoot(currentChordRoot)}
          title="現在選択しているコードのルート音をキーに設定"
        >
          今のルート({formatPitchClass(currentChordRoot, accidentalMode, preferFlatForRoot(currentChordRoot, false))})をキーにする
        </button>
      </div>

      {/* ダイアトニックコード一覧バー */}
      <div className="diatonic-bar">
        <div className="diatonic-head">
          <span className="diatonic-label">Key={keyName} のダイアトニックコード</span>
          <div className="diatonic-toggle">
            <button
              type="button"
              className={`seg-btn ${!diatonicSeventh ? 'is-active' : ''}`}
              onClick={() => setDiatonicSeventh(false)}
            >
              三和音
            </button>
            <button
              type="button"
              className={`seg-btn ${diatonicSeventh ? 'is-active' : ''}`}
              onClick={() => setDiatonicSeventh(true)}
            >
              四和音 (7th)
            </button>
          </div>
        </div>
        <div className="diatonic-chips">
          {diatonicList.map((d) => {
            const pc = mod12(keyRoot + d.offset);
            const noteName = formatPitchClass(pc, accidentalMode, keyPrefersFlat);
            const chordName = `${noteName}${d.suffix}`;
            return (
              <button
                type="button"
                key={d.degree}
                className="diatonic-chip"
                onClick={() => onSelectStepChord(pc, d.formulaId, null)}
                title={`クリックで ${chordName} (${d.degree}) を指板に表示＆試聴`}
              >
                <span className="dia-deg">{d.degree}</span>
                <span className="dia-chord">{chordName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 試奏ビート・BPM・ドラムバー */}
      <div className="beat-control-bar">
        <div className="beat-bar-left">
          <span className="beat-bar-label">試奏ビート:</span>
          <div className="beat-chip-list">
            {BEAT_PATTERNS.map((bp) => (
              <button
                type="button"
                key={bp.id}
                className={`beat-chip ${beatPattern === bp.id ? 'is-active' : ''}`}
                onClick={() => onChangeBeatPattern(bp.id)}
                title={`${bp.name} (${bp.rhythmHint})`}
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
            title="ビートに合わせた軽量ドラムをON/OFF"
          >
            <Drum size={14} /> ドラム {withDrums ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* カテゴリフィルタ */}
      <div className="prog-filter-row">
        <div className="category-tabs" style={{ marginBottom: 0 }}>
          {PROG_CATEGORIES.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`cat-tab ${category === c.id ? 'is-active' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <span className="prog-tip-text">
          ※ 各コードをクリックで指板に表示＆試聴（気に入ったら上の「ブックに追加」で登録できます）
        </span>
      </div>

      {/* 定番コード進行カード一覧 */}
      <div className="prog-card-grid">
        {filteredPresets.map((preset) => {
          const resolved = resolveProgressionSteps(
            keyRoot,
            preset.steps,
            accidentalMode,
            slashStyle
          );
          const isThisPlaying = playingProgId === preset.id;

          return (
            <div
              key={preset.id}
              className={`prog-card ${isThisPlaying ? 'is-playing' : ''}`}
            >
              <div className="prog-card-head">
                <div>
                  <div className="prog-card-title-row">
                    <span className="prog-card-name">{preset.name}</span>
                    <span className={`prog-cat-pill cat-${preset.category}`}>
                      {preset.categoryLabel}
                    </span>
                  </div>
                  <p className="prog-card-desc">{preset.description}</p>
                </div>

                <div className="prog-card-btns">
                  <button
                    type="button"
                    className={`prog-play-btn ${isThisPlaying ? 'is-playing' : ''}`}
                    onClick={() => onTogglePlayProgression(preset, resolved)}
                    title="この進行をギター音源で試聴（ブックには自動追加されません）"
                  >
                    {isThisPlaying ? (
                      <>
                        <Square size={13} /> 停止
                      </>
                    ) : (
                      <>
                        <Play size={13} /> 試聴
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="prog-midi-btn"
                    onClick={() => onExportProgressionMidi(preset, resolved)}
                    title="この進行とビートを .mid ファイルとして書き出し（LUNA等のDAWへドロップ可能）"
                  >
                    <Download size={12} /> MIDI
                  </button>
                </div>
              </div>

              <div className="prog-steps-row">
                {resolved.map((item, idx) => {
                  const isStepPlaying = isThisPlaying && playingStepIndex === idx;
                  const isSlash = item.bassPc !== null && item.bassPc !== item.rootPc;
                  return (
                    <React.Fragment key={`${preset.id}-${idx}`}>
                      <button
                        type="button"
                        className={`prog-step-chip ${isStepPlaying ? 'is-now' : ''} ${
                          isSlash ? 'is-slash' : ''
                        }`}
                        onClick={() =>
                          onSelectStepChord(item.rootPc, item.formulaId, item.bassPc)
                        }
                        title={`${item.step.degree} → ${item.chordName} (${item.step.beats}拍) — クリックで指板に表示`}
                      >
                        <span className="ps-degree">{item.step.degree}</span>
                        <span className="ps-chord">{item.chordName}</span>
                        <Volume2 size={10} className="ps-icon" />
                      </button>
                      {idx < resolved.length - 1 && (
                        <span className="prog-arrow">→</span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
