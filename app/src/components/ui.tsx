import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ripple, T } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Ikon dekoratif (di samping teks) — disembunyikan dari pembaca layar. */
export function Icon({ name, size = T.icon.md, color = T.color.foreground }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} accessibilityElementsHidden importantForAccessibility="no" />;
}

/** Tombol ikon 48×48 dengan label wajib untuk pembaca layar. */
export function IconButton({
  icon,
  label,
  onPress,
  color = T.color.foreground,
  size = T.icon.md,
  disabled,
  style,
  rippleColor,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
  disabled?: boolean;
  style?: ViewStyle;
  rippleColor?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      android_ripple={ripple(rippleColor, true)}
      hitSlop={4}
      style={({ pressed }) => [s.iconBtn, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Screen({
  title,
  onBack,
  children,
  right,
  footer,
  scroll = true,
}: {
  title: string;
  onBack?: () => void;
  children: ReactNode;
  right?: ReactNode;
  /** Area tombol tetap di bawah (mis. aksi utama). */
  footer?: ReactNode;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: T.color.background }}>
      <View style={[s.header, { paddingTop: insets.top + T.space.xs }]}>
        {onBack ? <IconButton icon="chevron-back" label="Kembali" onPress={onBack} /> : <View style={{ width: T.space.sm }} />}
        <Text style={s.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {right}
      </View>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ padding: T.space.md, gap: T.space.md, paddingBottom: footer ? T.space.md : insets.bottom + T.space.xl }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>{children}</View>
      )}
      {footer ? <View style={[s.footer, { paddingBottom: insets.bottom + T.space.md }]}>{footer}</View> : null}
    </View>
  );
}

