import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Contacts from 'expo-contacts/legacy';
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

export async function scheduleOfflineOccasionReminders(
  occasions: Array<{ id: string; title: string; monthDay: string; reminderDaysBefore?: number }>,
): Promise<number> {
  const granted = await requestAndroidNotificationPermission();
  if (!granted) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
  const now = new Date();
  let scheduled = 0;
  for (const occ of occasions.slice(0, 40)) {
    const [mmStr, ddStr] = (occ.monthDay || '').split('-');
    const mm = Number(mmStr);
    const dd = Number(ddStr);
    if (!mm || !dd) continue;
    const lead = occ.reminderDaysBefore ?? 2;
    let target = new Date(now.getFullYear(), mm - 1, dd, 9, 0, 0);
    target = new Date(target.getTime() - lead * 86_400_000);
    if (target.getTime() <= now.getTime()) {
      target = new Date(now.getFullYear() + 1, mm - 1, dd, 9, 0, 0);
      target = new Date(target.getTime() - lead * 86_400_000);
    }
    const diffSec = Math.round((target.getTime() - now.getTime()) / 1000);
    if (diffSec > 10 && diffSec < 366 * 86_400) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Kee Pup Reminder: ${occ.title}`,
          body: `Coming up on ${occ.monthDay} — tap to send a thoughtful wish.`,
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: diffSec,
          channelId: 'keepup-reminders',
        },
      }).catch(() => undefined);
      scheduled += 1;
    }
  }
  return scheduled;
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
      const mRaw = c.birthday?.month !== undefined ? Number(c.birthday.month) + 1 : 1;
      const dRaw = c.birthday?.day !== undefined ? Number(c.birthday.day) : 1;
      const mm = String(mRaw >= 1 && mRaw <= 12 ? mRaw : 1).padStart(2, '0');
      const dd = String(dRaw >= 1 && dRaw <= 31 ? dRaw : 1).padStart(2, '0');
      return {
        name: c.name!.trim().slice(0, 120),
        phone: (c.phoneNumbers?.[0]?.number || '').trim().slice(0, 40),
        email: (c.emails?.[0]?.email || '').trim().slice(0, 160),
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

let activePlayer: AudioPlayer | null = null;

export async function playBase64Audio(base64: string, mimeType = 'audio/mp3'): Promise<void> {
  if (activePlayer) {
    try {
      activePlayer.pause();
      activePlayer.remove();
    } catch {
      // ignore
    }
    activePlayer = null;
  }
  await setAudioModeAsync({ playsInSilentMode: true });
  const uri = `data:${mimeType};base64,${base64}`;
  const player = createAudioPlayer({ uri });
  activePlayer = player;
  player.play();
}
