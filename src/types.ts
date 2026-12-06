import { AccidentalMode, SlashStyle } from './theory/musicData';

export type FretLabelMode = 'degree' | 'note' | 'both' | 'finger';
export type GhostMode = 'off' | 'chord' | 'scale';
export type FretTouchMode = 'strum' | 'pluck' | 'edit';

export interface SavedChordEntry {
  id: string;
  title: string;
  frets: (number | null)[];
  fingers: (string | null)[];
  tuningId: string;
  capo: number;
  selectedMatchId?: string;
  beats: number;
  memo: string;
  createdAt: number;
}

export interface ChordBookExportData {
  version: 1;
  bookTitle: string;
  exportedAt: string;
  accidentalMode: AccidentalMode;
  slashStyle: SlashStyle;
  entries: SavedChordEntry[];
}
