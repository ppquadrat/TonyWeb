import { Note, PitchFrame } from '../types';
import { calculateMedianPitch, applyNoteResize, MIN_NOTE_DURATION } from './noteUtils';
import { hzToMidi, midiToHz } from './a11yFormat';

// Keyboard note editing used by the notes list (no mouse or picture needed)

// Move a note's pitch by a number of cents
export const shiftNotePitch = (notes: Note[], id: string, cents: number): Note[] =>
  notes.map(n => (n.id === id ? { ...n, pitch: n.pitch * Math.pow(2, cents / 1200) } : n));

// Set a note's pitch to the nearest equal-tempered semitone
export const tuneNote = (notes: Note[], id: string): Note[] =>
  notes.map(n => (n.id === id ? { ...n, pitch: midiToHz(Math.round(hzToMidi(n.pitch))) } : n));

// Set a note's pitch back to the median of the sung pitch under it (no change if there is none)
export const matchSinging = (notes: Note[], id: string, pitchData: PitchFrame[]): Note[] =>
  notes.map(n => {
    if (n.id !== id) return n;
    const sung = calculateMedianPitch(pitchData.filter(f => f.timestamp >= n.start && f.timestamp <= n.end));
    return sung > 0 ? { ...n, pitch: sung } : n;
  });

// Move one edge of a note by `delta` seconds. A touching neighbour moves with it (one shared
// boundary), as with the mouse. Pitches are kept, so a corrected note stays corrected.
export const nudgeNoteEdge = (notes: Note[], id: string, edge: 'start' | 'end', delta: number, duration = Infinity): Note[] => {
  const note = notes.find(n => n.id === id);
  if (!note) return notes;
  const start = edge === 'start' ? Math.max(0, note.start + delta) : note.start;
  const end = edge === 'end' ? Math.min(duration, note.end + delta) : note.end;
  return applyNoteResize(notes, id, start, end, duration);
};

// Join a note with the next one: one note from the first start to the second end,
// at the median sung pitch (or the first note's pitch where nothing was sung)
export const joinWithNext = (notes: Note[], id: string, pitchData: PitchFrame[]): Note[] | null => {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const i = sorted.findIndex(n => n.id === id);
  if (i < 0 || i === sorted.length - 1) return null;
  const a = sorted[i], b = sorted[i + 1];
  const sung = calculateMedianPitch(pitchData.filter(f => f.timestamp >= a.start && f.timestamp <= b.end));
  const joined: Note = { ...a, end: b.end, pitch: sung > 0 ? sung : a.pitch };
  return [...sorted.slice(0, i), joined, ...sorted.slice(i + 2)];
};

const MIN_DETECTED_NOTE = 0.08; // seconds
const MAX_GAP_FRAMES = 2;       // short unvoiced dropouts inside a note
const JUMP_SEMITONES = 0.75;    // a pitch change this big starts a new note...
const JUMP_FRAMES = 3;          // ...once it has lasted this many frames

/**
 * Make notes from the pitch track: runs of voiced frames, split where the pitch moves away
 * from the current note by more than JUMP_SEMITONES for a few frames. Simple, but it gives
 * a starting point that can be checked and corrected by ear.
 */
export const detectNotes = (pitchData: PitchFrame[], frameDuration: number): Note[] => {
  const notes: Note[] = [];
  const frames = [...pitchData].sort((a, b) => a.timestamp - b.timestamp);
  let current: PitchFrame[] = [];
  let pending: PitchFrame[] = [];
  let gap = 0;

  const emit = (fs: PitchFrame[]) => {
    if (fs.length === 0) return;
    const start = fs[0].timestamp;
    const end = fs[fs.length - 1].timestamp + frameDuration;
    if (end - start < Math.max(MIN_DETECTED_NOTE, MIN_NOTE_DURATION)) return;
    notes.push({ id: crypto.randomUUID(), start, end, pitch: calculateMedianPitch(fs), state: 'default' });
  };
  const centre = (fs: PitchFrame[]) => hzToMidi(calculateMedianPitch(fs.slice(-25)));

  for (const f of frames) {
    const voiced = f.hasPitch && f.frequency > 0;
    if (!voiced) {
      gap++;
      if (gap > MAX_GAP_FRAMES) {
        emit([...current, ...pending]);
        current = []; pending = [];
      }
      continue;
    }
    gap = 0;
    if (current.length === 0) { current.push(f); continue; }
    const away = Math.abs(hzToMidi(f.frequency) - centre(current)) > JUMP_SEMITONES;
    if (away) {
      pending.push(f);
      if (pending.length >= JUMP_FRAMES) {
        // The pitch has settled somewhere else: close the note, the pending frames start the next
        emit(current);
        current = pending; pending = [];
      }
    } else {
      current.push(...pending, f);
      pending = [];
    }
  }
  emit([...current, ...pending]);

  // Touching or overlapping edges are impossible by construction, but keep the list tidy
  for (let i = 1; i < notes.length; i++) {
    if (notes[i].start < notes[i - 1].end) notes[i - 1] = { ...notes[i - 1], end: notes[i].start };
  }
  return notes;
};
