import { BEAT_PATTERN_MAP, BeatPatternId } from '../audio/beatPatterns';

export interface MidiExportBar {
  label: string;
  midis: number[];
  beats: number;
}

interface RawMidiEvent {
  tick: number;
  bytes: number[];
}

function writeVarLen(value: number): number[] {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function writeUint32BE(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function writeUint16BE(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff];
}

/**
 * コード進行＋ビートパターンを LUNA / 各種DAWにそのままドラッグ＆ドロップできる
 * Standard MIDI File (.mid) として書き出す
 */
export function exportProgressionToMidiFile(
  filename: string,
  bars: MidiExportBar[],
  bpm: number,
  patternId: BeatPatternId
): void {
  if (bars.length === 0) return;

  const ppq = 480; // 4分音符 = 480 ticks
  const pattern = BEAT_PATTERN_MAP.get(patternId) ?? BEAT_PATTERN_MAP.get('whole')!;
  const events: RawMidiEvent[] = [];

  const clampedBpm = Math.max(40, Math.min(240, bpm));
  const usPerQuarter = Math.round(60000000 / clampedBpm);
  const ticksPerMs = (ppq * clampedBpm) / 60000;

  events.push({
    tick: 0,
    bytes: [
      0xff,
      0x51,
      0x03,
      (usPerQuarter >> 16) & 0xff,
      (usPerQuarter >> 8) & 0xff,
      usPerQuarter & 0xff,
    ],
  });

  // Program Change: Acoustic Guitar (Steel = 25)
  events.push({ tick: 0, bytes: [0xc0, 25] });

  let cursorBeats = 0;

  for (const bar of bars) {
    const totalBeats = Math.max(1, bar.beats);
    const sortedMidis = [...bar.midis].sort((a, b) => a - b);
    const subBars = Math.ceil(totalBeats / 4);

    const expandedHits: { absBeat: number; hit: (typeof pattern.hits)[number] }[] = [];
    for (let sb = 0; sb < subBars; sb++) {
      const sbOffset = sb * 4;
      for (const hit of pattern.hits) {
        const localBeat = sbOffset + hit.beat;
        if (localBeat >= totalBeats - 0.01) continue;
        expandedHits.push({ absBeat: localBeat, hit });
      }
    }
    expandedHits.sort((a, b) => a.absBeat - b.absBeat);

    const getArpMidi = (arpIndex: number): number => {
      const n = sortedMidis.length;
      if (n <= 1) return sortedMidis[0] ?? 60;
      if (arpIndex === 0) return sortedMidis[0];
      if (n === 2) return sortedMidis[arpIndex % 2];
      if (n === 3) return sortedMidis[[0, 1, 2, 1, 2][arpIndex % 5]];
      const idxMap = [0, Math.min(1, n - 1), Math.max(1, n - 3), Math.max(1, n - 2), n - 1];
      return sortedMidis[idxMap[arpIndex % idxMap.length]];
    };

    for (let i = 0; i < expandedHits.length; i++) {
      const { absBeat, hit } = expandedHits[i];
      if (hit.action === 'mute-down' || hit.action === 'mute-up' || sortedMidis.length === 0) {
        continue;
      }

      const myGroup = hit.action === 'bass' ? 'bass' : 'upper';
      let nextChokeBeat = totalBeats;
      for (let j = i + 1; j < expandedHits.length; j++) {
        const next = expandedHits[j];
        if (next.absBeat <= absBeat + 0.005) continue;
        if (next.hit.choke === 'all' || next.hit.choke === myGroup) {
          nextChokeBeat = next.absBeat;
          break;
        }
      }

      const maxBeats = Math.max(0.1, nextChokeBeat - absBeat - 0.02);
      const durBeats = Math.min(hit.durationBeats, maxBeats);
      const absStartTick = Math.round((cursorBeats + absBeat) * ppq);
      const durTicks = Math.max(32, Math.round(durBeats * ppq));
      const vel = Math.max(25, Math.min(120, Math.round(hit.velocity * 112)));

      let notesToPlay: number[] = [];
      let strumTicks = Math.round((hit.strumMs ?? 10) * ticksPerMs);

      if (hit.action === 'down') {
        notesToPlay = sortedMidis;
      } else if (hit.action === 'down-high') {
        notesToPlay = sortedMidis.length > 4 ? sortedMidis.slice(-4) : sortedMidis;
      } else if (hit.action === 'down-low') {
        notesToPlay = sortedMidis.length > 3 ? sortedMidis.slice(0, 3) : sortedMidis;
      } else if (hit.action === 'up') {
        const high = sortedMidis.length > 3 ? sortedMidis.slice(-3) : sortedMidis;
        notesToPlay = [...high].reverse();
      } else if (hit.action === 'bass') {
        notesToPlay = [sortedMidis[0]];
        strumTicks = 0;
      } else if (hit.action === 'upper') {
        const upperPool = sortedMidis.length > 1 ? sortedMidis.slice(1) : sortedMidis;
        notesToPlay = upperPool.length > 3 ? upperPool.slice(-3) : upperPool;
      } else if (hit.action === 'arp') {
        notesToPlay = [getArpMidi(hit.arpIndex ?? 0)];
        strumTicks = 0;
      }

      notesToPlay.forEach((midi, idx) => {
        const note = Math.max(0, Math.min(127, Math.round(midi)));
        const onTick = absStartTick + idx * strumTicks;
        const offTick = Math.max(onTick + 28, absStartTick + durTicks);
        events.push({ tick: onTick, bytes: [0x90, note, vel] });
        events.push({ tick: offTick, bytes: [0x80, note, 0] });
      });
    }

    cursorBeats += totalBeats;
  }

  events.sort((a, b) => {
    if (a.tick !== b.tick) return a.tick - b.tick;
    const aIsOff = (a.bytes[0] & 0xf0) === 0x80 ? 0 : 1;
    const bIsOff = (b.bytes[0] & 0xf0) === 0x80 ? 0 : 1;
    return aIsOff - bIsOff;
  });

  const trackBytes: number[] = [];
  let lastTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - lastTick);
    trackBytes.push(...writeVarLen(delta), ...ev.bytes);
    lastTick = ev.tick;
  }
  trackBytes.push(0x00, 0xff, 0x2f, 0x00);

  const headerChunk = [
    0x4d, 0x54, 0x68, 0x64,
    ...writeUint32BE(6),
    ...writeUint16BE(0),
    ...writeUint16BE(1),
    ...writeUint16BE(ppq),
  ];

  const trackChunk = [
    0x4d, 0x54, 0x72, 0x6b,
    ...writeUint32BE(trackBytes.length),
    ...trackBytes,
  ];

  const fileData = new Uint8Array([...headerChunk, ...trackChunk]);
  const blob = new Blob([fileData], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (filename || 'chord-progression').replace(/[\\/:*?"<>|]/g, '_');
  a.href = url;
  a.download = `${safeName}.mid`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
