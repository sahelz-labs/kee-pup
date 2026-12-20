import { Audio } from 'expo-av';
import * as Contacts from 'expo-contacts';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { ChannelType } from '../types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function requestAndroidNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('keepup-reminders', {
      name: 'Kee Pup Occasion Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#14b8a6',
    });
  }
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function scheduleLocalReminder(title: string, body: string, secondsFromNow = 5) {
  const granted = await requestAndroidNotificationPermission();
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(1, secondsFromNow),
      channelId: 'keepup-reminders',
    },
  });
  return true;
}

export async function importPhoneContacts(limit = 50): Promise<
  Array<{
    name: string;
    phone: string;
    email: string;
    importantDate: string;
  }>
> {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Contacts permission is required to import phone contacts.');
  }
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails, Contacts.Fields.Birthday],
    pageSize: limit,
  });
  return data
    .filter((c) => Boolean(c.name?.trim()))
    .map((c) => {
      const mm = c.birthday?.month !== undefined ? String(c.birthday.month + 1).padStart(2, '0') : '01';
      const dd = c.birthday?.day !== undefined ? String(c.birthday.day).padStart(2, '0') : '01';
      return {
        name: c.name!.trim(),
        phone: c.phoneNumbers?.[0]?.number || '',
        email: c.emails?.[0]?.email || '',
        importantDate: `${mm}-${dd}`,
      };
    });
}

export async function pickImageForScanner(): Promise<{ base64: string; mimeType: string } | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!lib.granted) {
      throw new Error('Camera or gallery permission is required to scan contacts.');
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      base64: true,
      quality: 0.7,
    });
    if (res.canceled || !res.assets[0]?.base64) return null;
    return { base64: res.assets[0].base64, mimeType: res.assets[0].mimeType || 'image/jpeg' };
  }
  const res = await ImagePicker.launchCameraAsync({
    base64: true,
    quality: 0.7,
  });
  if (res.canceled || !res.assets[0]?.base64) return null;
  return { base64: res.assets[0].base64, mimeType: res.assets[0].mimeType || 'image/jpeg' };
}

export async function openChannelIntent(params: {
  channel: ChannelType;
  phone?: string;
  email?: string;
  subject?: string;
  body: string;
}) {
  const encodedBody = encodeURIComponent(params.body);
  if (params.channel === 'whatsapp') {
    const cleanPhone = (params.phone || '').replace(/[^\d]/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodedBody}`
      : `https://wa.me/?text=${encodedBody}`;
    await Linking.openURL(url);
    return;
  }
  if (params.channel === 'sms') {
    const cleanPhone = (params.phone || '').replace(/[^\d+]/g, '');
    await Linking.openURL(`sms:${cleanPhone}?body=${encodedBody}`);
    return;
  }
  if (params.channel === 'email') {
    const sub = encodeURIComponent(params.subject || 'Thinking of you');
    await Linking.openURL(`mailto:${params.email || ''}?subject=${sub}&body=${encodedBody}`);
    return;
  }
  await Linking.openURL(`sms:?body=${encodedBody}`);
}

let activeSound: Audio.Sound | null = null;

export async function playBase64Audio(base64: string, mimeType = 'audio/mp3'): Promise<void> {
  if (activeSound) {
    await activeSound.stopAsync().catch(() => undefined);
    await activeSound.unloadAsync().catch(() => undefined);
    activeSound = null;
  }
  await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
  const uri = `data:${mimeType};base64,${base64}`;
  const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
  activeSound = sound;
  sound.setOnPlaybackStatusUpdate((status) => {
    if (status.isLoaded && status.didJustFinish) {
      void sound.unloadAsync();
      if (activeSound === sound) activeSound = null;
    }
  });
}
