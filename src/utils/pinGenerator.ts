export const GALLERY_PIN_MAX_LENGTH = 6;

// Unambiguous uppercase alphanumeric characters (excludes 0/O and 1/I/L to avoid typos)
const PIN_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const PIN_DIGITS = '23456789';
const PIN_ALPHABET = `${PIN_LETTERS}${PIN_DIGITS}`;

function randomIndex(max: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let value = 0;
    do {
      crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }
  return Math.floor(Math.random() * max);
}

/**
 * Normalizes a gallery PIN strictly for verification while preserving backwards
 * compatibility with legacy codes created before the 6-char alphanumeric rule.
 */
export function normalizePinForCompare(raw?: string | null): string {
  return (raw || '').trim().toUpperCase();
}

/**
 * Sanitizes newly typed or generated gallery PINs: uppercase ASCII letters and
 * numbers only, no symbols or spaces, truncated to 6 characters max.
 */
export function sanitizeGalleryPin(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, GALLERY_PIN_MAX_LENGTH);
}

/**
 * Checks whether an existing stored PIN predates the 6-char alphanumeric standard.
 */
export function isLegacyGalleryPin(raw?: string | null): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  return trimmed.length > GALLERY_PIN_MAX_LENGTH || /[^A-Za-z0-9]/.test(trimmed);
}

/**
 * Returns true when both PINs are non-empty and match case-insensitively.
 */
export function arePinsEqual(a?: string | null, b?: string | null): boolean {
  const normA = normalizePinForCompare(a);
  const normB = normalizePinForCompare(b);
  return Boolean(normA && normB && normA === normB);
}

/**
 * Generates an unambiguous uppercase alphanumeric PIN (default 6 characters)
 * containing at least one letter and one digit, avoiding collisions with `exclude`.
 */
export function generateGalleryPin(options?: {
  exclude?: Array<string | undefined | null>;
  length?: number;
}): string {
  const length = Math.max(2, Math.min(GALLERY_PIN_MAX_LENGTH, options?.length ?? GALLERY_PIN_MAX_LENGTH));
  const excluded = new Set(
    (options?.exclude || []).map((pin) => normalizePinForCompare(pin)).filter(Boolean)
  );

  for (let attempt = 0; attempt < 50; attempt++) {
    const chars: string[] = [
      PIN_LETTERS[randomIndex(PIN_LETTERS.length)],
      PIN_DIGITS[randomIndex(PIN_DIGITS.length)],
    ];
    while (chars.length < length) {
      chars.push(PIN_ALPHABET[randomIndex(PIN_ALPHABET.length)]);
    }
    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const candidate = chars.join('');
    if (!excluded.has(candidate)) {
      return candidate;
    }
  }

  // Fallback with guaranteed length
  let fallback = '';
  for (let i = 0; i < length; i++) {
    fallback += PIN_ALPHABET[randomIndex(PIN_ALPHABET.length)];
  }
  return fallback;
}

/**
 * Generates a unique, guaranteed-different pair of opening and download PINs.
 */
export function generateGalleryPinPair(
  existingPins: Array<string | undefined | null> = []
): { accessPin: string; downloadPin: string } {
  const accessPin = generateGalleryPin({ exclude: existingPins });
  const downloadPin = generateGalleryPin({ exclude: [...existingPins, accessPin] });
  return { accessPin, downloadPin };
}

/**
 * Finds another gallery in the same studio already using the given opening PIN.
 */
export function findDuplicateAccessPinGallery<T extends { id: string; accessPin?: string }>(
  galleries: T[],
  accessPin?: string | null,
  excludeGalleryId?: string
): T | undefined {
  const normalized = normalizePinForCompare(accessPin);
  if (!normalized) return undefined;
  return galleries.find(
    (g) => g.id !== excludeGalleryId && normalizePinForCompare(g.accessPin) === normalized
  );
}
