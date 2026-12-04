import { midiToFrequency } from '../theory/musicData';
import {
  BEAT_PATTERN_MAP,
  BeatPatternId,
  ChokeGroup,
  DrumKind,
} from './beatPatterns';
import { midiOut } from './midiOutput';

export type GuitarTone = 'acoustic' | 'nylon' | 'clean' | 'jazz' | 'piano';
export type PlayStyle = 'strum-down' | 'strum-up' | 'arpeggio';
export type SampleLoadState = 'idle' | 'loading' | 'ready' | 'fallback';

interface ActiveVoice {
  src: AudioScheduledSourceNode;
  gain: GainNode;
  group: 'bass' | 'upper';
}

const CDN_BASE =
  'https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/MusyngKite';

const TONE_TO_SOUNDFONT: Record<GuitarTone, string> = {
  acoustic: 'acoustic_guitar_steel',
  nylon: 'acoustic_guitar_nylon',
  clean: 'electric_guitar_clean',
  jazz: 'electric_guitar_jazz',
  piano: 'acoustic_grand_piano',
};

// 3半音おきの13サンプル（最大±1半音シフトなので原音の艶を保ったまま超高速ロード）
const ANCHOR_MIDIS = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76];
const FLAT_FILE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function midiToFileName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${FLAT_FILE_NAMES[pc]}${oct}`;
}

class GuitarSynthEngine {
  private ctx: AudioContext | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private activeNodes = new Set<AudioScheduledSourceNode>();
  private activeVoices = new Set<ActiveVoice>();
  private scheduledTimers: number[] = [];

  private sampleBank = new Map<GuitarTone, Map<number, AudioBuffer>>();
  private loadStates = new Map<GuitarTone, SampleLoadState>();
  private loadingPromises = new Map<GuitarTone, Promise<void>>();
  private stateListeners = new Set<() => void>();

  public muteInternalWhenMidi = true;
  public reverbAmount = 0.24;

  public subscribeState(fn: () => void): () => void {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  private emitState(): void {
    for (const fn of this.stateListeners) fn();
  }

  public getLoadState(tone: GuitarTone): SampleLoadState {
    return this.loadStates.get(tone) ?? 'idle';
  }

  public setReverbAmount(amount: number): void {
    this.reverbAmount = Math.max(0, Math.min(0.7, amount));
    if (this.wetGain && this.ctx) {
      this.wetGain.gain.setTargetAtTime(this.reverbAmount, this.ctx.currentTime, 0.03);
    }
  }

  /**
   * Android / iOS モバイルブラウザの最初のユーザー操作で AudioContext を確実にアンロックする
   */
  public unlockAudio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    try {
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  private createStudioReverbIR(ctx: AudioContext): AudioBuffer {
    const rate = ctx.sampleRate;
    const duration = 1.2;
    const length = Math.floor(rate * duration);
    const ir = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / rate;
        const env = Math.pow(1 - i / length, 2.9) * Math.exp(-t * 2.8);
        const white = Math.random() * 2 - 1;
        lp = lp * 0.58 + white * 0.42;
        data[i] = lp * env * 0.6;
      }
      const er1 = Math.floor(rate * (ch === 0 ? 0.014 : 0.019));
      const er2 = Math.floor(rate * (ch === 0 ? 0.031 : 0.027));
      if (er1 < length) data[er1] += 0.32;
      if (er2 < length) data[er2] += 0.2;
    }
    return ir;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      const masterOut = this.ctx.createGain();
      masterOut.gain.value = 0.9;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.94;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createStudioReverbIR(this.ctx);

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = this.reverbAmount;

      this.dryGain.connect(comp);
      this.dryGain.connect(this.reverbNode);
      this.reverbNode.connect(this.wetGain);
      this.wetGain.connect(comp);

      comp.connect(masterOut);
      masterOut.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public preloadTone(tone: GuitarTone): Promise<void> {
    const existingState = this.loadStates.get(tone);
    if (existingState === 'ready') return Promise.resolve();
    const existingPromise = this.loadingPromises.get(tone);
    if (existingPromise) return existingPromise;

    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve();

    const sfName = TONE_TO_SOUNDFONT[tone];
    this.loadStates.set(tone, 'loading');
    this.emitState();

    const bank = this.sampleBank.get(tone) ?? new Map<number, AudioBuffer>();
    this.sampleBank.set(tone, bank);

    const promise = (async () => {
      let successCount = 0;
      await Promise.all(
        ANCHOR_MIDIS.map(async (midi) => {
          if (bank.has(midi)) {
            successCount++;
            return;
          }
          const noteFile = midiToFileName(midi);
          const url = `${CDN_BASE}/${sfName}-mp3/${noteFile}.mp3`;
          try {
            const resp = await fetch(url, { mode: 'cors' });
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            bank.set(midi, decoded);
            successCount++;
          } catch {
            // 個別失敗時はフォールバックで補完
          }
        })
      );

      this.loadStates.set(tone, successCount >= 6 ? 'ready' : 'fallback');
      this.loadingPromises.delete(tone);
      this.emitState();
    })();

    this.loadingPromises.set(tone, promise);
    return promise;
  }

  private findClosestSample(
    tone: GuitarTone,
    targetMidi: number
  ): { buffer: AudioBuffer; anchorMidi: number } | null {
    const bank = this.sampleBank.get(tone);
    if (!bank || bank.size === 0) return null;

    let bestMidi = -1;
    let bestDist = Infinity;
    for (const anchor of bank.keys()) {
      const dist = Math.abs(anchor - targetMidi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = anchor;
      }
    }
    if (bestMidi === -1 || bestDist > 6) return null;
    const buffer = bank.get(bestMidi);
    return buffer ? { buffer, anchorMidi: bestMidi } : null;
  }

  private createFallbackBuffer(
    ctx: AudioContext,
    frequency: number,
    durationSec: number,
    tone: GuitarTone
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(64, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    const period = Math.max(2, Math.round(sampleRate / frequency));
    const ring = new Float32Array(period);

    let prevNoise = 0;
    const brightness =
      tone === 'acoustic' ? 0.5 : tone === 'clean' ? 0.44 : tone === 'piano' ? 0.38 : 0.24;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      const filtered = brightness * white + (1 - brightness) * prevNoise;
      prevNoise = filtered;
      const fundamental = Math.sin((2 * Math.PI * i) / period);
      const harmonic2 = Math.sin((4 * Math.PI * i) / period) * 0.35;
      ring[i] = filtered * 0.72 + (fundamental + harmonic2) * 0.22;
    }

    const baseDecay = tone === 'acoustic' ? 0.9968 : tone === 'clean' ? 0.9978 : 0.9964;
    const freqComp = Math.min(0.002, (frequency - 80) * 0.0000028);
    const decay = Math.max(0.986, Math.min(0.9988, baseDecay - freqComp));
    const damp = tone === 'jazz' || tone === 'nylon' ? 0.34 : 0.5;

    let idx = 0;
    for (let i = 0; i < length; i++) {
      const nextIdx = (idx + 1) % period;
      const curr = ring[idx];
      const next = ring[nextIdx];
      data[i] = curr;
      ring[idx] = decay * (damp * curr + (1 - damp) * next);
      idx = nextIdx;
    }

    const fadeSamples = Math.min(length, Math.floor(sampleRate * 0.06));
    for (let i = 0; i < fadeSamples; i++) {
      data[length - fadeSamples + i] *= 1 - i / fadeSamples;
    }
    return buffer;
  }

  /**
   * 前小節から鳴り続けている弦（または指定グループ）を16msで綺麗にチョーク（消音）する
   */
  public chokeVoices(group: ChokeGroup = 'all', atDelaySec = 0): void {
    if (group === 'none') return;
    const ctx = this.ctx;
    if (!ctx) return;

    const cutTime = ctx.currentTime + Math.max(0, atDelaySec);
    const fadeSec = 0.016;

    for (const v of Array.from(this.activeVoices)) {
      if (group !== 'all' && v.group !== group) continue;
      try {
        v.gain.gain.cancelScheduledValues(cutTime);
        v.gain.gain.setValueAtTime(Math.max(0.001, v.gain.gain.value), cutTime);
        v.gain.gain.exponentialRampToValueAtTime(0.0001, cutTime + fadeSec);
        v.src.stop(cutTime + fadeSec + 0.006);
      } catch {
        // already stopped
      }
      this.activeVoices.delete(v);
    }
  }

  public playNote(
    midi: number,
    tone: GuitarTone = 'acoustic',
    durationSec = 2.4,
    delaySec = 0,
    velocity = 0.8,
    voiceGroup: 'bass' | 'upper' = 'upper',
    tightRelease = false
  ): void {
    const midiActive = midiOut.isEnabled();
    if (midiActive) {
      midiOut.sendNote(midi, velocity, durationSec, delaySec);
      if (this.muteInternalWhenMidi) {
        return;
      }
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain) return;

    if (this.getLoadState(tone) === 'idle') {
      void this.preloadTone(tone);
    }

    const safeDur = Math.max(0.08, durationSec);
    const sampleHit = this.findClosestSample(tone, midi);

    const src = ctx.createBufferSource();
    if (sampleHit) {
      src.buffer = sampleHit.buffer;
      src.playbackRate.value = Math.pow(2, (midi - sampleHit.anchorMidi) / 12);
    } else {
      src.buffer = this.createFallbackBuffer(ctx, midiToFrequency(midi), safeDur + 0.15, tone);
    }

    const eq = ctx.createBiquadFilter();
    if (tone === 'acoustic') {
      eq.type = 'highshelf';
      eq.frequency.value = 3400;
      eq.gain.value = 2.0;
    } else if (tone === 'nylon') {
      eq.type = 'peaking';
      eq.frequency.value = 320;
      eq.Q.value = 1.0;
      eq.gain.value = 2.5;
    } else if (tone === 'clean') {
      eq.type = 'highshelf';
      eq.frequency.value = 2600;
      eq.gain.value = 3.0;
    } else if (tone === 'jazz') {
      eq.type = 'lowpass';
      eq.frequency.value = 2100;
      eq.Q.value = 0.7;
    } else {
      eq.type = 'highshelf';
      eq.frequency.value = 4000;
      eq.gain.value = 1.0;
    }

    const panner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      const normalized = Math.max(-1, Math.min(1, (midi - 58) / 24));
      panner.pan.value = normalized * 0.22;
    }

    const gain = ctx.createGain();
    const startTime = ctx.currentTime + delaySec;
    const peakGain = sampleHit ? velocity * 0.68 : velocity * 0.42;

    // 発音アタック（5ms）
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.005);

    // チョーク／カッティング時はギリギリまで鳴らして20msでスパッと切る！
    const fadeTail = tightRelease ? 0.022 : Math.min(0.28, safeDur * 0.35);
    const releaseStart = startTime + Math.max(0.03, safeDur - fadeTail);
    const stopTime = startTime + safeDur + 0.015;

    gain.gain.setValueAtTime(peakGain * (tightRelease ? 0.92 : 0.84), releaseStart);
    gain.gain.exponentialRampToValueAtTime(0.0006, stopTime);

    src.connect(eq);
    if (panner) {
      eq.connect(panner);
      panner.connect(gain);
    } else {
      eq.connect(gain);
    }
    gain.connect(this.dryGain);

    const voice: ActiveVoice = { src, gain, group: voiceGroup };
    this.activeNodes.add(src);
    this.activeVoices.add(voice);

    src.onended = () => {
      this.activeNodes.delete(src);
      this.activeVoices.delete(voice);
      src.disconnect();
      eq.disconnect();
      panner?.disconnect();
      gain.disconnect();
    };

    src.start(startTime);
    src.stop(stopTime + 0.015);
  }

  /**
   * カッティング時の本物寄りブラッシング音（ダウン／アップで帯域とアタックを変える）
   */
  public playMuteStrum(
    delaySec = 0,
    velocity = 0.5,
    direction: 'down' | 'up' = 'down'
  ): void {
    if (midiOut.isEnabled() && this.muteInternalWhenMidi) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain) return;

    const startTime = ctx.currentTime + delaySec;
    const dur = 0.048;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);

    // 弦をピックで擦る微細なマルチクリック感（3〜4本の弦を高速に通過）
    for (let i = 0; i < len; i++) {
      const progress = i / len;
      const env = Math.pow(1 - progress, 2.5);
      const rake = 0.7 + 0.3 * Math.sin(progress * Math.PI * 6);
      ch[i] = (Math.random() * 2 - 1) * env * rake;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = direction === 'down' ? 1550 : 2450;
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(velocity * 0.28, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.dryGain);

    this.activeNodes.add(src);
    src.onended = () => {
      this.activeNodes.delete(src);
      src.disconnect();
      bp.disconnect();
      gain.disconnect();
    };

    src.start(startTime);
    src.stop(startTime + dur + 0.01);
  }

  /**
   * リアル寄りの軽量スタジオドラム (kick / snare / rim / hat / shaker)
   */
  public playDrum(kind: DrumKind, delaySec = 0, velocity = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.dryGain) return;

    const startTime = ctx.currentTime + delaySec;

    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(142, startTime);
      osc.frequency.exponentialRampToValueAtTime(46, startTime + 0.085);

      gain.gain.setValueAtTime(velocity * 0.42, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.17);

      osc.connect(gain);
      gain.connect(this.dryGain);

      this.activeNodes.add(osc);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(startTime);
      osc.stop(startTime + 0.18);
      return;
    }

    if (kind === 'rim') {
      // ボサノバ・バラード用サイドスティック（木質クリック音）
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, startTime);
      osc.frequency.exponentialRampToValueAtTime(420, startTime + 0.022);

      gain.gain.setValueAtTime(velocity * 0.26, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.032);

      osc.connect(gain);
      gain.connect(this.dryGain);

      this.activeNodes.add(osc);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(startTime);
      osc.stop(startTime + 0.038);
      return;
    }

    if (kind === 'snare') {
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(205, startTime);
      bodyOsc.frequency.exponentialRampToValueAtTime(120, startTime + 0.06);
      bodyGain.gain.setValueAtTime(velocity * 0.18, startTime);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.09);
      bodyOsc.connect(bodyGain);
      bodyGain.connect(this.dryGain);
      this.activeNodes.add(bodyOsc);
      bodyOsc.onended = () => {
        this.activeNodes.delete(bodyOsc);
        bodyOsc.disconnect();
        bodyGain.disconnect();
      };
      bodyOsc.start(startTime);
      bodyOsc.stop(startTime + 0.1);
    }

    const dur = kind === 'snare' ? 0.13 : kind === 'shaker' ? 0.055 : 0.042;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const p = i / len;
      const env =
        kind === 'shaker'
          ? Math.sin(p * Math.PI) * (1 - p * 0.4)
          : Math.pow(1 - p, kind === 'snare' ? 1.8 : 2.8);
      ch[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    if (kind === 'snare') {
      filter.type = 'bandpass';
      filter.frequency.value = 1750;
      filter.Q.value = 0.75;
    } else if (kind === 'shaker') {
      filter.type = 'bandpass';
      filter.frequency.value = 6200;
      filter.Q.value = 1.2;
    } else {
      filter.type = 'highpass';
      filter.frequency.value = 7800;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(
      velocity * (kind === 'snare' ? 0.21 : kind === 'shaker' ? 0.14 : 0.13),
      startTime
    );
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryGain);

    this.activeNodes.add(src);
    src.onended = () => {
      this.activeNodes.delete(src);
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(startTime);
    src.stop(startTime + dur + 0.01);
  }

  public playChord(
    midis: number[],
    options: {
      style?: PlayStyle;
      tone?: GuitarTone;
      durationSec?: number;
      delaySec?: number;
      velocity?: number;
      strumMs?: number;
      voiceGroup?: 'bass' | 'upper';
      tightRelease?: boolean;
      onStringPluck?: (index: number) => void;
    } = {}
  ): void {
    if (midis.length === 0) return;
    const style = options.style ?? 'strum-down';
    const tone = options.tone ?? 'acoustic';
    const durationSec = options.durationSec ?? 2.6;
    const baseDelaySec = options.delaySec ?? 0;
    const baseVelocity = options.velocity ?? 0.84;
    const voiceGroup = options.voiceGroup ?? 'upper';
    const tightRelease = options.tightRelease ?? false;

    const ordered =
      style === 'strum-up'
        ? [...midis].map((midi, origIdx) => ({ midi, origIdx })).reverse()
        : [...midis].map((midi, origIdx) => ({ midi, origIdx }));

    const gapMs = options.strumMs ?? (style === 'arpeggio' ? 155 : 22);

    ordered.forEach((item, idx) => {
      const delaySec = baseDelaySec + (idx * gapMs) / 1000;
      const vel =
        baseVelocity *
        (style === 'arpeggio'
          ? 0.94
          : 0.88 + (idx / Math.max(1, ordered.length)) * 0.12);
      // ストロークの後半弦も同時にチョーク終了するよう duration を揃える
      const adjDur = Math.max(0.07, durationSec - (idx * gapMs) / 1000);
      this.playNote(item.midi, tone, adjDur, delaySec, vel, voiceGroup, tightRelease);

      if (options.onStringPluck) {
        const t = window.setTimeout(() => {
          options.onStringPluck?.(item.origIdx);
        }, Math.round(delaySec * 1000));
        this.scheduledTimers.push(t);
      }
    });
  }

  /**
   * 定番ビートパターンに従って指定拍数分のギターバッキング（＋任意ドラム）を
   * グループ別チョーク・可変ストラム速度付きで高精度に演奏する
   */
  public playBeatSpan(
    midis: number[],
    options: {
      patternId: BeatPatternId;
      bpm: number;
      beats: number;
      tone: GuitarTone;
      withDrums: boolean;
      onVisualPulse?: () => void;
    }
  ): void {
    const pattern = BEAT_PATTERN_MAP.get(options.patternId) ?? BEAT_PATTERN_MAP.get('whole')!;
    const secPerBeat = 60 / Math.max(40, options.bpm);
    const totalBeats = Math.max(1, options.beats);
    const sortedMidis = [...midis].sort((a, b) => a - b);

    // 小節頭（コードチェンジ）で前小節の残響弦を綺麗にチョーク！
    this.chokeVoices('all', 0);

    // 全拍のフラットなイベントリストを展開（複数小節対応 & 次ヒットのチョーク時刻を厳密計算）
    const barCount = Math.ceil(totalBeats / 4);
    const expandedHits: {
      absBeat: number;
      hit: (typeof pattern.hits)[number];
    }[] = [];

    for (let bar = 0; bar < barCount; bar++) {
      const barOffsetBeats = bar * 4;
      for (const hit of pattern.hits) {
        const absBeat = barOffsetBeats + hit.beat;
        if (absBeat >= totalBeats - 0.01) continue;
        expandedHits.push({ absBeat, hit });
      }
    }

    expandedHits.sort((a, b) => a.absBeat - b.absBeat);

    // アルペジオ用の自然な弦マッピング（最低音=0、高音側へ滑らかに並べる）
    const getArpMidi = (arpIndex: number): number => {
      const n = sortedMidis.length;
      if (n === 0) return 60;
      if (arpIndex === 0) return sortedMidis[0]; // ベース音
      if (n === 1) return sortedMidis[0];
      if (n === 2) return sortedMidis[arpIndex % 2];
      if (n === 3) {
        const map = [0, 1, 2, 1, 2];
        return sortedMidis[map[arpIndex % map.length]];
      }
      // 4〜6音: 0=ベース, 1=中低, 2=中高, 3=高, 4=最高音
      const idxMap = [0, Math.min(1, n - 1), Math.max(1, n - 3), Math.max(1, n - 2), n - 1];
      return sortedMidis[idxMap[arpIndex % idxMap.length]];
    };

    for (let i = 0; i < expandedHits.length; i++) {
      const { absBeat, hit } = expandedHits[i];
      const delaySec = absBeat * secPerBeat;
      const myGroup: 'bass' | 'upper' = hit.action === 'bass' ? 'bass' : 'upper';

      // 次のヒットのうち、自分のグループをチョークする最短タイミングを探索
      let nextChokeBeat = totalBeats; // デフォルトは小節末（次コード頭）で止まる
      for (let j = i + 1; j < expandedHits.length; j++) {
        const next = expandedHits[j];
        if (next.absBeat <= absBeat + 0.005) continue;
        if (next.hit.choke === 'all' || next.hit.choke === myGroup) {
          nextChokeBeat = next.absBeat;
          break;
        }
      }

      const maxAllowedBeats = Math.max(0.08, nextChokeBeat - absBeat);
      const effectiveBeats = Math.min(hit.durationBeats, maxAllowedBeats);
      const noteDurSec = Math.max(0.075, effectiveBeats * secPerBeat);
      const isTight =
        hit.action === 'upper' ||
        hit.action === 'down-low' ||
        options.patternId === 'sixteen-funk' ||
        options.patternId === 'bossa' ||
        nextChokeBeat < totalBeats;

      if (hit.action === 'mute-down' || hit.action === 'mute-up') {
        this.playMuteStrum(
          delaySec,
          hit.velocity,
          hit.action === 'mute-down' ? 'down' : 'up'
        );
      } else if (sortedMidis.length > 0) {
        if (hit.action === 'down') {
          this.playChord(sortedMidis, {
            style: 'strum-down',
            tone: options.tone,
            durationSec: noteDurSec,
            delaySec,
            velocity: hit.velocity,
            strumMs: hit.strumMs ?? 11,
            voiceGroup: 'upper',
            tightRelease: isTight,
          });
        } else if (hit.action === 'down-high') {
          const slice =
            sortedMidis.length > 4 ? sortedMidis.slice(-4) : sortedMidis;
          this.playChord(slice, {
            style: 'strum-down',
            tone: options.tone,
            durationSec: noteDurSec,
            delaySec,
            velocity: hit.velocity,
            strumMs: hit.strumMs ?? 7,
            voiceGroup: 'upper',
            tightRelease: isTight,
          });
        } else if (hit.action === 'down-low') {
          const slice =
            sortedMidis.length > 3 ? sortedMidis.slice(0, 3) : sortedMidis;
          this.playChord(slice, {
            style: 'strum-down',
            tone: options.tone,
            durationSec: noteDurSec,
            delaySec,
            velocity: hit.velocity,
            strumMs: hit.strumMs ?? 5,
            voiceGroup: 'upper',
            tightRelease: true,
          });
        } else if (hit.action === 'up') {
          const highSlice =
            sortedMidis.length > 3 ? sortedMidis.slice(-3) : sortedMidis;
          this.playChord(highSlice, {
            style: 'strum-up',
            tone: options.tone,
            durationSec: noteDurSec,
            delaySec,
            velocity: hit.velocity * 0.9,
            strumMs: hit.strumMs ?? 6,
            voiceGroup: 'upper',
            tightRelease: isTight,
          });
        } else if (hit.action === 'bass') {
          this.playNote(
            sortedMidis[0],
            options.tone,
            noteDurSec,
            delaySec,
            hit.velocity,
            'bass',
            false
          );
        } else if (hit.action === 'upper') {
          // ボサノバ等の指3本同時摘まみ（高音側3〜4音、ベース除外）
          const upperPool =
            sortedMidis.length > 1 ? sortedMidis.slice(1) : sortedMidis;
          const upperNotes =
            upperPool.length > 3 ? upperPool.slice(-3) : upperPool;
          this.playChord(upperNotes, {
            style: 'strum-down',
            tone: options.tone,
            durationSec: noteDurSec,
            delaySec,
            velocity: hit.velocity * 0.88,
            strumMs: hit.strumMs ?? 2,
            voiceGroup: 'upper',
            tightRelease: true,
          });
        } else if (hit.action === 'arp') {
          const m = getArpMidi(hit.arpIndex ?? 0);
          this.playNote(
            m,
            options.tone,
            noteDurSec,
            delaySec,
            hit.velocity,
            hit.arpIndex === 0 ? 'bass' : 'upper',
            false
          );
        }
      }

      if (
        options.onVisualPulse &&
        hit.action !== 'mute-down' &&
        hit.action !== 'mute-up'
      ) {
        const t = window.setTimeout(() => {
          options.onVisualPulse?.();
        }, Math.round(delaySec * 1000));
        this.scheduledTimers.push(t);
      }
    }

    // ドラムトラック
    if (options.withDrums) {
      for (let bar = 0; bar < barCount; bar++) {
        const barOffsetBeats = bar * 4;
        for (const d of pattern.drums) {
          const absBeat = barOffsetBeats + d.beat;
          if (absBeat >= totalBeats - 0.01) continue;
          this.playDrum(d.kind, absBeat * secPerBeat, d.velocity);
        }
      }
    }
  }

  public stopAll(): void {
    for (const t of this.scheduledTimers) {
      window.clearTimeout(t);
    }
    this.scheduledTimers = [];
    midiOut.allNotesOff();
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    this.activeNodes.clear();
    this.activeVoices.clear();
  }
}

export const guitarSynth = new GuitarSynthEngine();
