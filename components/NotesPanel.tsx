import React, { useEffect, useRef, useState } from 'react';
import { Note, PitchFrame } from '../types';
import { describeNote, shortPitch, spokenPitch, spokenDeviation, spokenSeconds } from '../utils/a11yFormat';
import { shiftNotePitch, tuneNote, matchSinging, nudgeNoteEdge, joinWithNext } from '../utils/noteEditing';
import { splitNote } from '../utils/noteUtils';
import { announce } from '../services/announcer';
import type { Earcon } from '../services/audioService';

export interface FeedbackSettings {
  earcons: boolean;
  earconVolume: number; // 0..1
  playAfterChange: boolean;
}

export type AuditionMode = 'sung' | 'tone' | 'compare';

export interface NoteEdit {
  notes: Note[];
  message: string;     // spoken after the change
  earcon?: Earcon;     // played after the change (skipped when a note is played instead)
  audition?: string;   // id of a note to play as a tone after the change
  select?: string | null; // note to make active after the change
}

interface NotesPanelProps {
  notes: Note[];
  pitchData: PitchFrame[];
  duration: number;
  hasPitch: boolean;
  selectedNoteId: string | null;
  settings: FeedbackSettings;
  onSettingsChange: (s: FeedbackSettings) => void;
  onActivate: (note: Note) => void;
  onEdit: (edit: NoteEdit) => void;
  onAudition: (note: Note, mode: AuditionMode) => void;
  onDetect: () => void;
  onFeedback: (earcon: Earcon) => void;
}

const EDGE_STEP = 0.02; // seconds per bracket key press
const FINE_CENTS = 10;

export const KEY_HELP: [string, string][] = [
  ['Up / Down arrow', 'previous or next note (Home, End: first, last)'],
  ['Space', 'play the sung audio under the note'],
  ['P', 'play the corrected note as a tone'],
  ['C', 'compare: the sung audio, then the corrected tone'],
  ['Alt + Up / Down', 'raise or lower the note by a semitone'],
  ['Alt + Shift + Up / Down', `raise or lower the note by ${FINE_CENTS} cents`],
  ['T', 'tune the note to the nearest semitone'],
  ['M', 'match the note to the sung pitch again'],
  ['[ and ]', `move the note start earlier or later by ${EDGE_STEP * 1000} milliseconds`],
  ['Shift + [ and ]', 'move the note end earlier or later'],
  ['S', 'split the note in the middle'],
  ['J', 'join the note with the next one'],
  ['Delete', 'delete the note'],
  ['I', 'details: how far the note is from the singing'],
  ['Control + Z, Control + Shift + Z', 'undo, redo'],
  ['H', 'hear this list of keys'],
];

