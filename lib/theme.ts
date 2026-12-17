// The locked HomeCart design system (KAN-59 spec section 6). Screens and components take
// colors, type, spacing and radius from here. Light mode only.
export const colors = {
  primary: '#168B59',
  primaryLight: '#EAF5EF',
  background: '#FFFFFF',
  white: '#FFFFFF',
  text: '#263238',
  textMuted: '#546E7A',
  border: '#CFD8DC',
  danger: '#B42318',
  warning: '#B26A00',
  warningBg: '#FFF4E5',
  purchasedBg: '#EAF5EF',
  purchasedText: '#546E7A',
  scrim: 'rgba(38, 50, 56, 0.45)',
} as const;

/** System font on every platform; sizes scale with the user's dynamic font setting. */
export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  section: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' },
  caption: { fontSize: 14, lineHeight: 18, fontWeight: '400' },
  tabLabel: { fontSize: 14, lineHeight: 18, fontWeight: '600' },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Screen side padding and gap between cards. */
export const SCREEN_PADDING = spacing.lg;
export const CARD_GAP = spacing.md;

export const radius = { input: 8, card: 12, sheet: 20 } as const;

/** Minimum touch target (dp); Material and HIG both recommend 44-48. */
export const TOUCH_TARGET = 48;
