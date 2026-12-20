import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeRedirectUri } from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import * as Contacts from 'expo-contacts';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { Bell, Camera, CheckCircle2, RefreshCw, ShieldCheck, Users, WifiOff } from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
const NativeWebView = WebView as unknown as React.ComponentType<Record<string, unknown>>;
import { OnboardingCarousel } from './src/components/OnboardingCarousel';
import { API_BASE_URL } from './src/config';
import { importPhoneContacts, requestAndroidNotificationPermission, scheduleOfflineOccasionReminders } from './src/services/native';
import { useAuroraTheme } from './src/theme';

const OFFLINE_SNAPSHOT_KEY = '@keepup_offline_snapshot';

const NATIVE_SHELL_JS = `
(function() {
  try {
    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.appendChild(meta);
    }
    meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
    var style = document.getElementById('__keepup_native_css');
    if (!style) {
      style = document.createElement('style');
      style.id = '__keepup_native_css';
      style.textContent = '* { -webkit-tap-highlight-color: transparent; } html, body { overscroll-behavior-y: contain; -webkit-touch-callout: none; }';
      document.head.appendChild(style);
    }
  } catch (e) {}
})();
true;
`;

WebBrowser.maybeCompleteAuthSession();

const APP_URL = `${API_BASE_URL}/app`;

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#040d11', justifyContent: 'center', padding: 24 }}>
          <View
            style={{
              backgroundColor: '#091b22',
              borderRadius: 20,
              padding: 22,
              borderWidth: 1,
              borderColor: 'rgba(20,184,166,0.35)',
              gap: 12,
            }}
          >
            <Text style={{ color: '#5eead4', fontSize: 12, fontWeight: '800' }}>KEE PUP</Text>
            <Text style={{ color: '#f1f5f9', fontSize: 17, fontWeight: '800' }}>
              Something interrupted the screen
            </Text>
            <Text style={{ color: '#94a3b8', fontSize: 13 }}>{this.state.error.message}</Text>
            <TouchableOpacity
              onPress={() => this.setState({ error: null })}
              style={{
                backgroundColor: '#14b8a6',
                borderRadius: 12,
                paddingVertical: 13,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>Reload App</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: '#040d11' }}>
      <AppErrorBoundary>
        <KeePupNativeShell />
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

function NativeGoogleAuthHelper({
  androidClientId,
  webClientId,
  triggerRef,
  onIdToken,
  onNotice,
}: {
  androidClientId: string;
  webClientId: string;
  triggerRef: React.MutableRefObject<(() => void) | null>;
  onIdToken: (idToken: string) => void;
  onNotice: (text: string, tone?: 'ok' | 'err') => void;
}) {
  const [req, res, promptAsync] = Google.useIdTokenAuthRequest({
    androidClientId: androidClientId || undefined,
    webClientId: webClientId || undefined,
    redirectUri: makeRedirectUri({
      native: 'com.sahelzlabs.keepup:/oauthredirect',
    }),
  });

  useEffect(() => {
    triggerRef.current = () => {
      if (!req) {
        onNotice('Google Sign-In is still initializing. Please try again in a second.', 'err');
        return;
      }
      void promptAsync();
    };
  }, [req, promptAsync, triggerRef, onNotice]);

  useEffect(() => {
    if (res?.type === 'success' && res.params?.id_token) {
      onIdToken(res.params.id_token);
    } else if (res?.type === 'error') {
      onNotice('Google Sign-In was cancelled or could not complete.', 'err');
    }
  }, [res, onIdToken, onNotice]);

  return null;
}

