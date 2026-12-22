import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  ScrollView,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CalendarPlus,
  Camera,
  CheckSquare,
  Download,
  Mail,
  MessageCircle,
  MessageSquare,
  Mic,
  Phone,
  Plus,
  Search,
  Share2,
  Square,
  SquarePen,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { apiPost, removeContact, updateContactMobile } from '../services/api';
import {
  exportCalendarEvent,
  importPhoneContacts,
  openChannelIntent,
  pickAvatarFromGallery,
  pickImageForScanner,
  startVoiceNoteRecording,
  stopVoiceNoteRecording,
  triggerHapticPulse,
  type ImportedPhoneContact,
} from '../services/native';
import type { ThemePalette } from '../theme';
import type { BusinessContact, ContactCategory, PersonalContact } from '../types';

export interface SaveContactInput {
  category: ContactCategory;
  name: string;
  businessName?: string;
  relationship: string;
  importantDate: string;
  importantDateLabel: string;
  notes?: string;
  giftIdeas?: string;
  location?: string;
  phone: string;
  email: string;
  avatarUri?: string;
}

interface Props {
  palette: ThemePalette;
  uid: string;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  onSaveContact: (input: SaveContactInput, options?: { skipReload?: boolean }) => Promise<void>;
  onQueueOfflineVoiceNote: (contactCat: ContactCategory, contactId: string, contactName: string, rec: { uri: string; base64: string; mimeType: string }) => Promise<void>;
  onRefresh: () => Promise<void>;
  onOpenAdd: (cat: ContactCategory) => void;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

export const ContactsTab: React.FC<Props> = ({
  palette,
  uid,
  personalContacts,
  businessContacts,
  onSaveContact,
  onQueueOfflineVoiceNote,
  onRefresh,
  onOpenAdd,
  onNotice,
}) => {
  const [category, setCategory] = useState<ContactCategory>('personal');
  const [search, setSearch] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Selectable Phone Contacts + Duplicate Merge Preview Modal
  const [importRows, setImportRows] = useState<Array<ImportedPhoneContact & { selected: boolean; duplicateOfId?: string }>>([]);
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Post-Call / Quick Reach-Out Nudge
  const [nudgeTarget, setNudgeTarget] = useState<{ cat: ContactCategory; id: string; name: string } | null>(null);

  // Native Contact Detail & Edit Sheet
  const [detailTarget, setDetailTarget] = useState<{
    cat: ContactCategory;
    contact: PersonalContact | BusinessContact;
  } | null>(null);
  const [editName, setEditName] = useState('');
  const [editRel, setEditRel] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editGifts, setEditGifts] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);

  const q = search.trim().toLowerCase();
  const list =
    category === 'personal'
      ? personalContacts.filter(
          (c) =>
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.relationship.toLowerCase().includes(q) ||
            (c.phone || '').toLowerCase().includes(q),
        )
      : businessContacts.filter(
          (c) =>
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.businessName.toLowerCase().includes(q) ||
            (c.phone || '').toLowerCase().includes(q),
        );

  const openDetail = (c: PersonalContact | BusinessContact) => {
    setDetailTarget({ cat: category, contact: c });
    setEditName(c.name);
    setEditRel(c.relationship);
    setEditDate(c.importantDate);
    setEditPhone(c.phone || '');
    setEditEmail(c.email || '');
    setEditNotes('memories' in c ? c.memories || '' : c.businessNotes || '');
    setEditGifts('giftIdeas' in c ? c.giftIdeas || '' : c.accountTier || '');
  };

  const handleOpenPhoneImport = async () => {
    setBusyAction('phone');
    try {
      const rows = await importPhoneContacts(100);
      if (rows.length === 0) {
        onNotice('No contacts were found on your phone.', 'err');
        return;
      }
      const existingList = category === 'personal' ? personalContacts : businessContacts;
      const mapped = rows.map((r) => {
        const cleanDigits = r.phone.replace(/\D/g, '').slice(-7);
        const dup = existingList.find(
          (ex) =>
            ex.name.trim().toLowerCase() === r.name.trim().toLowerCase() ||
            (cleanDigits && ex.phone.replace(/\D/g, '').slice(-7) === cleanDigits),
        );
        return {
          ...r,
          duplicateOfId: dup?.id,
          selected: !dup,
        };
      });
      setImportRows(mapped);
      setImportModalOpen(true);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to read phone contacts.', 'err');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmPhoneImport = async () => {
    const chosen = importRows.filter((r) => r.selected);
    if (chosen.length === 0) {
      setImportModalOpen(false);
      return;
    }
    setBusyAction('importing');
    try {
      let importedCount = 0;
      let mergedCount = 0;
      for (const r of chosen.slice(0, 30)) {
        if (r.duplicateOfId) {
          // Smart Duplicate Merge!
          await updateContactMobile(uid, category, r.duplicateOfId, {
            ...(r.phone ? { phone: r.phone } : {}),
            ...(r.email ? { email: r.email } : {}),
            ...(r.avatarUri ? { avatarUri: r.avatarUri } : {}),
          });
          mergedCount += 1;
        } else {
          await onSaveContact(
            {
              category,
              name: r.name,
              businessName: r.name,
              relationship: category === 'personal' ? 'Friend' : 'Client',
              importantDate: r.importantDate || '01-01',
              importantDateLabel: category === 'personal' ? 'Birthday' : 'Client Milestone',
              notes: 'Imported from phone contacts',
              phone: r.phone || '',
              email: r.email || '',
              avatarUri: r.avatarUri,
            },
            { skipReload: true },
          );
          importedCount += 1;
        }
      }
      setImportModalOpen(false);
      await onRefresh();
      triggerHapticPulse('celebrate');
      onNotice(
        `Saved ${importedCount} new & merged ${mergedCount} contact(s)!`,
        'ok',
      );
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Import failed.', 'err');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCameraScan = async () => {
    setBusyAction('scan');
    try {
      const img = await pickImageForScanner();
      if (!img) return;
      const res = await apiPost<{
        contacts?: Array<{
          category?: ContactCategory;
          name: string;
          businessName?: string;
          phone?: string;
          email?: string;
          importantDate?: string;
          importantDateLabel?: string;
          relationship?: string;
          notesOrMemories?: string;
        }>;
      }>('/api/ai/scan-contacts-image', {
        imageBase64: img.base64,
        mimeType: img.mimeType,
        allowedMode: category,
      });
      const found = res.contacts || [];
      if (found.length === 0) {
        onNotice('No readable contact details found in that photo.', 'err');
        return;
      }
      let added = 0;
      for (const c of found.slice(0, 12)) {
        if (!c.name?.trim()) continue;
        await onSaveContact(
          {
            category: c.category || category,
            name: c.name.trim(),
            businessName: c.businessName || c.name.trim(),
            relationship: c.relationship || (category === 'personal' ? 'Friend' : 'Client'),
            importantDate: c.importantDate || '01-01',
            importantDateLabel:
              c.importantDateLabel || (category === 'personal' ? 'Birthday' : 'Client Milestone'),
            notes: c.notesOrMemories || 'Scanned with AI Camera',
            phone: c.phone || '',
            email: c.email || '',
          },
          { skipReload: true },
        );
        added += 1;
      }
      if (added > 0) await onRefresh();
      triggerHapticPulse('celebrate');
      onNotice(`Scanned & saved ${added} contact(s)!`, 'ok');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Camera AI scan failed.', 'err');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveDetail = async () => {
    if (!detailTarget) return;
    setEditSaving(true);
    try {
      const updates: Record<string, string> = {
        name: editName.trim() || detailTarget.contact.name,
        relationship: editRel.trim() || detailTarget.contact.relationship,
        importantDate: /^\d{2}-\d{2}$/.test(editDate.trim()) ? editDate.trim() : detailTarget.contact.importantDate,
        phone: editPhone.trim(),
        email: editEmail.trim(),
        ...(detailTarget.cat === 'personal'
          ? { memories: editNotes.trim(), giftIdeas: editGifts.trim() }
          : { businessNotes: editNotes.trim(), accountTier: editGifts.trim() || 'Standard' }),
      };
      await updateContactMobile(uid, detailTarget.cat, detailTarget.contact.id, updates);
      await onRefresh();
      setDetailTarget(null);
      triggerHapticPulse('tap');
      onNotice('Contact details updated!', 'ok');
    } catch {
      onNotice('Could not save changes right now.', 'err');
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggleVoiceMemory = async () => {
    if (!detailTarget) return;
    if (!recordingVoice) {
      try {
        await startVoiceNoteRecording();
        setRecordingVoice(true);
        triggerHapticPulse('tap');
      } catch (err) {
        onNotice(err instanceof Error ? err.message : 'Microphone unavailable.', 'err');
      }
    } else {
      setRecordingVoice(false);
      try {
        const audio = await stopVoiceNoteRecording();
        if (!audio) return;
        try {
          const res = await apiPost<{ transcript?: string }>('/api/ai/transcribe', {
            audioBase64: audio.base64,
            mimeType: audio.mimeType,
          });
          if (res.transcript) {
            setEditNotes((prev) => `${prev ? `${prev}\n` : ''}${res.transcript}`);
            onNotice('Voice memory transcribed!', 'ok');
          }
        } catch {
          await onQueueOfflineVoiceNote(
            detailTarget.cat,
            detailTarget.contact.id,
            detailTarget.contact.name,
            audio,
          );
          onNotice('Offline: Voice note queued & will transcribe when back online!', 'ok');
        }
      } catch {
        onNotice('Could not process voice recording.', 'err');
      }
    }
  };

  const handleExportCsv = async () => {
    const csvRows = [
      'Name,Relationship,ImportantDate,Phone,Email',
      ...list.map(
        (c) =>
          `"${c.name.replace(/"/g, '""')}","${c.relationship}","${c.importantDate}","${c.phone}","${c.email}"`,
      ),
    ];
    await Share.share({
      title: `Kee Pup ${category} Contacts`,
      message: csvRows.join('\n'),
    });
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
    >
      {/* Category Switch */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 14,
          padding: 4,
        }}
      >
        {(['personal', 'business'] as ContactCategory[]).map((cat) => {
          const active = category === cat;
          const count = cat === 'personal' ? personalContacts.length : businessContacts.length;
          return (
            <TouchableOpacity
              key={cat}
              onPress={() => setCategory(cat)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 11,
                alignItems: 'center',
                backgroundColor: active ? palette.teal : 'transparent',
              }}
            >
              <Text style={{ color: active ? '#fff' : palette.textMuted, fontSize: 13, fontWeight: '800' }}>
                {cat === 'personal' ? `Personal (${count})` : `Business (${count})`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Search + Export */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}
        >
          <Search size={16} color={palette.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={`Search ${category} contacts...`}
            placeholderTextColor={palette.textMuted}
            style={{ flex: 1, color: palette.text, fontSize: 14 }}
          />
        </View>
        <TouchableOpacity
          onPress={handleExportCsv}
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 14,
            paddingHorizontal: 13,
            justifyContent: 'center',
          }}
        >
          <Download size={17} color={palette.teal} />
        </TouchableOpacity>
      </View>

      {/* Quick Native Actions */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TouchableOpacity
          onPress={() => onOpenAdd(category)}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: palette.teal,
            borderRadius: 12,
            paddingVertical: 11,
          }}
        >
          <Plus size={15} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>Add</Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={busyAction !== null}
          onPress={handleOpenPhoneImport}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 12,
            paddingVertical: 11,
          }}
        >
          {busyAction === 'phone' ? (
            <ActivityIndicator size="small" color={palette.teal} />
          ) : (
            <Users size={15} color={palette.teal} />
          )}
          <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Phone</Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={busyAction !== null}
          onPress={handleCameraScan}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 12,
            paddingVertical: 11,
          }}
        >
          {busyAction === 'scan' ? (
            <ActivityIndicator size="small" color={palette.teal} />
          ) : (
            <Camera size={15} color={palette.teal} />
          )}
          <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>AI Scan</Text>
        </TouchableOpacity>
      </View>

      {/* Post-Call / Quick Reach-Out Memory Nudge */}
      {nudgeTarget && (
        <View
          style={{
            backgroundColor: palette.tealSoft,
            borderColor: palette.teal,
            borderWidth: 1.5,
            borderRadius: 16,
            padding: 13,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
              Just connected with {nudgeTarget.name}?
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              Save a quick note or gift idea while it is fresh!
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              const found = (nudgeTarget.cat === 'personal' ? personalContacts : businessContacts).find(
                (x) => x.id === nudgeTarget.id,
              );
              setNudgeTarget(null);
              if (found) openDetail(found);
            }}
            style={{
              backgroundColor: palette.teal,
              paddingHorizontal: 11,
              paddingVertical: 7,
              borderRadius: 10,
            }}
          >
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>Log Note</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Contact List */}
      {list.map((c) => (
        <TouchableOpacity
          key={c.id}
          activeOpacity={0.9}
          onPress={() => openDetail(c)}
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            padding: 15,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {c.avatarUri ? (
              <Image
                source={{ uri: c.avatarUri }}
                style={{ width: 44, height: 44, borderRadius: 14 }}
                resizeMode="cover"
              />
            ) : (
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
                <Text style={{ color: palette.tealText, fontSize: 16, fontWeight: '900' }}>
                  {c.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>{c.name}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {'businessName' in c && c.businessName && c.businessName !== c.name
                  ? `${c.businessName} · `
                  : ''}
                {c.relationship} · {c.importantDateLabel || 'Important Date'} ({c.importantDate})
              </Text>
            </View>
            <TouchableOpacity onPress={() => openDetail(c)} style={{ padding: 6 }}>
              <SquarePen size={15} color={palette.teal} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={async () => {
                try {
                  await removeContact(category, c.id);
                  await onRefresh();
                  onNotice(`${c.name} removed.`, 'ok');
                } catch {
                  onNotice('Could not remove contact right now.', 'err');
                }
              }}
              style={{ padding: 6 }}
            >
              <Trash2 size={15} color="#ef4444" />
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {c.phone ? (
              <>
                <TouchableOpacity
                  onPress={() => {
                    setNudgeTarget({ cat: category, id: c.id, name: c.name });
                    void Linking.openURL(`tel:${c.phone}`);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: palette.inputBg,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                  }}
                >
                  <Phone size={13} color={palette.teal} />
                  <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Call</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setNudgeTarget({ cat: category, id: c.id, name: c.name });
                    void openChannelIntent({
                      channel: 'sms',
                      phone: c.phone,
                      body: `Hi ${c.name}! Thinking of you today.`,
                    });
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: palette.inputBg,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                  }}
                >
                  <MessageSquare size={13} color={palette.teal} />
                  <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>SMS</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setNudgeTarget({ cat: category, id: c.id, name: c.name });
                    void openChannelIntent({
                      channel: 'whatsapp',
                      phone: c.phone,
                      body: `Hi ${c.name}! Thinking of you today.`,
                    });
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: palette.tealSoft,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                  }}
                >
                  <MessageCircle size={13} color={palette.teal} />
                  <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '700' }}>
                    WhatsApp
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}

            {c.email ? (
              <TouchableOpacity
                onPress={() =>
                  void openChannelIntent({
                    channel: 'email',
                    email: c.email,
                    subject: `Hello ${c.name}`,
                    body: `Hi ${c.name},\n\nHope you are doing wonderfully!`,
                  })
                }
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: palette.inputBg,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 10,
                }}
              >
                <Mail size={13} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Email</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() =>
                void Share.share({
                  message: `Warm wishes to ${c.name}! Sent via Kee Pup.`,
                })
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: palette.inputBg,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 10,
              }}
            >
              <Share2 size={13} color={palette.teal} />
              <Text style={{ color: palette.text, fontSize: 11, fontWeight: '700' }}>Share</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      ))}

      {list.length === 0 && (
        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            padding: 24,
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Users size={28} color={palette.teal} />
          <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
            No {category} contacts yet
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12, textAlign: 'center' }}>
            Tap Add, import from your Phone, or snap a photo with AI Scan.
          </Text>
        </View>
      )}

      {/* Selectable Phone Contacts + Smart Duplicate Merge Modal */}
      <Modal visible={importModalOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: '85%',
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
                  Phone Contacts ({importRows.length})
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                  Review resolved names &amp; duplicates before saving
                </Text>
              </View>
              <TouchableOpacity onPress={() => setImportModalOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {importRows.map((row, i) => (
                <TouchableOpacity
                  key={`${row.name}_${i}`}
                  onPress={() =>
                    setImportRows((prev) =>
                      prev.map((item, idx) =>
                        idx === i ? { ...item, selected: !item.selected } : item,
                      ),
                    )
                  }
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    backgroundColor: palette.inputBg,
                    borderRadius: 12,
                    padding: 11,
                  }}
                >
                  {row.selected ? (
                    <CheckSquare size={18} color={palette.teal} />
                  ) : (
                    <Square size={18} color={palette.textMuted} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontSize: 13, fontWeight: '800' }}>
                      {row.name}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                      {row.phone || row.email || 'No number'}
                      {row.duplicateOfId ? ' · Duplicate found (will merge)' : ''}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              disabled={busyAction === 'importing'}
              onPress={handleConfirmPhoneImport}
              style={{
                backgroundColor: palette.teal,
                borderRadius: 13,
                paddingVertical: 14,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>
                {busyAction === 'importing'
                  ? 'Saving...'
                  : `Import Selected (${importRows.filter((r) => r.selected).length})`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Contact Detail, Avatar Picker, Voice Note Memory & Calendar Modal */}
      <Modal visible={Boolean(detailTarget)} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <ScrollView
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              maxHeight: '90%',
            }}
            contentContainerStyle={{ padding: 20, gap: 11 }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
                Contact Profile &amp; Memories
              </Text>
              <TouchableOpacity onPress={() => setDetailTarget(null)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={async () => {
                  if (!detailTarget) return;
                  try {
                    const uri = await pickAvatarFromGallery();
                    if (uri) {
                      await updateContactMobile(uid, detailTarget.cat, detailTarget.contact.id, {
                        avatarUri: uri,
                      });
                      await onRefresh();
                      setDetailTarget((prev) =>
                        prev ? { ...prev, contact: { ...prev.contact, avatarUri: uri } } : null,
                      );
                      onNotice('Contact photo updated!', 'ok');
                    }
                  } catch (err) {
                    onNotice(err instanceof Error ? err.message : 'Unable to pick photo.', 'err');
                  }
                }}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: palette.inputBg,
                  borderRadius: 11,
                  paddingVertical: 10,
                }}
              >
                <Camera size={14} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Set Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() =>
                  detailTarget &&
                  void exportCalendarEvent({
                    title: `${detailTarget.contact.name} (${detailTarget.contact.importantDateLabel || 'Birthday'})`,
                    monthDay: editDate || detailTarget.contact.importantDate,
                    description: editNotes,
                  })
                }
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: palette.tealSoft,
                  borderRadius: 11,
                  paddingVertical: 10,
                }}
              >
                <CalendarPlus size={14} color={palette.teal} />
                <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
                  Add to Calendar
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Name"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />
            <TextInput
              value={editRel}
              onChangeText={setEditRel}
              placeholder="Relationship / Company"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />
            <TextInput
              value={editDate}
              onChangeText={setEditDate}
              placeholder="Important Date (MM-DD)"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />
            <TextInput
              value={editPhone}
              onChangeText={setEditPhone}
              placeholder="Phone"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />
            <TextInput
              value={editEmail}
              onChangeText={setEditEmail}
              placeholder="Email"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />
            <TextInput
              value={editGifts}
              onChangeText={setEditGifts}
              placeholder={detailTarget?.cat === 'personal' ? 'Gift Ideas' : 'Account Tier'}
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>
                MEMORIES &amp; NOTES
              </Text>
              <TouchableOpacity
                onPress={handleToggleVoiceMemory}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: recordingVoice ? '#ef4444' : palette.tealSoft,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 9,
                }}
              >
                <Mic size={13} color={recordingVoice ? '#fff' : palette.teal} />
                <Text
                  style={{
                    color: recordingVoice ? '#fff' : palette.tealText,
                    fontSize: 11,
                    fontWeight: '800',
                  }}
                >
                  {recordingVoice ? 'Stop & Save Voice' : 'Record Voice Note'}
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={editNotes}
              onChangeText={setEditNotes}
              multiline
              numberOfLines={3}
              placeholder="Memories, favorite things, or business preferences..."
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.inputBg,
                color: palette.text,
                borderRadius: 11,
                padding: 11,
                minHeight: 82,
                textAlignVertical: 'top',
              }}
            />

            <TouchableOpacity
              disabled={editSaving}
              onPress={handleSaveDetail}
              style={{
                backgroundColor: palette.teal,
                borderRadius: 13,
                paddingVertical: 14,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>
                {editSaving ? 'Saving...' : 'Save Changes'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
};
