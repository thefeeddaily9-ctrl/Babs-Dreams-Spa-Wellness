export type HapticPattern = 'light' | 'selection' | 'medium' | 'success' | 'warning' | 'error';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 8,
  selection: 12,
  medium: 18,
  success: [10, 40, 18],
  warning: [22, 45, 22],
  error: [30, 35, 30, 35, 40],
};

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function getHapticsEnabled(): boolean {
  return hapticsEnabled;
}

/**
 * Triggers gentle hardware haptic feedback where supported (iOS/Android browsers).
 * Gracefully no-ops on unsupported desktop browsers without throwing errors.
 */
export function triggerHaptic(pattern: HapticPattern = 'light'): void {
  if (!hapticsEnabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[pattern]);
    }
  } catch {
    // Ignore vibration permission restrictions silently
  }
}
