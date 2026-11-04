// RupeeTrail "paper" design system — warm neutrals, deep green accent.
export const lightColors = {
  bg: '#F4F2EC',
  surface: '#FFFFFF',
  surfaceAlt: '#EAE6DC',   // segmented-control track, input wells
  track: '#EDE9E0',        // empty progress bars
  primary: '#1F5E47',
  primaryMuted: '#E3EEE8',
  onPrimary: '#FFFFFF',
  accent: '#D98A3A',
  ink: '#1C1B18',          // dark chips, avatar, "worth a look" card
  onInk: '#F4F2EC',
  text: '#1C1B18',
  textMuted: '#6F6A60',
  textFaint: '#9A958A',
  border: '#E6E1D6',
  danger: '#B4442F',
  success: '#1F5E47',
  barOther: '#CBC5B8',
  barMinor: '#6F6A60',
};

export const darkColors = {
  bg: '#151513',
  surface: '#1E1E1B',
  surfaceAlt: '#2A2925',
  track: '#2A2925',
  primary: '#3F8F6E',
  primaryMuted: 'rgba(95, 176, 142, 0.16)',
  onPrimary: '#FFFFFF',
  accent: '#E39A4E',
  ink: '#F1EEE6',
  onInk: '#151513',
  text: '#F1EEE6',
  textMuted: '#A39E92',
  textFaint: '#77736A',
  border: '#2E2D29',
  danger: '#E07A63',
  success: '#6CC19C',
  barOther: '#4A4842',
  barMinor: '#A39E92',
};

// Foreground colour per category; avatar backgrounds are tinted from these.
export const categoryColors = {
  'Food & Dining': '#A35A1C',
  'Groceries': '#4F7A2F',
  'Shopping': '#B5671F',
  'Transport': '#2C5F86',
  'Bills & Utilities': '#7A5A2C',
  'Entertainment': '#4B3F8C',
  'Investment': '#1F6E5E',
  'Salary': '#1F5E47',
  'Salary / Income': '#1F5E47',
  'Transfer': '#1F5E47',
  'Software & Cloud': '#3F4F8C',
  'Credit Card / Wallet': '#2C5F86',
  'Others': '#6F6A60',
};

// Fallback for components that haven't migrated to useTheme() yet
export const colors = lightColors;