export const NotesPanel: React.FC<NotesPanelProps> = ({
  notes, pitchData, duration, hasPitch, selectedNoteId, settings, onSettingsChange,
  onActivate, onEdit, onAudition, onDetect, onFeedback,
}) => {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const [activeId, setActiveId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Follow a note selected with the mouse; drop a note that no longer exists
  useEffect(() => {
    if (selectedNoteId && notes.some(n => n.id === selectedNoteId)) setActiveId(selectedNoteId);
  }, [selectedNoteId, notes]);
  const activeIndex = sorted.findIndex(n => n.id === activeId);
  const active = activeIndex >= 0 ? sorted[activeIndex] : null;

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(`note-option-${activeId}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const goTo = (index: number) => {
    if (sorted.length === 0) return;
    if (index < 0 || index >= sorted.length) {
      onFeedback('edge');
      announce(index < 0 ? 'First note' : 'Last note');
      return;
    }
    const n = sorted[index];
    setActiveId(n.id);
    onActivate(n);
  };

  const pitchEdit = (next: Note[], id: string) => {
    const n = next.find(x => x.id === id)!;
    onEdit({ notes: next, message: spokenPitch(n.pitch), audition: id, select: id });
  };

  const edgeEdit = (note: Note, edge: 'start' | 'end', delta: number) => {
    const next = nudgeNoteEdge(notes, note.id, edge, delta, duration);
    const n = next.find(x => x.id === note.id)!;
    if (n.start === note.start && n.end === note.end) {
      onFeedback('error');
      announce(`Cannot move the ${edge} further`);
      return;
    }
    const where = edge === 'start' ? `Starts at ${spokenSeconds(n.start)}` : `Ends at ${spokenSeconds(n.end)}`;
    onEdit({ notes: next, message: `${where}, ${spokenSeconds(n.end - n.start)} long`, earcon: 'success', select: n.id });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    const handled = () => { e.preventDefault(); e.stopPropagation(); };

    // Moving through the list
    if (plain && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      handled();
      if (activeIndex < 0) goTo(0);
      else goTo(activeIndex + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (plain && (e.key === 'Home' || e.key === 'End')) {
      handled();
      goTo(e.key === 'Home' ? 0 : sorted.length - 1);
      return;
    }
    if (plain && (e.key === 'h' || e.key === 'H')) {
      handled();
      announce(KEY_HELP.map(([k, v]) => `${k}: ${v}`).join('. '));
      return;
    }
    if (!active) return;

    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      handled();
      const sign = e.key === 'ArrowUp' ? 1 : -1;
      pitchEdit(shiftNotePitch(notes, active.id, sign * (e.shiftKey ? FINE_CENTS : 100)), active.id);
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'BracketLeft' || e.code === 'BracketRight')) {
      handled();
      edgeEdit(active, e.shiftKey ? 'end' : 'start', e.code === 'BracketLeft' ? -EDGE_STEP : EDGE_STEP);
      return;
    }
    if (!plain) return;

    switch (e.key) {
      case ' ':
        handled(); onAudition(active, 'sung'); return;
      case 'p': case 'P':
        handled(); onAudition(active, 'tone'); return;
      case 'c': case 'C':
        handled(); onAudition(active, 'compare'); return;
      case 't': case 'T':
        handled(); pitchEdit(tuneNote(notes, active.id), active.id); return;
      case 'm': case 'M': {
        handled();
        const next = matchSinging(notes, active.id, pitchData);
        if (next.find(n => n.id === active.id)!.pitch === active.pitch) {
          onFeedback('error'); announce('No sung pitch under this note'); return;
        }
        pitchEdit(next, active.id); return;
      }
      case 'i': case 'I':
        handled();
        announce(`${describeNote(active, activeIndex, sorted.length)}. ${spokenDeviation(active, pitchData)}`);
        return;
      case 's': case 'S': {
        handled();
        const parts = splitNote(active, (active.start + active.end) / 2, pitchData);
        if (!parts) { onFeedback('error'); announce('Note too short to split'); return; }
        const next = [...notes.filter(n => n.id !== active.id), ...parts].sort((a, b) => a.start - b.start);
        onEdit({ notes: next, message: `Split into ${spokenPitch(parts[0].pitch)} and ${spokenPitch(parts[1].pitch)}`, earcon: 'success', select: parts[0].id });
        return;
      }
      case 'j': case 'J': {
        handled();
        const next = joinWithNext(notes, active.id, pitchData);
        if (!next) { onFeedback('error'); announce('No next note to join'); return; }
        const joined = next.find(n => n.id === active.id)!;
        onEdit({ notes: next, message: `Joined: ${spokenPitch(joined.pitch)}, ${spokenSeconds(joined.end - joined.start)} long`, earcon: 'success', select: active.id });
        return;
      }
      case 'Delete': case 'Backspace': {
        handled();
        const nextActive = sorted[activeIndex + 1] ?? sorted[activeIndex - 1] ?? null;
        onEdit({
          notes: notes.filter(n => n.id !== active.id),
          message: `Deleted. ${sorted.length - 1} notes left`,
          earcon: 'delete',
          select: nextActive?.id ?? null,
        });
        setActiveId(nextActive?.id ?? null);
        return;
      }
    }
  };

  const onFocus = () => {
    if (!active && sorted.length > 0) goTo(0);
  };

  return (
    <section aria-labelledby="notes-heading" id="notes-panel" className="flex-none border-t border-gray-300 bg-gray-50 flex flex-col max-h-56">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1 border-b border-gray-200 text-sm">
        <h2 id="notes-heading" className="font-semibold">Notes <span className="font-normal text-gray-600">({sorted.length})</span></h2>
        <button
          type="button"
          onClick={onDetect}
          disabled={!hasPitch}
          className="px-2 py-0.5 border rounded bg-white hover:bg-blue-50 disabled:opacity-50"
        >
          Detect notes from pitch
        </button>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={settings.earcons} onChange={e => onSettingsChange({ ...settings, earcons: e.target.checked })} />
          Action sounds
        </label>
        <label className="flex items-center gap-1">
          Sound volume
          <input
            type="range" min={0} max={100} step={10}
            value={Math.round(settings.earconVolume * 100)}
            aria-valuetext={`${Math.round(settings.earconVolume * 100)} percent`}
            onChange={e => onSettingsChange({ ...settings, earconVolume: Number(e.target.value) / 100 })}
            className="w-24"
          />
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={settings.playAfterChange} onChange={e => onSettingsChange({ ...settings, playAfterChange: e.target.checked })} />
          Play note after each change
        </label>
        <details className="relative">
          <summary className="cursor-pointer text-blue-700">Keys for the notes list</summary>
          <dl className="absolute z-30 bottom-full mb-1 left-0 w-[34rem] bg-white border shadow-lg rounded p-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {KEY_HELP.map(([k, v]) => (
              <React.Fragment key={k}><dt className="font-mono text-xs whitespace-nowrap">{k}</dt><dd>{v}</dd></React.Fragment>
            ))}
          </dl>
        </details>
      </div>

      {sorted.length === 0 ? (
        <p className="px-3 py-2 text-sm text-gray-700">
          {hasPitch
            ? 'No notes yet. Use "Detect notes from pitch" to make notes from the sung pitch.'
            : 'Load an audio file. When the pitch analysis has finished you can detect notes.'}
        </p>
      ) : (
        <div
          ref={listRef}
          role="listbox"
          tabIndex={0}
          aria-label="Notes"
          aria-describedby="notes-list-hint"
          aria-activedescendant={active ? `note-option-${active.id}` : undefined}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          data-testid="notes-list"
          className="overflow-y-auto flex-1 min-h-[4rem] focus:outline focus:outline-2 focus:outline-blue-600"
        >
          {sorted.map((n, i) => (
            <div
              key={n.id}
              id={`note-option-${n.id}`}
              role="option"
              aria-selected={n.id === activeId}
              aria-label={describeNote(n, i, sorted.length)}
              onClick={() => { setActiveId(n.id); onActivate(n); listRef.current?.focus(); }}
              className={`px-3 py-0.5 text-sm font-mono cursor-pointer flex gap-4 ${n.id === activeId ? 'bg-blue-600 text-white' : 'hover:bg-blue-50'}`}
            >
              <span className="w-12 text-right">{i + 1}</span>
              <span className="w-20">{shortPitch(n.pitch)}</span>
              <span className="w-24">{n.start.toFixed(2)} s</span>
              <span className="w-24">{(n.end - n.start).toFixed(2)} s</span>
            </div>
          ))}
        </div>
      )}
      <p id="notes-list-hint" className="sr-only">Press H to hear the keys.</p>
    </section>
  );
};
