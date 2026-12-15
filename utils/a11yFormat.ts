import { Note, PitchFrame } from '../types';
import { calculateMedianPitch } from './noteUtils';

// Spoken descriptions of notes for screen readers. Everything here is plain text that a
// speech synthesiser reads well: words instead of symbols ("plus 12 cents", not "+12¢"),
// and few digits, because long numbers take a long time to hear.

const NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
const SHORT = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const midiToHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Nearest equal-tempered note and the offset from it in cents (-50..+50)
export const pitchName = (hz: number) => {
  const midi = hzToMidi(hz);
  const nearest = Math.round(midi);
  const cents = Math.round((midi - nearest) * 100);
  const pc = ((nearest % 12) + 12) % 12;
  const octave = Math.floor(nearest / 12) - 1;
  return { midi: nearest, cents, spoken: `${NAMES[pc]} ${octave}`, short: `${SHORT[pc]}${octave}` };
};

export const spokenCents = (cents: number) =>
  cents === 0 ? 'in tune' : `${cents > 0 ? 'plus' : 'minus'} ${Math.abs(cents)} cent${Math.abs(cents) === 1 ? '' : 's'}`;

// "A 4 plus 12 cents"
export const spokenPitch = (hz: number) => {
  if (!(hz > 0)) return 'no pitch';
  const p = pitchName(hz);
  return `${p.spoken} ${spokenCents(p.cents)}`;
};

// "A4 +12" for the visible list
export const shortPitch = (hz: number) => {
  if (!(hz > 0)) return '–';
  const p = pitchName(hz);
  return `${p.short} ${p.cents >= 0 ? '+' : '−'}${Math.abs(p.cents)}`;
};

// Seconds with at most two decimals and no trailing zeros: 1.25, 3, 0.4
export const spokenSeconds = (t: number) => {
  const r = Math.round(t * 100) / 100;
  return `${r} second${r === 1 ? '' : 's'}`;
};

// Distance in cents between two frequencies (b relative to a)
export const centsBetween = (a: number, b: number) => Math.round(1200 * Math.log2(b / a));

// Median of the detected (sung) pitch under a note, 0 when there is none
export const sungPitch = (note: Note, pitchData: PitchFrame[]) =>
  calculateMedianPitch(pitchData.filter(f => f.timestamp >= note.start && f.timestamp <= note.end));

// How far the note is from what was sung, in words
export const spokenDeviation = (note: Note, pitchData: PitchFrame[]) => {
  const sung = sungPitch(note, pitchData);
  if (!(sung > 0) || !(note.pitch > 0)) return 'no sung pitch under this note';
  const c = centsBetween(sung, note.pitch);
  if (Math.abs(c) < 3) return 'matches the singing';
  return `${Math.abs(c)} cents ${c > 0 ? 'above' : 'below'} the singing`;
};

// The text a screen reader reads for a row of the notes list
export const describeNote = (note: Note, index: number, total: number) =>
  `${spokenPitch(note.pitch)}, at ${spokenSeconds(note.start)}, ${spokenSeconds(note.end - note.start)} long, note ${index + 1} of ${total}`;
