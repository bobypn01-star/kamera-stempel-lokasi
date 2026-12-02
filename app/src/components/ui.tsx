import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, Fragment, isValidElement, useState, type ComponentProps, type ReactNode } from 'react';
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
import { F, ripple, T, type } from '../theme';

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
  subtitle,
  onBack,
  children,
  right,
  footer,
  scroll = true,
}: {
  title: string;
  subtitle?: string;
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
        <View style={s.headerBar}>
          {onBack ? <IconButton icon="arrow-back" label="Kembali" onPress={onBack} /> : <View />}
          <View style={s.headerRight}>{right}</View>
        </View>
        <Text style={s.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      </View>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: T.space.md, paddingTop: T.space.sm, gap: T.space.lg, paddingBottom: footer ? T.space.lg : insets.bottom + T.space.xl }}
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

/** Judul bagian kecil (huruf kapital) di atas kelompok. */
export function Overline({ children, style }: { children: ReactNode; style?: object }) {
  return (
    <Text style={[type.overline, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/**
 * Kelompok konten: judul kecil di luar + blok putih.
 * `divided` = baris-baris dipisah garis (gaya daftar pengaturan), tanpa padding vertikal.
 */
export function Card({
  title,
  children,
  style,
  divided,
  note,
}: {
  title?: string;
  children: ReactNode;
  style?: ViewStyle;
  divided?: boolean;
  note?: string;
}) {
  const items = Children.toArray(children).filter((c) => isValidElement(c));
  return (
    <View style={{ gap: T.space.sm }}>
      {title ? <Overline style={{ paddingHorizontal: T.space.xs }}>{title}</Overline> : null}
      <View style={[s.card, divided ? s.cardDivided : s.cardPadded, style]}>
        {divided
          ? items.map((c, i) => (
              <Fragment key={i}>
                {i > 0 && <View style={s.divider} />}
                {c}
              </Fragment>
            ))
          : children}
      </View>
      {note ? <Text style={[type.small, { paddingHorizontal: T.space.xs }]}>{note}</Text> : null}
    </View>
  );
}

type BtnKind = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

const BTN: Record<BtnKind, { bg: string; fg: string; border?: string; ripple: string }> = {
  primary: { bg: T.color.primary, fg: T.color.onPrimary, ripple: 'rgba(255,255,255,0.22)' },
  secondary: { bg: T.color.primarySoft, fg: T.color.onPrimarySoft, ripple: 'rgba(11,122,67,0.16)' },
  outline: { bg: T.color.surface, fg: T.color.foreground, border: T.color.border, ripple: 'rgba(17,24,20,0.08)' },
  danger: { bg: T.color.destructiveSoft, fg: T.color.destructive, ripple: 'rgba(180,35,24,0.14)' },
  ghost: { bg: 'transparent', fg: T.color.primary, ripple: 'rgba(11,122,67,0.12)' },
};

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
  const k = BTN[kind];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      android_ripple={ripple(k.ripple)}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: k.bg, opacity: disabled ? 0.45 : pressed ? 0.9 : 1 },
        k.border ? { borderWidth: 1, borderColor: k.border } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={k.fg} />
      ) : (
        <View style={s.btnInner}>
          {icon ? <Icon name={icon} size={T.icon.sm} color={k.fg} /> : null}
          <Text style={[s.btnText, { color: k.fg }]} numberOfLines={1}>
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
        <Text style={type.label}>{label}</Text>
        {hint ? <Text style={[type.small, { marginTop: 2 }]}>{hint}</Text> : null}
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

/** Pemilih bersegmen gaya "pil": jalur abu, pilihan aktif putih. */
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
    <View style={[s.row, { flexDirection: 'column', alignItems: 'stretch', gap: T.space.sm }]}>
      <Text style={type.label}>{label}</Text>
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
              style={[s.segItem, on && s.segOn]}
            >
              <Text style={[s.segText, on && { color: T.color.onPrimarySoft, fontFamily: F.bold }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Field({
  label,
  helper,
  error,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { label: string; helper?: string; error?: string | null }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: T.space.xs + 2 }}>
      <Text style={type.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={helper}
        placeholderTextColor="#7C857F"
        style={[s.input, focused && s.inputFocus, error ? { borderColor: T.color.destructive } : null]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
      {error ? (
        <Text style={[type.small, { color: T.color.destructive, fontFamily: F.semibold }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text style={type.small}>{helper}</Text>
      ) : null}
    </View>
  );
}

type Tone = 'warning' | 'info' | 'success' | 'danger';
const TONES: Record<Tone, { bg: string; fg: string; icon: IconName }> = {
  warning: { bg: T.color.warningBg, fg: T.color.warningFg, icon: 'warning-outline' },
  info: { bg: T.color.infoBg, fg: T.color.infoFg, icon: 'information-circle-outline' },
  success: { bg: T.color.successBg, fg: T.color.successFg, icon: 'checkmark-circle-outline' },
  danger: { bg: T.color.destructiveSoft, fg: T.color.destructive, icon: 'alert-circle-outline' },
};

export function Notice({ children, tone = 'warning' }: { children: ReactNode; tone?: Tone }) {
  const t = TONES[tone];
  return (
    <View style={[s.notice, { backgroundColor: t.bg }]}>
      <Icon name={t.icon} size={T.icon.sm} color={t.fg} />
      <Text style={[type.small, { flex: 1, color: t.fg, fontSize: 14, lineHeight: 20 }]}>{children}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Icon name={icon} size={32} color={T.color.primary} />
      </View>
      <Text style={[type.h2, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[type.body, { color: T.color.muted, textAlign: 'center', fontSize: 15 }]}>{body}</Text>
      {action}
    </View>
  );
}

/** Baris navigasi (ikon + label + nilai + panah). */
export function NavRow({ icon, label, value, onPress }: { icon: IconName; label: string; value?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={value} android_ripple={ripple()} style={s.row}>
      <View style={s.navIcon}>
        <Icon name={icon} size={T.icon.sm} color={T.color.onPrimarySoft} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.label}>{label}</Text>
        {value ? <Text style={[type.small, { marginTop: 2 }]}>{value}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={T.icon.sm} color={T.color.muted} />
    </Pressable>
  );
}

export const s = StyleSheet.create({
  header: { backgroundColor: T.color.background, paddingHorizontal: T.space.md, paddingBottom: T.space.sm },
  headerBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: T.touch, marginLeft: -T.space.sm, marginRight: -T.space.sm },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  title: { ...type.title, marginTop: 2 },
  subtitle: { ...type.small, fontSize: 14, marginTop: 2 },
  footer: {
    paddingHorizontal: T.space.md,
    paddingTop: T.space.md,
    gap: T.space.sm,
    backgroundColor: T.color.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: T.color.border,
  },
  iconBtn: { width: T.touch, height: T.touch, borderRadius: T.touch / 2, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: T.color.surface, borderRadius: T.radius.lg, overflow: 'hidden' },
  cardPadded: { padding: T.space.md, gap: T.space.md },
  cardDivided: {},
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: T.color.border, marginLeft: T.space.md },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: T.space.md, overflow: 'hidden' },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: T.space.sm },
  btnText: { fontFamily: F.bold, fontSize: T.font.body },
  row: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 56, paddingHorizontal: T.space.md, paddingVertical: 12 },
  seg: { flexDirection: 'row', borderRadius: T.radius.md, backgroundColor: T.color.divider, padding: 3 },
  segItem: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: T.radius.sm + 2 },
  segOn: { backgroundColor: T.color.surface, elevation: 1, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segText: { fontFamily: F.semibold, fontSize: T.font.label, color: T.color.muted },
  input: {
    borderWidth: 1.5,
    borderColor: T.color.border,
    borderRadius: T.radius.md,
    paddingHorizontal: T.space.md,
    paddingVertical: 12,
    minHeight: 52,
    fontFamily: F.medium,
    fontSize: T.font.body,
    color: T.color.foreground,
    backgroundColor: '#FAFBF9',
  },
  inputFocus: { borderColor: T.color.primary, backgroundColor: T.color.surface },
  notice: { flexDirection: 'row', gap: T.space.sm, borderRadius: T.radius.md, padding: 12, alignItems: 'flex-start' },
  empty: { alignItems: 'center', paddingVertical: T.space.xl, paddingHorizontal: T.space.lg, gap: T.space.sm },
  emptyIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: T.color.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: T.space.sm },
  navIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: T.color.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
