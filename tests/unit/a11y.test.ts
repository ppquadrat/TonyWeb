import { describe, it, expect } from 'vitest';
import { pitchName, spokenPitch, shortPitch, spokenSeconds, describeNote, spokenDeviation } from '../../utils/a11yFormat';
import { shiftNotePitch, tuneNote, matchSinging, nudgeNoteEdge, joinWithNext, detectNotes } from '../../utils/noteEditing';
import { Note, PitchFrame } from '../../types';

const note = (id: string, start: number, end: number, pitch: number): Note => ({ id, start, end, pitch });
const frames = (from: number, to: number, hz: number, step = 0.01): PitchFrame[] => {
  const out: PitchFrame[] = [];
  for (let t = from; t < to - 1e-9; t += step) out.push({ timestamp: Math.round(t * 1000) / 1000, frequency: hz, probability: 0.9, hasPitch: hz > 0 });
  return out;
};

describe('spoken pitch', () => {
  it('names notes with octave and cents', () => {
    expect(pitchName(440)).toMatchObject({ short: 'A4', cents: 0 });
    expect(spokenPitch(440)).toBe('A 4 in tune');
    expect(spokenPitch(440 * Math.pow(2, 12 / 1200))).toBe('A 4 plus 12 cents');
    expect(spokenPitch(261.63 * Math.pow(2, 1 / 12) * Math.pow(2, -30 / 1200))).toBe('C sharp 4 minus 30 cents');
    expect(spokenPitch(0)).toBe('no pitch');
    expect(shortPitch(440 * Math.pow(2, -5 / 1200))).toBe('A4 −5');
  });
  it('reads seconds briefly', () => {
    expect(spokenSeconds(1.254)).toBe('1.25 seconds');
    expect(spokenSeconds(1)).toBe('1 second');
  });
  it('describes a note, pitch first', () => {
    expect(describeNote(note('a', 1.25, 1.65, 440), 2, 52)).toBe('A 4 in tune, at 1.25 seconds, 0.4 seconds long, note 3 of 52');
  });
  it('says how far a note is from the singing', () => {
    const pd = frames(0, 1, 440);
    expect(spokenDeviation(note('a', 0, 1, 440), pd)).toBe('matches the singing');
    expect(spokenDeviation(note('a', 0, 1, 440 * Math.pow(2, 50 / 1200)), pd)).toBe('50 cents above the singing');
  });
});

describe('keyboard note editing', () => {
  const notes = [note('a', 0, 1, 440), note('b', 1, 2, 220)];
  it('shifts pitch by cents and semitones', () => {
    expect(shiftNotePitch(notes, 'a', 1200)[0].pitch).toBeCloseTo(880);
    expect(shiftNotePitch(notes, 'a', -100)[1]).toBe(notes[1]);
  });
  it('tunes to the nearest semitone and matches the singing', () => {
    expect(tuneNote([note('a', 0, 1, 445)], 'a')[0].pitch).toBeCloseTo(440);
    expect(matchSinging([note('a', 0, 1, 500)], 'a', frames(0, 1, 330))[0].pitch).toBeCloseTo(330);
  });
  it('moves a shared boundary with the neighbour and keeps pitches', () => {
    const out = nudgeNoteEdge(notes, 'a', 'end', 0.2, 2);
    expect(out.find(n => n.id === 'a')).toMatchObject({ end: 1.2, pitch: 440 });
    expect(out.find(n => n.id === 'b')).toMatchObject({ start: 1.2, pitch: 220 });
    expect(nudgeNoteEdge(notes, 'a', 'start', -0.5, 2)[0].start).toBe(0);
  });
  it('joins with the next note', () => {
    const out = joinWithNext(notes, 'a', frames(0, 2, 300))!;
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'a', start: 0, end: 2, pitch: 300 });
    expect(joinWithNext(notes, 'b', [])).toBeNull();
  });
});

describe('detectNotes', () => {
  it('splits on pitch steps and silences', () => {
    const pd = [...frames(0, 0.5, 220), ...frames(0.5, 1, 330), ...frames(1, 1.2, 0), ...frames(1.2, 1.6, 330)];
    const out = detectNotes(pd, 0.01);
    expect(out).toHaveLength(3);
    expect(out[0].pitch).toBeCloseTo(220);
    expect(out[0].start).toBe(0);
    expect(out[0].end).toBeCloseTo(0.5);
    expect(out[1].pitch).toBeCloseTo(330);
    expect(out[2].start).toBeCloseTo(1.2);
  });
  it('ignores short blips and brief dropouts', () => {
    const pd = [...frames(0, 0.3, 220), ...frames(0.3, 0.32, 0), ...frames(0.32, 0.6, 220), ...frames(0.6, 0.65, 0), ...frames(0.65, 0.68, 500)];
    const out = detectNotes(pd, 0.01);
    expect(out).toHaveLength(1);
    expect(out[0].end).toBeCloseTo(0.6);
  });
});