export function Card({ title, children, style }: { title?: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.card, style]}>
      {title ? (
        <Text style={s.cardTitle} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

type BtnKind = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Btn({
  label,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: BtnKind;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const bg = { primary: T.color.primary, danger: T.color.destructive, secondary: T.color.surface, ghost: 'transparent' }[kind];
  const fg = kind === 'primary' || kind === 'danger' ? T.color.onPrimary : kind === 'ghost' ? T.color.primary : T.color.foreground;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      android_ripple={ripple(kind === 'primary' || kind === 'danger' ? 'rgba(255,255,255,0.25)' : undefined)}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'secondary' && { borderWidth: 1, borderColor: T.color.border },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={s.btnInner}>
          {icon ? <Icon name={icon} size={T.icon.sm} color={fg} /> : null}
          <Text style={[s.btnText, { color: fg }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      android_ripple={ripple()}
      style={s.row}
    >
      <View style={{ flex: 1 }}>
        <Text style={s.rowLabel}>{label}</Text>
        {hint ? <Text style={s.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: T.color.primary, false: T.color.border }}
        thumbColor={T.color.surface}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  return (
    <View style={{ gap: T.space.sm }}>
      <Text style={s.rowLabel}>{label}</Text>
      <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: on }}
              android_ripple={ripple()}
              style={[s.segItem, on && { backgroundColor: T.color.primary }]}
            >
              <Text style={[s.segText, on && { color: T.color.onPrimary }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Field({ label, helper, error, ...props }: TextInputProps & { label: string; helper?: string; error?: string | null }) {
  return (
    <View style={{ gap: T.space.xs + 2 }}>
      <Text style={s.rowLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={helper}
        placeholderTextColor={T.color.muted}
        style={[s.input, error ? { borderColor: T.color.destructive } : null]}
        {...props}
      />
      {error ? (
        <Text style={s.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text style={s.hint}>{helper}</Text>
      ) : null}
    </View>
  );
}

type Tone = 'warning' | 'info' | 'success' | 'danger';
const TONES: Record<Tone, { bg: string; fg: string; icon: IconName }> = {
  warning: { bg: T.color.warningBg, fg: T.color.warningFg, icon: 'warning-outline' },
  info: { bg: T.color.infoBg, fg: T.color.infoFg, icon: 'information-circle-outline' },
  success: { bg: T.color.successBg, fg: T.color.successFg, icon: 'checkmark-circle-outline' },
  danger: { bg: '#FEE2E2', fg: T.color.destructive, icon: 'alert-circle-outline' },
};

export function Notice({ children, tone = 'warning' }: { children: ReactNode; tone?: Tone }) {
  const t = TONES[tone];
  return (
    <View style={[s.notice, { backgroundColor: t.bg }]}>
      <Icon name={t.icon} size={T.icon.sm} color={t.fg} />
      <Text style={[s.noticeText, { color: t.fg }]}>{children}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Icon name={icon} size={36} color={T.color.primary} />
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyBody}>{body}</Text>
      {action}
    </View>
  );
}

/** Baris navigasi (label + nilai + panah). */
export function NavRow({ icon, label, value, onPress }: { icon: IconName; label: string; value?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={value} android_ripple={ripple()} style={s.nav}>
      <Icon name={icon} color={T.color.primary} />
      <View style={{ flex: 1 }}>
        <Text style={s.rowLabel}>{label}</Text>
        {value ? <Text style={s.hint}>{value}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={T.icon.sm} color={T.color.muted} />
    </Pressable>
  );
}

export const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: T.space.xs,
    paddingHorizontal: T.space.xs,
    paddingBottom: T.space.xs,
    backgroundColor: T.color.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.color.divider,
  },
  title: { flex: 1, fontSize: T.font.title, fontWeight: '700', color: T.color.foreground },
  footer: {
    paddingHorizontal: T.space.md,
    paddingTop: T.space.md,
    gap: T.space.sm,
    backgroundColor: T.color.surface,
    borderTopWidth: 1,
    borderTopColor: T.color.divider,
  },
  iconBtn: { width: T.touch, height: T.touch, borderRadius: T.touch / 2, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: T.color.surface, borderRadius: T.radius.lg, padding: T.space.md, gap: T.space.md, borderWidth: 1, borderColor: T.color.divider },
  cardTitle: { fontSize: T.font.h2, fontWeight: '700', color: T.color.foreground },
  btn: { minHeight: 52, borderRadius: T.radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: T.space.md, overflow: 'hidden' },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: T.space.sm },
  btnText: { fontSize: T.font.body, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: T.touch },
  rowLabel: { fontSize: T.font.label, color: T.color.foreground, fontWeight: '600' },
  hint: { fontSize: T.font.small, color: T.color.muted, marginTop: 2, lineHeight: 19 },
  error: { fontSize: T.font.small, color: T.color.destructive, fontWeight: '600' },
  seg: { flexDirection: 'row', borderRadius: T.radius.md, borderWidth: 1, borderColor: T.color.border, overflow: 'hidden' },
  segItem: { flex: 1, minHeight: T.touch, alignItems: 'center', justifyContent: 'center', backgroundColor: T.color.surface },
  segText: { fontSize: T.font.label, fontWeight: '600', color: T.color.foreground },
  input: {
    borderWidth: 1,
    borderColor: T.color.border,
    borderRadius: T.radius.md,
    paddingHorizontal: T.space.md,
    paddingVertical: 12,
    minHeight: T.touch,
    fontSize: T.font.body,
    color: T.color.foreground,
    backgroundColor: T.color.surface,
  },
  notice: { flexDirection: 'row', gap: T.space.sm, borderRadius: T.radius.md, padding: T.space.md, alignItems: 'flex-start' },
  noticeText: { flex: 1, fontSize: T.font.small + 1, lineHeight: 20 },
  empty: { alignItems: 'center', paddingVertical: T.space.xl, paddingHorizontal: T.space.md, gap: T.space.sm },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: T.color.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: T.space.sm },
  emptyTitle: { fontSize: T.font.h2, fontWeight: '700', color: T.color.foreground, textAlign: 'center' },
  emptyBody: { fontSize: T.font.body - 1, color: T.color.muted, textAlign: 'center', lineHeight: 22, marginBottom: T.space.md },
  nav: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 56 },
});
