
import { useEffect } from 'react';

interface KeyboardShortcutsProps {
  onPlayPause: () => void;
  onDeleteNotes: () => void;
  onCreateNote: () => void;
  onSplitNote: () => void;
  onSegmentEnter: () => void;
  onToggleCandidates: () => void;
  onSaveProject: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onPitchCorrection: (dir: 'up' | 'down') => void;
  onSeek: (time: number) => void;
  onExtendSelection: (dir: 1 | -1) => void; // Shift+Arrow: select f0 frame by frame
  onEscape: () => void;
  onFitView: () => void;
  currentTime: number;
}

export const useKeyboardShortcuts = ({
  onPlayPause,
  onDeleteNotes,
  onCreateNote,
  onSplitNote,
  onSegmentEnter,
  onToggleCandidates,
  onSaveProject,
  onUndo,
  onRedo,
  onPitchCorrection,
  onSeek,
  onExtendSelection,
  onEscape,
  onFitView,
  currentTime
}: KeyboardShortcutsProps) => {

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        // A focused part of the page (such as the notes list) already handled this key
        if (e.defaultPrevented) return;
        // Ignore if user is typing in a text input (e.g. Save Modal), or using a slider
        const target = e.target as HTMLElement;
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
        // Space and Enter press a focused button or link from the keyboard; leave them to it
        if ((e.code === 'Space' || e.key === 'Enter') && target.closest('button, a, summary, [role="listbox"]')) return;
        
        // Playback
        if (e.code === 'Space') { 
            e.preventDefault(); 
            onPlayPause(); 
            return; 
        }

        // Notes
        if (e.code === 'Backspace' || e.code === 'Delete') { 
            e.preventDefault(); 
            onDeleteNotes(); 
            return; 
        }
        if (e.key === '=') { 
            e.preventDefault(); 
            onCreateNote(); 
            return; 
        }
        if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            onSegmentEnter();
            return;
        }
        if (e.key === '/') { 
            e.preventDefault(); 
            onSplitNote(); 
            return; 
        }

        // Correction Tools
        if (e.shiftKey && e.code === 'KeyC') { 
            e.preventDefault(); 
            onToggleCandidates(); 
            return; 
        }
        if ((e.metaKey || e.ctrlKey)) {
             if (e.code === 'ArrowUp') { 
                 e.preventDefault(); 
                 onPitchCorrection('up'); 
             }
             if (e.code === 'ArrowDown') { 
                 e.preventDefault(); 
                 onPitchCorrection('down'); 
             }
        }

        // File Operations
        if ((e.metaKey || e.ctrlKey) && e.code === 'KeyS') { 
            e.preventDefault(); 
            onSaveProject(); 
            return; 
        }

        // Undo / Redo
        if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { 
            e.preventDefault(); 
            e.shiftKey ? onRedo() : onUndo(); 
            return; 
        }
        if ((e.metaKey || e.ctrlKey) && e.code === 'KeyY') { 
            e.preventDefault(); 
            onRedo(); 
            return; 
        }
        
        // Navigation
        if (e.code === 'KeyF' && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            onFitView();
            return;
        }
        if (e.code === 'Escape') {
            onEscape();
            return;
        }
        if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && e.shiftKey && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            onExtendSelection(e.code === 'ArrowRight' ? 1 : -1);
            return;
        }
        if (e.code === 'ArrowLeft') { 
            e.preventDefault(); 
            onSeek(currentTime - 0.1); 
        }
        if (e.code === 'ArrowRight') { 
            e.preventDefault(); 
            onSeek(currentTime + 0.1); 
        }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onPlayPause, 
    onDeleteNotes, 
    onCreateNote, 
    onSplitNote, 
    onSegmentEnter,
    onToggleCandidates, 
    onSaveProject, 
    onUndo, 
    onRedo, 
    onPitchCorrection, 
    onSeek, 
    onExtendSelection,
    onEscape,
    onFitView,
    currentTime
  ]);
};
