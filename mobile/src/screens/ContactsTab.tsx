import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Camera, Mail, MessageCircle, Phone, Plus, Search, Trash2, Users } from 'lucide-react-native';
import { apiPost, removeContact, saveBusinessContact, savePersonalContact } from '../services/api';
import { importPhoneContacts, openChannelIntent, pickImageForScanner } from '../services/native';
import type { ThemePalette } from '../theme';
import type { BusinessContact, ContactCategory, PersonalContact } from '../types';

interface Props {
  palette: ThemePalette;
  uid: string;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  onRefresh: () => Promise<void>;
  onOpenAdd: (cat: ContactCategory) => void;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

export const ContactsTab: React.FC<Props> = ({
  palette,
  uid,
  personalContacts,
  businessContacts,
  onRefresh,
  onOpenAdd,
  onNotice,
}) => {
  const [category, setCategory] = useState<ContactCategory>('personal');
  const [search, setSearch] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const list =
    category === 'personal'
      ? personalContacts.filter(
          (c) =>
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.relationship.toLowerCase().includes(q),
        )
      : businessContacts.filter(
          (c) =>
            !q ||
            c.name.toLowerCase().includes(q) ||
            c.businessName.toLowerCase().includes(q),
        );

  const handleImportPhone = async () => {
    setBusyAction('phone');
    try {
      const rows = await importPhoneContacts(25);
      if (rows.length === 0) {
        onNotice('No contacts with names were found on your phone.', 'err');
        return;
      }
      let added = 0;
      for (const r of rows.slice(0, 15)) {
        if (category === 'personal') {
          await savePersonalContact(uid, {
            name: r.name,
            relationship: 'Friend',
            importantDate: r.importantDate,
            importantDateLabel: 'Birthday',
            importantDateYear: '',
            memories: '',
            phone: r.phone,
            email: r.email,
            socialMedia: '',
            giftIdeas: '',
            location: '',
          });
        } else {
          await saveBusinessContact(uid, {
            name: r.name,
            businessName: r.name,
            relationship: 'Client',
            importantDate: r.importantDate,
            importantDateLabel: 'Client Milestone',
            importantDateYear: '',
            businessNotes: '',
            phone: r.phone,
            email: r.email,
            channels: '',
            accountTier: 'Standard',
          });
        }
        added += 1;
      }
      await onRefresh();
      onNotice(`Imported ${added} contacts from your phone!`, 'ok');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to import phone contacts.', 'err');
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
          name: string;
          phone?: string;
          email?: string;
          importantDate?: string;
          relationship?: string;
        }>;
      }>('/api/ai/scan-contacts-image', {
        imageBase64: img.base64,
        mimeType: img.mimeType,
        category,
      });
      const found = res.contacts || [];
      if (found.length === 0) {
        onNotice('No readable contact details found in that photo.', 'err');
        return;
      }
      for (const c of found.slice(0, 10)) {
        if (!c.name?.trim()) continue;
        if (category === 'personal') {
          await savePersonalContact(uid, {
            name: c.name.trim(),
            relationship: c.relationship || 'Friend',
            importantDate: c.importantDate || '01-01',
            importantDateLabel: 'Birthday',
            importantDateYear: '',
            memories: 'Scanned with AI Camera',
            phone: c.phone || '',
            email: c.email || '',
            socialMedia: '',
            giftIdeas: '',
            location: '',
          });
        } else {
          await saveBusinessContact(uid, {
            name: c.name.trim(),
            businessName: c.name.trim(),
            relationship: c.relationship || 'Client',
            importantDate: c.importantDate || '01-01',
            importantDateLabel: 'Client Milestone',
            importantDateYear: '',
            businessNotes: 'Scanned with AI Camera',
            phone: c.phone || '',
            email: c.email || '',
            channels: '',
            accountTier: 'Standard',
          });
        }
      }
      await onRefresh();
      onNotice(`Scanned & saved ${found.length} contact(s)!`, 'ok');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Camera AI scan failed.', 'err');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 12 }}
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

      {/* Search */}
      <View
        style={{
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
          onPress={handleImportPhone}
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

      {/* Contact List */}
      {list.map((c) => (
        <View
          key={c.id}
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            padding: 15,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>{c.name}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {'businessName' in c && c.businessName ? `${c.businessName} · ` : ''}
                {c.relationship} · {c.importantDateLabel || 'Important Date'} ({c.importantDate})
              </Text>
            </View>
            <TouchableOpacity
              onPress={async () => {
                try {
                  await removeContact(category, c.id);
                  await onRefresh();
                  onNotice(`${c.name} removed.`, 'ok');
                } catch {
                  onNotice('Could not remove contact.', 'err');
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
                  onPress={() => void Linking.openURL(`tel:${c.phone}`)}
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
                  onPress={() =>
                    void openChannelIntent({
                      channel: 'whatsapp',
                      phone: c.phone,
                      body: `Hi ${c.name}! Thinking of you today.`,
                    })
                  }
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
          </View>
        </View>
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
    </ScrollView>
  );
};
