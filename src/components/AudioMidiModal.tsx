import React, { useEffect, useState } from 'react';
import { Cable, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { GuitarTone, SampleLoadState, guitarSynth } from '../audio/guitarSynth';
import { MidiPortInfo, midiOut } from '../audio/midiOutput';

interface AudioMidiModalProps {
  isOpen: boolean;
  tone: GuitarTone;
  sampleState: SampleLoadState;
  onClose: () => void;
}

export const AudioMidiModal: React.FC<AudioMidiModalProps> = ({
  isOpen,
  tone,
  sampleState,
  onClose,
}) => {
  const [ports, setPorts] = useState<MidiPortInfo[]>(() => midiOut.getOutputs());
  const [selectedPort, setSelectedPort] = useState<string>(() =>
    midiOut.getSelectedPortId()
  );
  const [channel, setChannel] = useState<number>(() => midiOut.getChannel());
  const [muteInternal, setMuteInternal] = useState<boolean>(
    () => guitarSynth.muteInternalWhenMidi
  );
  const [reverb, setReverb] = useState<number>(() =>
    Math.round(guitarSynth.reverbAmount * 100)
  );
  const [midiError, setMidiError] = useState<string | null>(() => midiOut.lastError);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    const unsub = midiOut.subscribe(() => {
      setPorts(midiOut.getOutputs());
      setSelectedPort(midiOut.getSelectedPortId());
      setChannel(midiOut.getChannel());
      setMidiError(midiOut.lastError);
    });
    return unsub;
  }, []);

  if (!isOpen) return null;

  const handleScanMidi = async () => {
    setIsConnecting(true);
    await midiOut.connect();
    setPorts(midiOut.getOutputs());
    setMidiError(midiOut.lastError);
    setIsConnecting(false);
  };

  const isFileProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-title">
            <Cable size={18} />
            <span>音源・Web MIDI (LUNA / DAW 連携)</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* 1. 内蔵・生収録音源設定 */}
        <div className="modal-section">
          <div className="modal-sec-title">
            <SlidersHorizontal size={14} /> ブラウザ内蔵音源（生収録マルチサンプル）
          </div>
          <div className="modal-row">
            <span>現在の音色状態 ({tone}):</span>
            <span className={`sample-status-pill state-${sampleState}`}>
              {sampleState === 'ready'
                ? '生収録サンプル Ready'
                : sampleState === 'loading'
                ? '生サンプル読込中...'
                : sampleState === 'fallback'
                ? 'オフライン内蔵シンセ'
                : '待機中'}
            </span>
          </div>

          <div className="modal-row">
            <label>スタジオ・リバーブ量: {reverb}%</label>
            <input
              type="range"
              min={0}
              max={65}
              value={reverb}
              onChange={(e) => {
                const v = Number(e.target.value);
                setReverb(v);
                guitarSynth.setReverbAmount(v / 100);
              }}
            />
          </div>
        </div>

        {/* 2. Web MIDI 外部音源出力 (LUNA / Kontakt / Ample Guitar等) */}
        <div className="modal-section">
          <div className="modal-sec-title">
            <Cable size={14} /> リアルタイム MIDI 出力（LUNA・外部ギター音源を直接鳴らす）
          </div>

          {isFileProtocol && (
            <div className="modal-warn">
              現在 <code>file://</code> で開いています。Web MIDI を使う場合は、フォルダ内の{' '}
              <strong>ChordCraftを起動.bat</strong>（<code>http://localhost:4173</code>）から開いてください。
            </div>
          )}

          <div className="modal-row">
            <button
              type="button"
              className="btn-primary"
              onClick={handleScanMidi}
              disabled={isConnecting}
            >
              <RefreshCw size={14} /> MIDIポートを検出 / 再スキャン
            </button>
            <span className="modal-port-count">検出: {ports.length} ポート</span>
          </div>

          {midiError && <div className="modal-error">{midiError}</div>}

          <div className="modal-form-grid">
            <label>出力先 MIDI ポート</label>
            <select
              className="compact-select"
              value={selectedPort}
              onChange={(e) => midiOut.setSelectedPortId(e.target.value)}
            >
              <option value="">使わない（ブラウザ生収録音源で鳴らす）</option>
              {ports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.manufacturer ? `(${p.manufacturer})` : ''}
                </option>
              ))}
            </select>

            <label>MIDI チャンネル</label>
            <select
              className="compact-select"
              value={channel}
              onChange={(e) => midiOut.setChannel(Number(e.target.value))}
            >
              {Array.from({ length: 16 }, (_, i) => (
                <option key={i} value={i}>
                  Ch {i + 1}
                </option>
              ))}
            </select>
          </div>

          <label className="modal-checkbox">
            <input
              type="checkbox"
              checked={muteInternal}
              onChange={(e) => {
                setMuteInternal(e.target.checked);
                guitarSynth.muteInternalWhenMidi = e.target.checked;
              }}
            />
            <span>MIDI出力中はブラウザの内蔵音をミュート（LUNA側の音だけ鳴らす）</span>
          </label>

          <div className="modal-guide">
            <strong>LUNA で手持ちのギター音源を鳴らす手順（Windows）:</strong>
            <ol>
              <li>
                無料の仮想MIDIポート（<strong>loopMIDI</strong> など）でポートを1つ作成（例: <code>ChordCraft</code>）
              </li>
              <li>
                <strong>ChordCraftを起動.bat</strong> で <code>http://localhost:4173</code> を開き、上の「MIDIポートを検出」からそのポートを選択
              </li>
              <li>
                LUNA でギター音源の Instrument トラックを作り、MIDI 入力に同じポートを選んでモニターを ON にするだけ！
              </li>
            </ol>
            <p className="modal-guide-sub">
              ※ 仮想MIDIなしでも、各進行・コードブックの <strong>「MIDI保存」</strong> ボタンから <code>.mid</code> を書き出して LUNA へそのままドラッグ＆ドロップできます。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
