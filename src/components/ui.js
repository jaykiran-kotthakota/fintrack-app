import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { categoryColors } from '../theme/colors';
import { fonts } from '../theme/fonts';
import { isSelfTransfer } from '../utils/money';
import { initials, signedINR, formatINR } from '../utils/format';

export function Avatar({ name, category, size = 40 }) {
  const { colors, isDarkMode } = useTheme();
  const fg = isDarkMode ? colors.text : (categoryColors[category] || colors.textMuted);
  const bg = (categoryColors[category] || colors.textMuted) + (isDarkMode ? '40' : '1F');
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg }]}>
      <Text style={{ fontFamily: fonts.sansSemi, fontSize: size * 0.36, color: fg }}>{initials(name)}</Text>
    </View>
  );
}

export function TxRow({ tx, meta, onPress, decimals = 0, last }) {
  const { colors } = useTheme();
  const isCredit = tx.type === 'credit';
  const selfTransfer = isSelfTransfer(tx);
  const amountColor = selfTransfer ? colors.textMuted : isCredit ? colors.success : colors.text;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.txRow, !last && { borderBottomWidth: 1, borderBottomColor: colors.border }, pressed && { opacity: 0.6 }]}
    >
      <Avatar name={tx.merchant || tx.category} category={tx.category} />
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={[styles.txName, { color: colors.text }]} numberOfLines={1}>{tx.merchant || tx.category}</Text>
        <Text style={[styles.txMeta, { color: colors.textMuted }]} numberOfLines={1}>{selfTransfer ? `Self transfer${meta ? ` · ${meta}` : ''}` : meta}</Text>
      </View>
      <Text style={[styles.txAmount, { color: amountColor }]}>
        {signedINR(tx, decimals)}
      </Text>
    </Pressable>
  );
}

export function Segmented({ options, value, onChange }) {
  const { colors, isDarkMode } = useTheme();
  return (
    <View style={[styles.segTrack, { backgroundColor: colors.surfaceAlt }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, active && { backgroundColor: isDarkMode ? colors.border : colors.surface }]}
          >
            <Text style={{ fontFamily: active ? fonts.sansSemi : fonts.sans, fontSize: 15, color: active ? colors.text : colors.textMuted }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, { borderColor: active ? colors.ink : colors.border, backgroundColor: active ? colors.ink : 'transparent' }]}
    >
      <Text style={{ fontFamily: active ? fonts.sansMedium : fonts.sans, fontSize: 14, color: active ? colors.onInk : colors.text }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ style, children }) {
  const { colors } = useTheme();
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>{children}</View>;
}

export function Toggle({ value, onChange }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => onChange(!value)} style={[styles.toggle, { backgroundColor: value ? colors.primary : colors.surfaceAlt }]}>
      <View style={[styles.knob, { alignSelf: value ? 'flex-end' : 'flex-start' }]} />
    </Pressable>
  );
}

export function ScreenTitle({ children, style }) {
  const { colors } = useTheme();
  return <Text style={[styles.screenTitle, { color: colors.text }, style]}>{children}</Text>;
}

export function ProgressBar({ pct, color }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.barTrack, { backgroundColor: colors.track }]}>
      <View style={{ width: `${Math.max(pct * 100, 1.2)}%`, height: '100%', borderRadius: 5, backgroundColor: color }} />
    </View>
  );
}

export { formatINR };

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  txName: { fontFamily: fonts.sansMedium, fontSize: 16, marginBottom: 2 },
  txMeta: { fontFamily: fonts.sans, fontSize: 13 },
  txAmount: { fontFamily: fonts.sansMedium, fontSize: 16, marginLeft: 12 },
  segTrack: { flexDirection: 'row', borderRadius: 16, padding: 4 },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 12 },
  chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20, borderWidth: 1, marginRight: 8 },
  card: { borderRadius: 24, borderWidth: 1, padding: 20 },
  toggle: { width: 46, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  screenTitle: { fontFamily: fonts.serif, fontSize: 40, letterSpacing: -0.8, marginBottom: 16 },
  barTrack: { height: 8, borderRadius: 5, overflow: 'hidden' },
});
