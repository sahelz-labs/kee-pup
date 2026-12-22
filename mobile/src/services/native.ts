import {
  AudioModule,
  RecordingPresets,
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';
import * as Contacts from 'expo-contacts/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Linking, Platform, Share, Vibration } from 'react-native';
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

export async function setupMobileNotifications(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('keepup-reminders', {
      name: 'Kee Pup Occasion Reminders & Support',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#14b8a6',
    });
  }
  await Notifications.setNotificationCategoryAsync('occasion_vip', [
    {
      identifier: 'SEND_WISH_NOW',
      buttonTitle: 'Send Wish Now',
      options: { opensAppToForeground: true },
    },
    {
      identifier: 'SNOOZE_2H',
      buttonTitle: 'Snooze 2h',
      options: { opensAppToForeground: false },
    },
  ]).catch(() => undefined);

  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function getDeviceExpoPushToken(): Promise<string | null> {
  try {
    const granted = await setupMobileNotifications();
    if (!granted) return null;
    const tokenObj = await Notifications.getExpoPushTokenAsync({
      projectId: 'ee34018e-dbc6-4ce4-9be7-002851505940',
    });
    return tokenObj.data || null;
  } catch {
    return null;
  }
}

export async function scheduleLocalReminder(
  title: string,
  body: string,
  secondsFromNow = 5,
  data?: Record<string, unknown>,
) {
  const granted = await setupMobileNotifications();
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      categoryIdentifier: 'occasion_vip',
      data: data || {},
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
  occasions: Array<{
    id: string;
    title: string;
    contactName?: string;
    monthDay: string;
    reminderDaysBefore?: number;
  }>,
): Promise<number> {
  const granted = await setupMobileNotifications();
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
          body: `Coming up on ${occ.monthDay} — tap Send Wish Now or Snooze 2h.`,
          sound: true,
          categoryIdentifier: 'occasion_vip',
          data: {
            occasionId: occ.id,
            title: occ.title,
            contactName: occ.contactName || '',
          },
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

export function triggerHapticPulse(pattern: 'tap' | 'celebrate' = 'tap') {
  try {
    if (pattern === 'celebrate') {
      Vibration.vibrate([0, 40, 60, 70]);
    } else {
      Vibration.vibrate(25);
    }
  } catch {
    // ignore on simulators
  }
}

export interface ImportedPhoneContact {
  name: string;
  phone: string;
  email: string;
  importantDate: string;
  avatarUri?: string;
}

function isPurePhoneNumber(val: string): boolean {
  const cleaned = val.trim();
  if (!cleaned) return true;
  return /^[+\d\s().-]+$/.test(cleaned);
}

export async function importPhoneContacts(limit = 80): Promise<ImportedPhoneContact[]> {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Contacts permission is required to import phone contacts.');
  }
  const { data } = await Contacts.getContactsAsync({
    fields: [
      Contacts.Fields.Name,
      Contacts.Fields.FirstName,
      Contacts.Fields.MiddleName,
      Contacts.Fields.LastName,
      Contacts.Fields.Nickname,
      Contacts.Fields.Company,
      Contacts.Fields.PhoneNumbers,
      Contacts.Fields.Emails,
      Contacts.Fields.Birthday,
      Contacts.Fields.Image,
    ],
    sort: Contacts.SortTypes.FirstName,
    pageSize: limit,
  });

  const seenKeys = new Set<string>();
  const results: ImportedPhoneContact[] = [];

  for (const c of data) {
    const firstLast = [c.firstName, c.middleName, c.lastName]
      .filter((s): s is string => Boolean(s && s.trim()))
      .join(' ')
      .trim();
    const rawName = (c.name || '').trim();
    const nickname = (c.nickname || '').trim();
    const company = (c.company || '').trim();
    const phone = (c.phoneNumbers?.[0]?.number || '').trim().slice(0, 40);
    const email = (c.emails?.[0]?.email || '').trim().slice(0, 160);

    // Pick actual human name over numeric string saved in `c.name`
    const candidates = [firstLast, rawName, nickname, company, email.split('@')[0] || ''];
    let resolvedName = candidates.find((cand) => cand && !isPurePhoneNumber(cand)) || '';
    if (!resolvedName) {
      resolvedName = rawName || phone;
    }
    resolvedName = resolvedName.trim().slice(0, 120);
    if (!resolvedName) continue;

    const dedupeKey = `${resolvedName.toLowerCase()}|${phone.replace(/\D/g, '').slice(-7)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const mRaw = c.birthday?.month !== undefined ? Number(c.birthday.month) + 1 : 1;
    const dRaw = c.birthday?.day !== undefined ? Number(c.birthday.day) : 1;
    const mm = String(mRaw >= 1 && mRaw <= 12 ? mRaw : 1).padStart(2, '0');
    const dd = String(dRaw >= 1 && dRaw <= 31 ? dRaw : 1).padStart(2, '0');

    results.push({
      name: resolvedName,
      phone,
      email,
      importantDate: `${mm}-${dd}`,
      avatarUri: c.imageAvailable && c.image?.uri ? c.image.uri : undefined,
    });
  }

  // Prioritize named contacts before bare phone numbers
  return results.sort((a, b) => {
    const aNum = isPurePhoneNumber(a.name) ? 1 : 0;
    const bNum = isPurePhoneNumber(b.name) ? 1 : 0;
    return aNum - bNum;
  });
}

export async function pickAvatarFromGallery(): Promise<string | null> {
  const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!lib.granted) {
    throw new Error('Photo library permission is required to choose a contact avatar.');
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.55,
  });
  if (res.canceled || !res.assets[0]?.uri) return null;
  return res.assets[0].uri;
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
  await Share.share({ message: params.body });
}

export async function exportCalendarEvent(params: {
  title: string;
  monthDay: string;
  description?: string;
}) {
  const [mm, dd] = (params.monthDay || '01-01').split('-');
  const yr = new Date().getFullYear();
  const dt = `${yr}${(mm || '01').padStart(2, '0')}${(dd || '01').padStart(2, '0')}`;
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sahelz Labs//Kee Pup//EN',
    'BEGIN:VEVENT',
    `SUMMARY:${params.title}`,
    `DTSTART;VALUE=DATE:${dt}`,
    'RRULE:FREQ=YEARLY',
    `DESCRIPTION:${(params.description || 'Kee Pup Special Occasion Reminder').replace(/\n/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n');
  await Share.share({
    title: params.title,
    message: `${params.title} (${params.monthDay})\n\nSave to Calendar (.ics):\n${ics}`,
  });
}

let activePlayer: AudioPlayer | null = null;
let activeRecorder: InstanceType<typeof AudioModule.AudioRecorder> | null = null;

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

export async function startVoiceNoteRecording(): Promise<void> {
  const { granted } = await requestRecordingPermissionsAsync();
  if (!granted) {
    throw new Error('Microphone permission is required to record voice memories.');
  }
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  const recorder = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
  await recorder.prepareToRecordAsync();
  recorder.record();
  activeRecorder = recorder;
}

export async function stopVoiceNoteRecording(): Promise<{ uri: string; base64: string; mimeType: string } | null> {
  if (!activeRecorder) return null;
  const rec = activeRecorder;
  activeRecorder = null;
  await rec.stop();
  const uri = rec.uri;
  if (!uri) return null;
  const resp = await fetch(uri);
  const blob = await resp.blob();
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
  return { uri, base64, mimeType: blob.type || 'audio/mp4' };
}