function KeePupNativeShell() {
  const { palette } = useAuroraTheme('auto');
  const webRef = useRef<{
    goBack: () => void;
    reload: () => void;
    injectJavaScript: (script: string) => void;
  } | null>(null);
  const googleTriggerRef = useRef<(() => void) | null>(null);

  const [step, setStep] = useState<'loading' | 'onboarding' | 'permissions' | 'app'>('loading');
  const [canGoBack, setCanGoBack] = useState(false);
  const [webLoading, setWebLoading] = useState(true);
  const [webError, setWebError] = useState(false);
  const [permsBusy, setPermsBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [offlineSnapshot, setOfflineSnapshot] = useState<{
    contacts: Array<{ id: string; name: string; category: string; relationship: string; phone: string; email: string }>;
    occasions: Array<{ id: string; title: string; contactName: string; monthDay: string; reminderDaysBefore?: number }>;
  } | null>(null);

  const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
  const googleReady =
    Platform.OS === 'android'
      ? Boolean(googleAndroidClientId)
      : Boolean(googleAndroidClientId || googleWebClientId);

  const showNotice = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice({ text, tone });
    setTimeout(() => setNotice(null), 4000);
  };

  useEffect(() => {
    void (async () => {
      const [onb, permDone, cachedSnap] = await Promise.all([
        AsyncStorage.getItem('@keepup_onboarded'),
        AsyncStorage.getItem('@keepup_perms_done'),
        AsyncStorage.getItem(OFFLINE_SNAPSHOT_KEY),
      ]);
      if (cachedSnap) {
        try {
          setOfflineSnapshot(JSON.parse(cachedSnap));
        } catch {
          // ignore
        }
      }
      if (onb !== 'true') {
        setStep('onboarding');
      } else if (permDone !== 'true') {
        setStep('permissions');
      } else {
        setStep('app');
      }
    })();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'app' && canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    const notifSub = Notifications.addNotificationResponseReceivedListener(() => {
      webRef.current?.injectJavaScript("window.__keepupOpenSection?.('occasions'); true;");
    });
    return () => {
      sub.remove();
      notifSub.remove();
    };
  }, [step, canGoBack]);

  const handleGrantPermissions = async () => {
    setPermsBusy(true);
    try {
      await requestAndroidNotificationPermission().catch(() => false);
      await Contacts.requestPermissionsAsync().catch(() => undefined);
      await ImagePicker.requestCameraPermissionsAsync().catch(() => undefined);
    } finally {
      await AsyncStorage.setItem('@keepup_perms_done', 'true');
      setPermsBusy(false);
      setStep('app');
    }
  };

  const handleWebMessage = async (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as { type?: string };
      if (payload.type === 'REQUEST_GOOGLE_SIGN_IN') {
        if (!googleReady || !googleTriggerRef.current) {
          showNotice('Google Sign-In client ID is not configured yet.', 'err');
          return;
        }
        googleTriggerRef.current();
      } else if (payload.type === 'IMPORT_PHONE_CONTACTS') {
        try {
          const rows = await importPhoneContacts(50);
          if (rows.length === 0) {
            showNotice('No contacts with names were found on your phone.', 'err');
            webRef.current?.injectJavaScript('window.__keepupNativeContactsImport?.([]); true;');
            return;
          }
          const json = JSON.stringify(rows).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          webRef.current?.injectJavaScript(
            `window.__keepupNativeContactsImport?.(JSON.parse('${json}')); true;`,
          );
          showNotice(`Imported ${rows.length} contacts from your phone!`, 'ok');
        } catch (err) {
          showNotice(
            err instanceof Error ? err.message : 'Please allow Contacts permission in Android Settings.',
            'err',
          );
          webRef.current?.injectJavaScript('window.__keepupNativeContactsImport?.([]); true;');
        }
      } else if (payload.type === 'SYNC_OFFLINE_CACHE') {
        const snap = (payload as { payload?: typeof offlineSnapshot }).payload;
        if (snap) {
          setOfflineSnapshot(snap);
          void AsyncStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(snap));
          if (Array.isArray(snap.occasions)) {
            void scheduleOfflineOccasionReminders(snap.occasions);
          }
        }
      }
    } catch {
      // Ignore non-JSON messages
    }
  };

  if (step === 'loading') {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: palette.bg }]}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={palette.teal} />
      </SafeAreaView>
    );
  }

  if (step === 'onboarding') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top', 'bottom']}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <OnboardingCarousel
          palette={palette}
          onFinish={() => {
            void AsyncStorage.setItem('@keepup_onboarded', 'true');
            setStep('permissions');
          }}
        />
      </SafeAreaView>
    );
  }

  if (step === 'permissions') {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', padding: 24 }}
        edges={['top', 'bottom']}
      >
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 24,
            padding: 24,
            gap: 16,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: palette.tealSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldCheck size={22} color={palette.teal} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
                QUICK SETUP
              </Text>
              <Text style={{ color: palette.text, fontSize: 19, fontWeight: '800' }}>
                Enable Helpful Permissions
              </Text>
            </View>
          </View>

          <Text style={{ color: palette.textMuted, fontSize: 13, lineHeight: 19 }}>
            Allow these permissions once so Kee Pup can remind you on time, import contacts from
            your phone, and scan written lists.
          </Text>

          {[
            { icon: Bell, title: 'Notifications', desc: 'Get reminded 2 days before birthdays & milestones.' },
            { icon: Users, title: 'Phone Contacts', desc: 'Import friends and clients in one tap.' },
            { icon: Camera, title: 'Camera', desc: 'Snap handwritten lists or business cards with AI.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <View
                key={item.title}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: palette.inputBg,
                }}
              >
                <Icon size={18} color={palette.teal} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
                    {item.title}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>{item.desc}</Text>
                </View>
                <CheckCircle2 size={16} color={palette.teal} />
              </View>
            );
          })}

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={permsBusy}
            onPress={handleGrantPermissions}
            style={{
              backgroundColor: palette.teal,
              borderRadius: 14,
              paddingVertical: 15,
              alignItems: 'center',
              marginTop: 4,
            }}
          >
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>
              {permsBusy ? 'Setting up...' : 'Allow & Open Kee Pup'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              void AsyncStorage.setItem('@keepup_perms_done', 'true');
              setStep('app');
            }}
            style={{ alignItems: 'center', paddingVertical: 6 }}
          >
            <Text style={{ color: palette.textMuted, fontSize: 13, fontWeight: '600' }}>
              Skip for now
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top', 'bottom']}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />

      {googleReady && (
        <NativeGoogleAuthHelper
          androidClientId={googleAndroidClientId}
          webClientId={googleWebClientId}
          triggerRef={googleTriggerRef}
          onNotice={showNotice}
          onIdToken={(idToken) => {
            const safeToken = idToken.replace(/'/g, "\\'");
            webRef.current?.injectJavaScript(
              `window.__keepupNativeGoogleSignIn?.('${safeToken}'); true;`,
            );
          }}
        />
      )}

      {notice && (
        <View
          style={{
            position: 'absolute',
            top: 48,
            left: 16,
            right: 16,
            zIndex: 50,
            backgroundColor: palette.card,
            borderColor: notice.tone === 'err' ? '#ef4444' : palette.teal,
            borderWidth: 1,
            borderRadius: 16,
            padding: 14,
            elevation: 8,
          }}
        >
          <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }}>
            {notice.text}
          </Text>
        </View>
      )}

      {webError ? (
        <ScrollView
          style={{ flex: 1, backgroundColor: palette.bg }}
          contentContainerStyle={{ padding: 20, gap: 16 }}
        >
          <View
            style={{
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
              borderWidth: 1,
              borderRadius: 20,
              padding: 20,
              alignItems: 'center',
              gap: 10,
            }}
          >
            <WifiOff size={34} color={palette.teal} />
            <Text style={{ color: palette.text, fontSize: 17, fontWeight: '800', textAlign: 'center' }}>
              Offline Mode Active
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
              {offlineSnapshot
                ? 'You are offline, but your local Kee Pup reminders and cached contacts remain ready below.'
                : 'Kee Pup needs an internet connection on first sync. Connect to Wi-Fi or mobile data and tap Retry.'}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setWebError(false);
                setWebLoading(true);
                webRef.current?.reload();
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: palette.teal,
                borderRadius: 12,
                paddingHorizontal: 20,
                paddingVertical: 11,
                marginTop: 4,
              }}
            >
              <RefreshCw size={15} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Reconnect & Sync</Text>
            </TouchableOpacity>
          </View>

          {offlineSnapshot && offlineSnapshot.occasions.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>
                UPCOMING OCCASIONS (CACHED)
              </Text>
              {offlineSnapshot.occasions.slice(0, 12).map((occ) => (
                <View
                  key={occ.id}
                  style={{
                    backgroundColor: palette.card,
                    borderColor: palette.cardBorder,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 14,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
                      {occ.title}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 12 }}>{occ.contactName}</Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: palette.tealSoft,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 10,
                    }}
                  >
                    <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>
                      {occ.monthDay}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {offlineSnapshot && offlineSnapshot.contacts.length > 0 && (
            <View style={{ gap: 10 }}>
              <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>
                SAVED CONTACTS ({offlineSnapshot.contacts.length})
              </Text>
              {offlineSnapshot.contacts.slice(0, 20).map((c) => (
                <View
                  key={c.id}
                  style={{
                    backgroundColor: palette.card,
                    borderColor: palette.cardBorder,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 14,
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>{c.name}</Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>{c.relationship}</Text>
                  </View>
                  {(c.phone || c.email) && (
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      {c.phone ? (
                        <TouchableOpacity
                          onPress={() => void Linking.openURL(`tel:${c.phone}`)}
                          style={{
                            backgroundColor: palette.tealSoft,
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 10,
                          }}
                        >
                          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>
                            Call
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                      {c.phone ? (
                        <TouchableOpacity
                          onPress={() => void Linking.openURL(`sms:${c.phone}`)}
                          style={{
                            backgroundColor: palette.inputBg,
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            borderRadius: 10,
                          }}
                        >
                          <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                            SMS
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <NativeWebView
            ref={webRef}
            source={{ uri: APP_URL }}
            style={{ flex: 1, backgroundColor: palette.bg }}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            injectedJavaScript={NATIVE_SHELL_JS}
            overScrollMode="never"
            bounces={false}
            onNavigationStateChange={(nav: { canGoBack?: boolean }) =>
              setCanGoBack(Boolean(nav.canGoBack))
            }
            onLoadStart={() => setWebLoading(true)}
            onLoadEnd={() => setWebLoading(false)}
            onError={() => {
              setWebLoading(false);
              setWebError(true);
            }}
            onMessage={handleWebMessage}
            onShouldStartLoadWithRequest={(req: { url?: string }) => {
              const url = req.url || '';
              if (
                url.startsWith('mailto:') ||
                url.startsWith('sms:') ||
                url.startsWith('tel:') ||
                url.startsWith('https://wa.me/') ||
                url.startsWith('whatsapp:')
              ) {
                void Linking.openURL(url).catch(() =>
                  showNotice('Could not open external messaging app.', 'err'),
                );
                return false;
              }
              if (url.startsWith('https://checkout.flutterwave.com')) {
                void WebBrowser.openBrowserAsync(url);
                return false;
              }
              return true;
            }}
          />
          {webLoading && (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', gap: 12 },
              ]}
            >
              <ActivityIndicator size="large" color={palette.teal} />
              <Text style={{ color: palette.textMuted, fontSize: 13, fontWeight: '600' }}>
                Loading your Kee Pup workspace...
              </Text>
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
