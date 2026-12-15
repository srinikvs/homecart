// Design tokens (Fixpack 3): primary green, light green, white, dark text; large touch targets.
export const colors = {
  primary: '#168B59',
  primaryLight: '#EAF5EF',
  white: '#FFFFFF',
  text: '#263238',
  textMuted: '#546E7A',
  border: '#CFD8DC',
  danger: '#B42318',
  purchasedBg: '#EAF5EF',
  purchasedText: '#546E7A',
} as const;

/** Minimum touch target (dp); Material and HIG both recommend 44-48. */
export const TOUCH_TARGET = 48;
