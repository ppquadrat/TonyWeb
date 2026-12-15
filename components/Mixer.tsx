

import React, { useState, useRef, useEffect } from 'react';
import { Volume2, VolumeX, Music, Mic, Activity, Waves, Eye, EyeOff, Gauge } from 'lucide-react';
import { MixerState } from '../types';

interface MixerProps {
  mixerState: MixerState;
  showSpectrogram: boolean;
  onToggleSpectrogram: () => void;
  showPitch: boolean;
  onTogglePitch: () => void;
  showNotes: boolean;
  onToggleNotes: () => void;
  onUpdate: (updates: Partial<MixerState>) => void;
  playbackSpeed: number;
  onPlaybackSpeedChange: (speed: number) => void;
}

// Mixer buttons act on mouse down (so they never take focus from the pitch view), and on a
// keyboard or screen reader click, which has detail 0. A real mouse click has detail >= 1
// and was already handled on mouse down.
const press = (fn: () => void) => ({
  onMouseDown: (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); fn(); },
  onClick: (e: React.MouseEvent) => { if (e.detail === 0) fn(); },
});

const Mixer: React.FC<MixerProps> = ({ 
  mixerState, 
  showSpectrogram, onToggleSpectrogram,
  showPitch, onTogglePitch,
  showNotes, onToggleNotes,
  onUpdate,
  playbackSpeed,
  onPlaybackSpeedChange
}) => {
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const speedMenuRef = useRef<HTMLDivElement>(null);

  // Close speed menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (speedMenuRef.current && !speedMenuRef.current.contains(event.target as Node)) {
        setShowSpeedMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  
  const ChannelStrip = ({ 
    enabled, 
    volume,
    onToggle, 
    onVolumeChange,
    label, 
    icon: Icon,
    visualToggle,
    onVisualToggle
  }: { 
    enabled: boolean; 
    volume: number;
    onToggle: () => void; 
    onVolumeChange: (val: number) => void;
    label: string; 
    icon: any;
    visualToggle?: boolean;
    onVisualToggle?: () => void;
  }) => (
    <div className={`
      flex items-center gap-2 px-3 py-2 rounded-md border shadow-sm transition-all
      ${enabled 
        ? 'bg-gray-100 border-gray-300' 
        : 'bg-white text-gray-400 border-gray-200'}
    `}>
        {/* Visual Toggle (Eye) */}
        {onVisualToggle !== undefined && (
            <button
                {...press(() => { onVisualToggle(); })}
                className={`p-1 rounded hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors ${visualToggle ? 'text-gray-700' : 'text-gray-400'}`}
                title={visualToggle ? "Hide Visuals" : "Show Visuals"}
                aria-label={`Show ${label} in the view`}
                aria-pressed={!!visualToggle}
            >
                {visualToggle ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>
        )}

        {/* Audio Toggle Button */}
        <button
            {...press(() => { onToggle(); })}
            className={`
                flex items-center gap-2 px-2 py-1 rounded-sm text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-colors
                ${enabled ? 'text-gray-800' : 'text-gray-400'}
            `}
            title={enabled ? "Mute" : "Unmute"}
            aria-label={`Play ${label} track`}
            aria-pressed={enabled}
        >
            <Icon size={16} />
            <span className="w-20 text-left truncate">{label}</span>
            {enabled ? <Volume2 size={14} className="opacity-70" /> : <VolumeX size={14} className="opacity-50" />}
        </button>

        {/* Volume Slider */}
        <div className="flex items-center gap-2 border-l border-gray-300 pl-2">
            <input 
                type="range" 
                min="0" 
                max="1" 
                step="0.01" 
                value={volume}
                disabled={!enabled}
                aria-label={`${label} volume`}
                aria-valuetext={`${Math.round(volume * 100)} percent`}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="w-20 h-2 bg-gray-300 rounded-lg appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed accent-blue-600 hover:accent-blue-700"
            />
        </div>
    </div>
  );

  return (
    <section aria-label="Mixer" className="h-16 bg-gray-50 border-t border-gray-300 flex items-center justify-center px-4 gap-4 z-20">
      
      {/* Speed Control (New Location) */}
      <div className="relative" ref={speedMenuRef}>
          <button 
             {...press(() => { setShowSpeedMenu(!showSpeedMenu); })}
             className="flex items-center gap-2 px-3 py-2 rounded-md border shadow-sm bg-white border-gray-200 text-gray-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 transition-all"
             title="Playback Speed"
             aria-label={`Playback speed ${playbackSpeed} times`}
             aria-expanded={showSpeedMenu}
          >
             <Gauge size={18} />
             <span className="text-sm font-semibold w-8 text-center">{playbackSpeed}x</span>
          </button>
          {showSpeedMenu && (
              <div className="absolute bottom-full left-0 mb-2 w-24 bg-white border border-gray-200 rounded-md shadow-lg py-1 z-50 text-sm">
                  {[0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0].map(speed => (
                      <button
                        key={speed}
                        {...press(() => { onPlaybackSpeedChange(speed); setShowSpeedMenu(false); })}
                        aria-pressed={playbackSpeed === speed}
                        className={`w-full text-left px-3 py-1.5 hover:bg-blue-50 ${playbackSpeed === speed ? 'bg-blue-100 font-bold' : ''}`}
                      >
                        {speed}x
                      </button>
                  ))}
              </div>
          )}
      </div>

      <div className="w-px h-8 bg-gray-300 mx-2"></div>

      <ChannelStrip 
        enabled={mixerState.originalEnabled} 
        volume={mixerState.originalVolume}
        onToggle={() => onUpdate({ originalEnabled: !mixerState.originalEnabled })} 
        onVolumeChange={(v) => onUpdate({ originalVolume: v })}
        label="Audio"
        icon={Mic}
      />
      
      <ChannelStrip 
        enabled={mixerState.pitchEnabled} 
        volume={mixerState.pitchVolume}
        onToggle={() => onUpdate({ pitchEnabled: !mixerState.pitchEnabled })} 
        onVolumeChange={(v) => onUpdate({ pitchVolume: v })}
        label="Pitch"
        icon={Activity}
        visualToggle={showPitch}
        onVisualToggle={onTogglePitch}
      />

      <ChannelStrip 
        enabled={mixerState.notesEnabled} 
        volume={mixerState.notesVolume}
        onToggle={() => onUpdate({ notesEnabled: !mixerState.notesEnabled })} 
        onVolumeChange={(v) => onUpdate({ notesVolume: v })}
        label="Notes"
        icon={Music}
        visualToggle={showNotes}
        onVisualToggle={onToggleNotes}
      />

      <div className="w-px h-8 bg-gray-300 mx-2"></div>

      <button
        {...press(() => { onToggleSpectrogram(); })}
        className={`
            flex items-center gap-2 px-4 py-2 rounded-md border shadow-sm transition-all font-semibold text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600
            ${showSpectrogram
                ? 'bg-purple-100 border-purple-300 text-purple-900' 
                : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}
        `}
        title="Toggle Spectrogram"
        aria-pressed={showSpectrogram}
      >
        <Waves size={18} />
        <span>Spectrogram</span>
      </button>
    </section>
  );
};

// Use React.memo to prevent re-renders when parent's currentTime updates
export default React.memo(Mixer);