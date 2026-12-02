import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/AppContext';
import { useLiveLocation } from './src/location';
import { CameraScreen } from './src/screens/CameraScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { PreviewScreen, type PhotoItem } from './src/screens/PreviewScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TemplatesScreen } from './src/screens/TemplatesScreen';
import { WhatsAppScreen } from './src/screens/WhatsAppScreen';

type Route = 'camera' | 'preview' | 'settings' | 'templates' | 'whatsapp';

function Root() {
  const { ready, settings, updateSettings } = useApp();
  const [stack, setStack] = useState<Route[]>(['camera']);
  const [item, setItem] = useState<PhotoItem | null>(null);
  const [last, setLast] = useState<PhotoItem | null>(null);
  // GPS tetap aktif di seluruh aplikasi agar alamat sudah siap saat kembali ke kamera.
  const live = useLiveLocation(ready && settings.onboarded);

  const route = stack[stack.length - 1];
  const push = (r: Route) => setStack((s) => [...s, r]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));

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
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!settings.onboarded) {
    return (
      <OnboardingScreen
        onDone={(next) => {
          updateSettings({ onboarded: true });
          setStack(next === 'whatsapp' ? ['camera', 'whatsapp'] : ['camera']);
        }}
      />
    );
  }

  switch (route) {
    case 'preview':
      return item ? (
        <PreviewScreen
          key={item.photo.uri}
          item={item}
          onChange={(it) => {
            setItem(it);
            setLast(it);
          }}
          onRetake={pop}
          onOpenWhatsApp={() => push('whatsapp')}
        />
      ) : null;
    case 'settings':
      return (
        <SettingsScreen
          onBack={pop}
          onOpenTemplates={() => push('templates')}
          onOpenWhatsApp={() => push('whatsapp')}
        />
      );
    case 'templates':
      return <TemplatesScreen onBack={pop} />;
    case 'whatsapp':
      return <WhatsAppScreen onBack={pop} />;
    default:
      return (
        <CameraScreen
          onCaptured={(photo, stamp) => {
            setItem({ photo, stamp });
            push('preview');
          }}
          onOpenSettings={() => push('settings')}
          onOpenTemplates={() => push('templates')}
          live={live}
          lastThumbUri={last?.finalUri ?? null}
          onOpenLast={() => {
            if (!last) return;
            setItem(last);
            push('preview');
          }}
        />
      );
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="auto" />
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}
