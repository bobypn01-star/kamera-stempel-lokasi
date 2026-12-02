import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/AppContext';
import { ServiceProvider } from './src/ServiceContext';
import { CameraScreen } from './src/screens/CameraScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { LocationFormScreen } from './src/screens/LocationFormScreen';
import { LocationsScreen } from './src/screens/LocationsScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { PreviewScreen, type PhotoItem } from './src/screens/PreviewScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { WhatsAppScreen } from './src/screens/WhatsAppScreen';
import { T } from './src/theme';
import type { LocationTemplate } from './src/types';

/** Alur: Pilih lokasi → Kamera → Pratinjau (kirim otomatis) → Foto berikutnya. */
type Route = 'locations' | 'locationForm' | 'camera' | 'preview' | 'settings' | 'whatsapp' | 'history';

function Root() {
  const { ready, settings, updateSettings, activeTemplate } = useApp();
  const [stack, setStack] = useState<Route[]>(['locations']);
  const [item, setItem] = useState<PhotoItem | null>(null);
  const [last, setLast] = useState<PhotoItem | null>(null);
  const [editing, setEditing] = useState<LocationTemplate | null>(null);

  const route = stack[stack.length - 1];
  const push = (r: Route) => setStack((s) => [...s, r]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  /** Ganti layar teratas (mis. form lokasi → kamera) tanpa menumpuk riwayat. */
  const replace = (r: Route) => setStack((s) => [...s.slice(0, -1), r]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        pop();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length]);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: T.color.background }}>
        <ActivityIndicator color={T.color.primary} size="large" />
      </View>
    );
  }

  if (!settings.onboarded) {
    return (
      <OnboardingScreen
        onDone={(next) => {
          updateSettings({ onboarded: true });
          setStack(next === 'whatsapp' ? ['locations', 'whatsapp'] : ['locations']);
        }}
      />
    );
  }

  switch (route) {
    case 'locationForm':
      return <LocationFormScreen key={editing?.id ?? 'new'} initial={editing} onDone={pop} onSavedOpenCamera={() => replace('camera')} />;
    case 'camera':
      // Kamera hanya terbuka bila lokasi sudah dipilih.
      if (!activeTemplate) return <LocationsFallback onReady={pop} />;
      return (
        <CameraScreen
          onCaptured={(photo, stamp) => {
            setItem({ photo, stamp });
            push('preview');
          }}
          onChangeLocation={pop}
          lastThumbUri={last?.finalUri ?? null}
          onOpenLast={() => {
            if (!last) return;
            setItem(last);
            push('preview');
          }}
        />
      );
    case 'preview':
      return item ? (
        <PreviewScreen
          key={item.photo.uri}
          item={item}
          onChange={(it) => {
            setItem(it);
            setLast(it);
          }}
          onNext={pop}
          onOpenWhatsApp={() => push('whatsapp')}
        />
      ) : null;
    case 'settings':
      return <SettingsScreen onBack={pop} onOpenWhatsApp={() => push('whatsapp')} />;
    case 'whatsapp':
      return <WhatsAppScreen onBack={pop} />;
    case 'history':
      return <HistoryScreen onBack={pop} />;
    default:
      return (
        <LocationsScreen
          onPick={() => push('camera')}
          onAdd={() => {
            setEditing(null);
            push('locationForm');
          }}
          onEdit={(t) => {
            setEditing(t);
            push('locationForm');
          }}
          onSettings={() => push('settings')}
          onWhatsApp={() => push('whatsapp')}
          onHistory={() => push('history')}
        />
      );
  }
}

/** Pengaman: lokasi terhapus saat kamera dibuka → kembali ke daftar. */
function LocationsFallback({ onReady }: { onReady: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onReady(), []);
  return null;
}

export default function App() {
  // Huruf Plus Jakarta Sans; bila gagal dimuat, aplikasi tetap jalan dengan huruf sistem.
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: T.color.background }} />;
  }
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ServiceProvider>
          <StatusBar style="dark" />
          <Root />
        </ServiceProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
