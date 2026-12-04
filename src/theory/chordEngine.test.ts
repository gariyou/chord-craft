import { analyzeChord, formatChordName, getActiveNotes } from './chordEngine';
import { FORMULA_MAP } from './chordFormulas';
import { TUNING_PRESETS } from './musicData';
import { generateVoicings } from './voicingGenerator';

const STD = TUNING_PRESETS[0].strings;

function check(label: string, frets: (number | null)[], expectedIncludes: string[]) {
  const notes = getActiveNotes(frets, STD, 0);
  const matches = analyzeChord(notes);
  const names = matches.map((m) => formatChordName(m, 'auto', 'slash'));
  const top3 = names.slice(0, 3);

  const ok = expectedIncludes.every((exp) => top3.includes(exp));
  const status = ok ? 'PASS' : 'FAIL';
  console.log(`[${status}] ${label} (${frets.map((f) => (f === null ? 'x' : f)).join('-')})`);
  console.log(`       Top5: ${names.slice(0, 5).join('  |  ')}`);
  if (!ok) {
    console.error(`       Expected in top3: ${expectedIncludes.join(', ')}`);
    process.exitCode = 1;
  }
}

console.log('=== Chord Recognition & Slash Chord Tests ===');
check('C Major', [null, 3, 2, 0, 1, 0], ['C']);
check('C/E (1st inversion)', [0, 3, 2, 0, 1, 0], ['C/E']);
check('C/G (2nd inversion)', [3, 3, 2, 0, 1, 0], ['C/G']);
check('D/F# (1st inversion)', [2, 0, 0, 2, 3, 2], ['D/F#']);
check('G/B (1st inversion)', [null, 2, 0, 0, 0, 3], ['G/B']);
check('F/G & G9sus4 (hybrid slash)', [3, null, 3, 2, 1, 1], ['F/G', 'G9sus4']);
check('Fmaj7/G & G13sus4 (hybrid slash)', [3, null, 3, 2, 1, 0], ['Fmaj7/G', 'G13sus4']);
check('Dm7/G & G9sus4 (hybrid slash)', [3, null, 0, 2, 1, 1], ['Dm7/G', 'G9sus4']);
check('Am7/G (7th bass)', [3, 0, 2, 0, 1, 0], ['Am7/G']);
check('C/D (hybrid slash)', [null, 5, 5, 5, 5, null], ['C/D', 'D9sus4']);
check('Bm/C (hybrid slash)', [null, 3, 4, 4, 3, null], ['Bm/C']);
check('C9', [null, 3, 2, 3, 3, 3], ['C9']);
check('C7(#9) Jimi Hendrix', [null, 3, 2, 3, 4, null], ['C7(#9)']);
check('C13 (jazz omit5,9)', [8, null, 8, 9, 10, null], ['C13']);
check('Am11 (jazz omit5,9)', [5, null, 5, 5, 3, null], ['Am11']);
check('G7(#5)', [3, null, 3, 4, 4, null], ['G7(#5)']);
check('Cmaj7(#11)', [null, 3, 4, 4, 5, null], ['Cmaj7(#11)']);
check('Cadd9', [null, 3, 2, 0, 3, 0], ['Cadd9']);
check('Bm7(b5)', [null, 2, 3, 2, 3, null], ['Bm7(b5)']);
check('Cdim7', [null, 3, 4, 2, 4, null], ['Cdim7']);
check('C6/9', [null, 3, 2, 2, 3, 3], ['C6/9']);
check('G7(#9,b13) altered', [3, null, 3, 4, 4, 6], ['G7(#9,b13)']);
check('G7(b9,b13) altered', [3, null, 3, 4, 4, 4], ['G7(b9,b13)']);

console.log('\n=== Voicing Generator (Slash & Tension) Tests ===');
const fMaj = FORMULA_MAP.get('maj')!;
const fgVoicings = generateVoicings(5, fMaj, STD, 0, 7, 5); // F/G
console.log(`F/G generated ${fgVoicings.length} voicings:`, fgVoicings.map((v) => v.id));
if (fgVoicings.length === 0) {
  console.error('FAIL: No voicings generated for F/G');
  process.exitCode = 1;
}

const dm7 = FORMULA_MAP.get('m7')!;
const dm7gVoicings = generateVoicings(2, dm7, STD, 0, 7, 5); // Dm7/G
console.log(`Dm7/G generated ${dm7gVoicings.length} voicings:`, dm7gVoicings.map((v) => v.id));
if (dm7gVoicings.length === 0) {
  console.error('FAIL: No voicings generated for Dm7/G');
  process.exitCode = 1;
}

const c13 = FORMULA_MAP.get('13')!;
const c13Voicings = generateVoicings(0, c13, STD, 0, null, 5); // C13
console.log(`C13 generated ${c13Voicings.length} voicings:`, c13Voicings.map((v) => v.id));
if (c13Voicings.length === 0) {
  console.error('FAIL: No voicings generated for C13');
  process.exitCode = 1;
}
