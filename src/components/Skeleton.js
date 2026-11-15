import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

// Reusable skeleton box with pulse animation
function SkeletonBox({ width, height, borderRadius = 8, style }) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 800, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        styles.box,
        { width, height, borderRadius, backgroundColor: colors.surface, opacity },
        style,
      ]}
    />
  );
}

// Skeleton row that looks like a transaction item
function TxRowSkeleton() {
  return (
    <View style={styles.txRow}>
      <SkeletonBox width={40} height={40} borderRadius={20} />
      <View style={styles.txRowText}>
        <SkeletonBox width="60%" height={14} />
        <SkeletonBox width="40%" height={12} style={styles.mt6} />
      </View>
      <SkeletonBox width={60} height={14} />
    </View>
  );
}

// Dashboard screen skeleton
export function DashboardSkeleton() {
  return (
    <View style={styles.container}>
      {/* Hero amount area */}
      <SkeletonBox width={120} height={14} />
      <SkeletonBox width="70%" height={48} style={styles.mt8} />
      <SkeletonBox width="90%" height={16} style={styles.mt12} />

      {/* Category bar card */}
      <View style={styles.mt24}>
        <SkeletonBox width="100%" height={120} borderRadius={20} />
      </View>

      {/* Recent header */}
      <View style={[styles.rowBetween, styles.mt32]}>
        <SkeletonBox width={100} height={20} />
        <SkeletonBox width={50} height={14} />
      </View>

      {/* Transaction rows */}
      <TxRowSkeleton />
      <TxRowSkeleton />
      <TxRowSkeleton />
      <TxRowSkeleton />
    </View>
  );
}

// Transactions list screen skeleton
export function TransactionListSkeleton() {
  return (
    <View style={styles.container}>
      {/* Section header */}
      <View style={[styles.rowBetween, styles.mt12]}>
        <SkeletonBox width={100} height={12} />
        <SkeletonBox width={60} height={12} />
      </View>

      {/* Transaction rows */}
      <TxRowSkeleton />
      <TxRowSkeleton />
      <TxRowSkeleton />
      <TxRowSkeleton />
      <TxRowSkeleton />
    </View>
  );
}

// Money screen skeleton
export function MoneySkeleton() {
  return (
    <View style={styles.container}>
      {/* Net worth card */}
      <SkeletonBox width="100%" height={160} borderRadius={24} />

      {/* Section title */}
      <SkeletonBox width={120} height={12} style={styles.mt24} />

      {/* Account rows card */}
      <SkeletonBox width="100%" height={80} borderRadius={20} style={styles.mt8} />
      <SkeletonBox width="100%" height={80} borderRadius={20} style={styles.mt12} />

      {/* Another section */}
      <SkeletonBox width={100} height={12} style={styles.mt24} />
      <SkeletonBox width="100%" height={80} borderRadius={20} style={styles.mt8} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  container: { paddingTop: 8 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  txRowText: { flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mt24: { marginTop: 24 },
  mt32: { marginTop: 32 },
});
