// Mirrors game-api's USERNAME_PATTERNS (update-profile). Serbian Latin or Serbian
// Cyrillic letters plus digits, one script per name: a generic \p{L} would let in
// decorative letters from other scripts, and mixing scripts would allow look-alike
// names (Latin "a" vs Cyrillic "а").
const USERNAME_PATTERNS = [
  /^[A-Za-z0-9ČĆŠĐŽčćšđž]{1,20}$/,
  /^[0-9АБВГДЂЕЖЗИЈКЛЉМНЊОПРСТЋУФХЦЧЏШабвгдђежзијклљмнњопрстћуфхцчџш]{1,20}$/,
];

/** NFC first, so a decomposed "č" (c + combining caron) matches the pattern. */
export function normalizeUsername(value: string): string {
  return value.normalize('NFC').trim();
}

/** Returns an error message for an invalid (already normalized) name, or null if it is valid. */
export function usernameError(name: string): string | null {
  if (!name) return 'Unesite nadimak.';
  if (!USERNAME_PATTERNS.some((pattern) => pattern.test(name))) {
    return 'Nadimak može imati samo slova (latinica ili ćirilica, bez mešanja) i brojeve, do 20 karaktera.';
  }
  return null;
}
