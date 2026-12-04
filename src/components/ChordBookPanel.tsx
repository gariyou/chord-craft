import React, { useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Drum,
  Image as ImageIcon,
  Play,
  Printer,
  Repeat,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { BEAT_PATTERNS, BeatPatternId } from '../audio/beatPatterns';
import { analyzeChord, formatChordName, getActiveNotes } from '../theory/chordEngine';
import { AccidentalMode, SlashStyle, TUNING_PRESETS } from '../theory/musicData';
import { SavedChordEntry } from '../types';
import { MiniDiagram } from './MiniDiagram';

interface ChordBookPanelProps {
  bookTitle: string;
  entries: SavedChordEntry[];
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  showDegreeOnDiagrams: boolean;
  isPlayingSeq: boolean;
  playingIndex: number | null;
  bpm: number;
  loopSeq: boolean;
  beatPattern: BeatPatternId;
  withDrums: boolean;
  onChangeBookTitle: (title: string) => void;
  onChangeBpm: (bpm: number) => void;
  onToggleLoop: () => void;
  onChangeBeatPattern: (pattern: BeatPatternId) => void;
  onToggleDrums: () => void;
  onTogglePlaySequence: () => void;
  onLoadEntry: (entry: SavedChordEntry) => void;
  onPlayEntry: (entry: SavedChordEntry) => void;
  onUpdateEntry: (id: string, patch: Partial<SavedChordEntry>) => void;
  onMoveEntry: (index: number, delta: -1 | 1) => void;
  onDuplicateEntry: (entry: SavedChordEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onExportPng: () => void;
  onExportMidi: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export const ChordBookPanel: React.FC<ChordBookPanelProps> = ({
  bookTitle,
  entries,
  accidentalMode,
  slashStyle,
  showDegreeOnDiagrams,
  isPlayingSeq,
  playingIndex,
  bpm,
  loopSeq,
  beatPattern,
  withDrums,
  onChangeBookTitle,
  onChangeBpm,
  onToggleLoop,
  onChangeBeatPattern,
  onToggleDrums,
  onTogglePlaySequence,
  onLoadEntry,
  onPlayEntry,
  onUpdateEntry,
  onMoveEntry,
  onDuplicateEntry,
  onDeleteEntry,
  onClearAll,
  onExportPng,
  onExportMidi,
  onExportJson,
  onImportJson,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="chordbook-panel">
      {/* ブックヘッダー＆エクスポート */}
      <div className="book-header-bar no-print">
        <input
          type="text"
          className="book-title-input"
          value={bookTitle}
          onChange={(e) => onChangeBookTitle(e.target.value)}
          placeholder="マイコードブックのタイトル..."
        />
        <div className="book-export-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onExportPng}
            disabled={entries.length === 0}
            title="コードチャートを高解像度PNG画像として保存"
          >
            <ImageIcon size={15} /> PNG保存
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={onExportMidi}
            disabled={entries.length === 0}
            title="現在のビート＆BPMのまま .mid ファイルで書き出し（LUNA等のDAWへドロップ可能）"
          >
            <Download size={15} /> MIDI保存
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => window.print()}
            disabled={entries.length === 0}
            title="印刷用レイアウトで印刷 / PDF保存"
          >
            <Printer size={15} /> 印刷
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={onExportJson}
            disabled={entries.length === 0}
            title="JSONファイルとしてバックアップ保存"
          >
            <Download size={15} /> JSON保存
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => fileInputRef.current?.click()}
            title="JSONファイルからコードブックを読み込む"
          >
            <Upload size={15} /> 読込
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJson(f);
              e.target.value = '';
            }}
          />
          {entries.length > 0 && (
            <button
              type="button"
              className="btn-danger-ghost"
              onClick={onClearAll}
              title="コードブックをすべてクリア"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* 印刷専用ヘッダー */}
      <div className="print-only-header">
        <h1>{bookTitle || 'My Chord Book'}</h1>
        <p>{entries.length} Chords • ChordCraft</p>
      </div>

      {/* 自動演奏コントロールバー */}
      <div className="seq-player-bar no-print">
        <button
          type="button"
          className={`btn-play-seq ${isPlayingSeq ? 'is-playing' : ''}`}
          onClick={onTogglePlaySequence}
          disabled={entries.length === 0}
        >
          {isPlayingSeq ? (
            <>
              <Square size={15} /> 停止
            </>
          ) : (
            <>
              <Play size={15} /> 進行を自動演奏
            </>
          )}
        </button>

        <div className="seq-control-group">
          <label className="seq-label">BPM {bpm}</label>
          <input
            type="range"
            min={50}
            max={180}
            value={bpm}
            onChange={(e) => onChangeBpm(Number(e.target.value))}
          />
        </div>

        <div className="seq-control-group">
          <select
            className="compact-select"
            value={beatPattern}
            onChange={(e) => onChangeBeatPattern(e.target.value as BeatPatternId)}
            title="自動演奏のビートパターン"
          >
            {BEAT_PATTERNS.map((bp) => (
              <option key={bp.id} value={bp.id}>
                {bp.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className={`btn-toggle-pill ${withDrums ? 'is-active' : ''}`}
          onClick={onToggleDrums}
          title="ビートに合わせた軽量ドラムをON/OFF"
        >
          <Drum size={14} /> ドラム {withDrums ? 'ON' : 'OFF'}
        </button>

        <button
          type="button"
          className={`btn-toggle-pill ${loopSeq ? 'is-active' : ''}`}
          onClick={onToggleLoop}
        >
          <Repeat size={14} /> ループ
        </button>
      </div>

      {/* コードカードグリッド */}
      {entries.length === 0 ? (
        <div className="empty-box no-print">
          まだコードが登録されていません。上の「ブックに追加」ボタンを押したコードだけがここに追加されます。
        </div>
      ) : (
        <div className="book-card-grid">
          {entries.map((entry, idx) => {
            const tuning =
              TUNING_PRESETS.find((t) => t.id === entry.tuningId) ?? TUNING_PRESETS[0];
            const activeNotes = getActiveNotes(entry.frets, tuning.strings, entry.capo);
            const matches = analyzeChord(activeNotes);
            const match =
              matches.find((m) => m.id === entry.selectedMatchId) ?? matches[0] ?? null;
            const autoName = match
              ? formatChordName(match, accidentalMode, slashStyle)
              : 'Custom';
            const isNowPlaying = playingIndex === idx;

            return (
              <div
                key={entry.id}
                className={`book-card ${isNowPlaying ? 'is-playing-now' : ''}`}
              >
                <div className="book-card-top">
                  <span className="book-card-num">#{idx + 1}</span>
                  <input
                    type="text"
                    className="book-card-title-input"
                    value={entry.title}
                    placeholder={autoName}
                    onChange={(e) => onUpdateEntry(entry.id, { title: e.target.value })}
                  />
                  <button
                    type="button"
                    className="icon-btn no-print"
                    onClick={() => onPlayEntry(entry)}
                    title="このコードを試聴"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>

                {match && (
                  <div className="book-card-sub">
                    <span>{match.tag}</span>
                    {entry.capo > 0 && <span>Capo {entry.capo}</span>}
                  </div>
                )}

                <div
                  className="book-card-diagram-wrap"
                  onClick={() => onLoadEntry(entry)}
                  title="クリックしてメイン指板に呼び出して編集"
                >
                  <MiniDiagram
                    frets={entry.frets}
                    tuningStrings={tuning.strings}
                    capo={entry.capo}
                    match={match}
                    accidentalMode={accidentalMode}
                    showDegree={showDegreeOnDiagrams}
                    width={174}
                    height={156}
                  />
                </div>

                <div className="book-card-meta no-print">
                  <select
                    className="beats-select"
                    value={entry.beats}
                    onChange={(e) =>
                      onUpdateEntry(entry.id, { beats: Number(e.target.value) })
                    }
                    title="拍数"
                  >
                    <option value={1}>1拍</option>
                    <option value={2}>2拍</option>
                    <option value={4}>4拍</option>
                    <option value={8}>8拍</option>
                  </select>
                  <input
                    type="text"
                    className="book-memo-input"
                    value={entry.memo}
                    placeholder="メモ (例: サビ頭)"
                    onChange={(e) => onUpdateEntry(entry.id, { memo: e.target.value })}
                  />
                </div>

                {entry.memo && <div className="print-only-memo">{entry.memo}</div>}

                <div className="book-card-actions no-print">
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={idx === 0}
                    onClick={() => onMoveEntry(idx, -1)}
                    title="左へ移動"
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={idx === entries.length - 1}
                    onClick={() => onMoveEntry(idx, 1)}
                    title="右へ移動"
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onDuplicateEntry(entry)}
                    title="複製"
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onDeleteEntry(entry.id)}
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
    </div>
  );
};
