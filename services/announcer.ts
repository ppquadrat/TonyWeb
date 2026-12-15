// Speak short messages through the screen reader, using ARIA live regions.
// A live region is an invisible element whose text the screen reader reads out whenever it
// changes. "polite" waits until the screen reader has finished speaking; "assertive"
// interrupts it, so it is kept for errors.

let politeEl: HTMLElement | null = null;
let assertiveEl: HTMLElement | null = null;
const timers = new Map<HTMLElement, number>();

export const registerLiveRegions = (polite: HTMLElement | null, assertive: HTMLElement | null) => {
  politeEl = polite;
  assertiveEl = assertive;
};

// Last messages, for tests and for the "repeat last message" key
export const announcementLog: string[] = [];

export const announce = (text: string, priority: 'polite' | 'assertive' = 'polite') => {
  if (!text) return;
  announcementLog.push(text);
  if (announcementLog.length > 50) announcementLog.shift();
  const el = priority === 'assertive' ? assertiveEl : politeEl;
  if (!el) return;
  // Clear first, then set after a short pause: screen readers ignore a region whose text
  // is set to the same value again, so a repeated message would otherwise be silent.
  el.textContent = '';
  window.clearTimeout(timers.get(el));
  timers.set(el, window.setTimeout(() => { el.textContent = text; }, 50));
};

export const lastAnnouncement = () => announcementLog[announcementLog.length - 1] ?? '';
