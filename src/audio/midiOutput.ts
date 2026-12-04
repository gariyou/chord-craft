export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
}

class MidiOutputManager {
  private access: MIDIAccess | null = null;
  private selectedPortId: string = '';
  private channel: number = 0; // 0..15 (Ch 1..16)
  private activeNotes = new Set<number>();
  private timers: number[] = [];
  private listeners = new Set<() => void>();
  public supported: boolean =
    typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  public lastError: string | null = null;

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  public async connect(): Promise<boolean> {
    if (!this.supported) {
      this.lastError =
        'このブラウザ環境では Web MIDI API が利用できません（http://localhost で開くと利用できます）';
      this.emit();
      return false;
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.lastError = null;
      this.access.onstatechange = () => {
        // 選択していたポートが消えたら解除
        if (this.selectedPortId && !this.getOutputs().some((p) => p.id === this.selectedPortId)) {
          this.selectedPortId = '';
        }
        this.emit();
      };
      this.emit();
      return true;
    } catch (err) {
      this.lastError =
        err instanceof Error
          ? err.message
          : 'MIDIアクセスが許可されませんでした（http://localhost で開いてお試しください）';
      this.emit();
      return false;
    }
  }

  public getOutputs(): MidiPortInfo[] {
    if (!this.access) return [];
    const list: MidiPortInfo[] = [];
    this.access.outputs.forEach((out) => {
      list.push({
        id: out.id,
        name: out.name || 'Unnamed MIDI Output',
        manufacturer: out.manufacturer || '',
      });
    });
    return list;
  }

  public getSelectedPortId(): string {
    return this.selectedPortId;
  }

  public setSelectedPortId(portId: string): void {
    if (this.selectedPortId !== portId) {
      this.allNotesOff();
      this.selectedPortId = portId;
      this.emit();
    }
  }

  public getChannel(): number {
    return this.channel;
  }

  public setChannel(ch: number): void {
    this.allNotesOff();
    this.channel = Math.max(0, Math.min(15, ch));
    this.emit();
  }

  public isEnabled(): boolean {
    return Boolean(this.access && this.selectedPortId && this.getActiveOutput());
  }

  private getActiveOutput(): MIDIOutput | null {
    if (!this.access || !this.selectedPortId) return null;
    return this.access.outputs.get(this.selectedPortId) ?? null;
  }

  /**
   * リアルタイムMIDIノート送信（delayMs後にNoteOn、durationMs後にNoteOff）
   */
  public sendNote(
    midi: number,
    velocity01: number,
    durationSec: number,
    delaySec = 0
  ): void {
    const out = this.getActiveOutput();
    if (!out) return;

    const note = Math.max(0, Math.min(127, Math.round(midi)));
    const vel = Math.max(1, Math.min(127, Math.round(velocity01 * 127)));
    const statusOn = 0x90 | (this.channel & 0x0f);
    const statusOff = 0x80 | (this.channel & 0x0f);
    const delayMs = Math.max(0, Math.round(delaySec * 1000));
    const durMs = Math.max(60, Math.round(durationSec * 1000));

    const triggerOn = () => {
      const target = this.getActiveOutput();
      if (!target) return;
      // 同じ音が鳴りっぱなしなら一度切る（再発音を綺麗にする）
      if (this.activeNotes.has(note)) {
        target.send([statusOff, note, 0]);
      }
      target.send([statusOn, note, vel]);
      this.activeNotes.add(note);

      const offTimer = window.setTimeout(() => {
        const t2 = this.getActiveOutput();
        if (t2) t2.send([statusOff, note, 0]);
        this.activeNotes.delete(note);
      }, durMs);
      this.timers.push(offTimer);
    };

    if (delayMs === 0) {
      triggerOn();
    } else {
      const onTimer = window.setTimeout(triggerOn, delayMs);
      this.timers.push(onTimer);
    }
  }

  public allNotesOff(): void {
    for (const t of this.timers) {
      window.clearTimeout(t);
    }
    this.timers = [];
    const out = this.getActiveOutput();
    if (out) {
      const statusOff = 0x80 | (this.channel & 0x0f);
      for (const note of this.activeNotes) {
        try {
          out.send([statusOff, note, 0]);
        } catch {
          // ignore
        }
      }
      try {
        // CC 123: All Notes Off
        out.send([0xb0 | (this.channel & 0x0f), 123, 0]);
      } catch {
        // ignore
      }
    }
    this.activeNotes.clear();
  }
}

export const midiOut = new MidiOutputManager();
