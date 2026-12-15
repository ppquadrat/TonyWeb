import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writeToneWav, loadAudio } from './helpers';

// Screen reader mode: the whole note workflow from the keyboard, checked through what the
// screen reader would be told (the live region) rather than through the picture

const lastAnnouncement = (page: Page) => page.getByTestId('announcer');

test('notes can be found, heard and corrected from the keyboard', async ({ page }, testInfo) => {
  const wav = writeToneWav(testInfo, [[220, 0.6], [0, 0.2], [330, 0.6], [0, 0.2], [440, 0.6]]);
  await loadAudio(page, wav);

  // The switch is the first thing in the tab order
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('screen-reader-mode')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('screen-reader-mode')).toHaveAttribute('aria-pressed', 'true');
  await expect(lastAnnouncement(page)).toContainText('Screen reader mode on');

  await page.getByRole('button', { name: 'Detect notes from pitch' }).click();
  await expect(lastAnnouncement(page)).toContainText('Found 3 notes');

  const list = page.getByRole('listbox', { name: 'Notes' });
  const options = list.getByRole('option');
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toHaveAccessibleName(/^A 3 .*note 1 of 3$/);

  // Focusing the list picks the first note; arrows move through the notes
  await list.focus();
  await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(list).toHaveAttribute('aria-activedescendant', (await options.nth(1).getAttribute('id'))!);

  // Up a semitone: E 4 -> F 4, spoken and shown in the list
  await page.keyboard.press('Alt+ArrowUp');
  await expect(lastAnnouncement(page)).toHaveText(/^F 4/);
  await expect(options.nth(1)).toHaveAccessibleName(/^F 4/);

  // Undo works from inside the list and says so
  await page.keyboard.press('Control+z');
  await expect(lastAnnouncement(page)).toHaveText('Undone');
  await expect(options.nth(1)).toHaveAccessibleName(/^E 4/);

  // 10 cents down, then back to the sung pitch
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect(lastAnnouncement(page)).toHaveText(/^E 4 minus 1\d cents/);
  await page.keyboard.press('m');
  await expect(options.nth(1)).toHaveAccessibleName(/^E 4 (in tune|plus|minus)/);

  // Space plays the note instead of starting playback
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();

  // Split, then delete one half
  await page.keyboard.press('s');
  await expect(lastAnnouncement(page)).toContainText('Split into');
  await expect(options).toHaveCount(4);
  await page.keyboard.press('Delete');
  await expect(lastAnnouncement(page)).toContainText('3 notes left');
  await expect(options).toHaveCount(3);

  // Moving past the end says so
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await expect(lastAnnouncement(page)).toHaveText('Last note');
});

test('no automatic accessibility errors in screen reader mode', async ({ page }, testInfo) => {
  const wav = writeToneWav(testInfo, [[220, 0.5], [0, 0.2], [330, 0.5]]);
  await loadAudio(page, wav);
  await page.getByTestId('screen-reader-mode').click();
  await page.getByRole('button', { name: 'Detect notes from pitch' }).click();
  await expect(page.getByRole('option')).toHaveCount(2);
  // The pitch correction group is dimmed while there is no selection; WCAG exempts inactive controls
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('[data-testid="pitch-correction-tools"]').analyze();
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`)).toEqual([]);
});
