import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { makeRedirectUri } from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { CheckSquare, HeartHandshake, Square } from 'lucide-react-native';
import { API_BASE_URL } from '../config';
import { auth } from '../firebase';
import type { ThemePalette } from '../theme';

interface Props {
  palette: ThemePalette;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

function GoogleButton({
  palette,
  androidClientId,
  webClientId,
  agreed,
  onNotice,
}: {
  palette: ThemePalette;
  androidClientId: string;
  webClientId: string;
  agreed: boolean;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}) {
  const [busy, setBusy] = useState(false);
  const redirectUri = makeRedirectUri({ scheme: 'com.sahelzlabs.keepup' });
  const [req, res, promptAsync] = Google.useIdTokenAuthRequest({
    androidClientId: androidClientId || undefined,
    webClientId: webClientId || undefined,
    redirectUri,
  });

  useEffect(() => {
    if (res?.type === 'success' && res.params?.id_token) {
      setBusy(true);
      const cred = GoogleAuthProvider.credential(res.params.id_token);
      signInWithCredential(auth, cred)
        .catch((err) => {
          onNotice(err instanceof Error ? err.message : 'Google Sign-In failed.', 'err');
        })
        .finally(() => setBusy(false));
    } else if (res?.type === 'error') {
      onNotice('Google Sign-In was cancelled or could not complete.', 'err');
    }
  }, [res, onNotice]);

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={!req || busy}
      onPress={() => {
        if (!agreed) {
          onNotice('Please accept the Terms & Privacy Policy first.', 'err');
          return;
        }
        void promptAsync();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        backgroundColor: palette.card,
        borderColor: palette.teal,
        borderWidth: 1.5,
        borderRadius: 14,
        paddingVertical: 14,
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={palette.teal} />
      ) : (
        <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
          Continue with Google
        </Text>
      )}
    </TouchableOpacity>
  );
}

export const AuthScreen: React.FC<Props> = ({ palette, onNotice }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [busy, setBusy] = useState(false);

  const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';
  const googleConfigured =
    Platform.OS === 'android' ? Boolean(androidClientId) : Boolean(androidClientId || webClientId);

  const handleEmailAuth = async () => {
    if (!agreed) {
      onNotice('Please accept the Terms of Service and Privacy Policy to continue.', 'err');
      return;
    }
    if (!email.trim() || password.length < 6) {
      onNotice('Enter a valid email and a password of at least 6 characters.', 'err');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        onNotice('Incorrect email or password. Please try again.', 'err');
      } else if (code === 'auth/email-already-in-use') {
        onNotice('An account with this email already exists. Switch to Sign In.', 'err');
      } else {
        onNotice(err instanceof Error ? err.message : 'Unable to sign in right now.', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 18 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 60,
              height: 60,
              borderRadius: 18,
              backgroundColor: palette.tealSoft,
              borderColor: palette.cardBorder,
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <HeartHandshake size={28} color={palette.teal} />
          </View>
          <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }}>
            SAHELZ LABS · KEE PUP
          </Text>
          <Text style={{ color: palette.text, fontSize: 24, fontWeight: '900', textAlign: 'center' }}>
            {mode === 'signin' ? 'Welcome Back' : 'Create Your Free Account'}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
            Sync your contacts, special occasions, and smart AI reminders securely across Android &amp; Web.
          </Text>
        </View>

        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 22,
            padding: 20,
            gap: 12,
          }}
        >
          {googleConfigured && (
            <>
              <GoogleButton
                palette={palette}
                androidClientId={androidClientId}
                webClientId={webClientId}
                agreed={agreed}
                onNotice={onNotice}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: palette.cardBorder }} />
                <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>OR EMAIL</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: palette.cardBorder }} />
              </View>
            </>
          )}

          {mode === 'signup' && (
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Your full name"
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.inputBg,
                color: palette.text,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                fontSize: 14,
              }}
            />
          )}

          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            placeholderTextColor={palette.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            style={{
              backgroundColor: palette.inputBg,
              color: palette.text,
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 14,
            }}
          />

          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password (min 6 characters)"
            placeholderTextColor={palette.textMuted}
            secureTextEntry
            style={{
              backgroundColor: palette.inputBg,
              color: palette.text,
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 14,
            }}
          />

          <TouchableOpacity
            onPress={() => setAgreed((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 }}
          >
            {agreed ? (
              <CheckSquare size={18} color={palette.teal} style={{ marginTop: 1 }} />
            ) : (
              <Square size={18} color={palette.textMuted} style={{ marginTop: 1 }} />
            )}
            <Text style={{ flex: 1, color: palette.textMuted, fontSize: 12, lineHeight: 17 }}>
              I agree to the{' '}
              <Text
                style={{ color: palette.tealText, fontWeight: '700' }}
                onPress={() => void Linking.openURL(`${API_BASE_URL}/terms`)}
              >
                Terms of Service
              </Text>{' '}
              and{' '}
              <Text
                style={{ color: palette.tealText, fontWeight: '700' }}
                onPress={() => void Linking.openURL(`${API_BASE_URL}/privacy`)}
              >
                Privacy Policy
              </Text>
              .
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={busy}
            onPress={handleEmailAuth}
            style={{
              backgroundColor: palette.teal,
              borderRadius: 14,
              paddingVertical: 14,
              alignItems: 'center',
              marginTop: 2,
            }}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
            style={{ alignItems: 'center', paddingVertical: 6 }}
          >
            <Text style={{ color: palette.tealText, fontSize: 13, fontWeight: '700' }}>
              {mode === 'signin'
                ? 'New to Kee Pup? Create a Free Account'
                : 'Already have an account? Sign In'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
