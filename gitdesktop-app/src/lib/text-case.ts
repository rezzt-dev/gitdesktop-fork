/**
 * Normalizes display-only text to lowercase using the active locale so
 * surfaces outside CSS `text-transform: lowercase` (OS notifications,
 * native menus, window titles, and dialog titles) match the in-app chrome.
 *
 * Preserves accents and `ñ`/`Ñ` -> `ñ`. Never call on data that is saved,
 * sent, copied, or passed to git/forge commands.
 */
export function toDisplayLowerCase(value: string): string {
  return value.toLocaleLowerCase();
}
