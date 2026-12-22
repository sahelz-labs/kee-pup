import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Share,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Bookmark,
  Clock,
  Copy,
  Lock,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react-native';
import { MESSAGE_LIBRARY_CATEGORIES, SPECIAL_MESSAGES_LIBRARY } from '../data/specialMessages';
import {
  apiPost,
  createScheduledTriggerMobile,
  deleteScheduledTriggerMobile,
} from '../services/api';
import { openChannelIntent, triggerHapticPulse } from '../services/native';
import type { ThemePalette } from '../theme';
import type {
  BusinessContact,
  ChannelType,
  LibraryMessage,
  MessageLibraryCategory,
  PersonalContact,
  ScheduledTrigger,
} from '../types';

interface Props {
  palette: ThemePalette;
  uid: string;
  isProUser: boolean;
  maxFreeTemplates: number;
  favoriteMessageIds: string[];
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  scheduledTriggers: ScheduledTrigger[];
  initialSubTab?: 'library' | 'triggers';
  onToggleFavorite: (id: string) => Promise<void>;
  onRefreshTriggers: () => Promise<void>;
  onUpgrade: () => void;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

export const MessagesTab: React.FC<Props> = ({
  palette,
  isProUser,
  maxFreeTemplates,
  favoriteMessageIds,
  personalContacts,
  businessContacts,
  scheduledTriggers,
  initialSubTab = 'library',
  onToggleFavorite,
  onRefreshTriggers,
  onUpgrade,
  onNotice,
}) => {
  const [subTab, setSubTab] = useState<'library' | 'triggers'>(initialSubTab);
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Favourites' | MessageLibraryCategory>('All');
  const [search, setSearch] = useState('');

  // Personalize Studio Modal
  const [studioTemplate, setStudioTemplate] = useState<LibraryMessage | null>(null);
  const [studioRecipientKey, setStudioRecipientKey] = useState('');
  const [studioBody, setStudioBody] = useState('');
  const [studioSubject, setStudioSubject] = useState('');
  const [studioBusy, setStudioBusy] = useState(false);

  // New Trigger Modal
  const [triggerModalOpen, setTriggerModalOpen] = useState(false);
  const [trgContactKey, setTrgContactKey] = useState('');
  const [trgChannel, setTrgChannel] = useState<ChannelType>('whatsapp');
  const [trgSubject, setTrgSubject] = useState('Special Occasion Wishes');
  const [trgBody, setTrgBody] = useState('');
  const [trgDaysAhead, setTrgDaysAhead] = useState('1');
  const [trgRepeat, setTrgRepeat] = useState(true);
  const [trgSaving, setTrgSaving] = useState(false);

  const allRecipients = useMemo(
    () => [
      ...personalContacts.map((c) => ({
        key: `personal:${c.id}`,
        id: c.id,
        category: 'personal' as const,
        name: c.name,
        businessName: '',
        relationship: c.relationship,
        notes: c.memories,
        phone: c.phone,
        email: c.email,
      })),
      ...businessContacts.map((c) => ({
        key: `business:${c.id}`,
        id: c.id,
        category: 'business' as const,
        name: c.name,
        businessName: c.businessName,
        relationship: c.relationship,
        notes: c.businessNotes,
        phone: c.phone,
        email: c.email,
      })),
    ],
    [personalContacts, businessContacts],
  );

  // Free users unlock 1 template per category (12 total across 12 categories by default)
  const unlockedIds = useMemo(() => {
    if (isProUser) return new Set(SPECIAL_MESSAGES_LIBRARY.map((m) => m.id));
    const cap = Math.max(1, maxFreeTemplates);
    const chosen = new Set<string>();
    const byCat = MESSAGE_LIBRARY_CATEGORIES.map((c) =>
      SPECIAL_MESSAGES_LIBRARY.filter((m) => m.category === c.category),
    );
    let round = 0;
    while (chosen.size < cap) {
      let added = false;
      for (const bucket of byCat) {
        if (round < bucket.length && chosen.size < cap) {
          chosen.add(bucket[round].id);
          added = true;
        }
      }
      if (!added) break;
      round += 1;
    }
    return chosen;
  }, [isProUser, maxFreeTemplates]);

  const q = search.trim().toLowerCase();
  const filtered = SPECIAL_MESSAGES_LIBRARY.filter((m) => {
    if (selectedCategory === 'Favourites') {
      if (!favoriteMessageIds.includes(m.id)) return false;
    } else if (selectedCategory !== 'All' && m.category !== selectedCategory) {
      return false;
    }
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.content.toLowerCase().includes(q) ||
      m.tone.toLowerCase().includes(q)
    );
  });

  const openStudio = (msg: LibraryMessage) => {
    setStudioTemplate(msg);
    setStudioSubject(msg.title);
    setStudioBody(msg.content);
    setStudioRecipientKey(allRecipients[0]?.key || '');
  };

  const runAiOperation = async (
    operation: 'personalize' | 'rewrite' | 'shorten' | 'expand',
  ) => {
    if (!studioTemplate) return;
    setStudioBusy(true);
    try {
      const rec = allRecipients.find((r) => r.key === studioRecipientKey);
      const res = await apiPost<{ subject?: string; body?: string }>(
        '/api/ai/personalize-library-message',
        {
          templateTitle: studioTemplate.title,
          templateCategory: studioTemplate.category,
          templateContent: studioBody,
          operation,
          recipient: rec
            ? {
                category: rec.category,
                name: rec.name,
                businessName: rec.businessName,
                relationship: rec.relationship,
                notes: rec.notes,
              }
            : undefined,
        },
      );
      if (res.subject) setStudioSubject(res.subject);
      if (res.body) setStudioBody(res.body);
      triggerHapticPulse('tap');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'AI polish requires internet connection.', 'err');
    } finally {
      setStudioBusy(false);
    }
  };

  const handleSaveTrigger = async () => {
    const rec = allRecipients.find((r) => r.key === trgContactKey);
    if (!trgBody.trim()) {
      onNotice('Enter the message to schedule.', 'err');
      return;
    }
    setTrgSaving(true);
    try {
      const days = Math.max(0, Number(trgDaysAhead) || 1);
      const fireAt = new Date(Date.now() + days * 86_400_000);
      await createScheduledTriggerMobile({
        category: rec?.category || 'personal',
        contactId: rec?.id || '',
        contactName: rec?.name || 'Contact',
        recipientEmail: rec?.email || '',
        recipientPhone: rec?.phone || '',
        recipientSocial: '',
        channel: trgChannel,
        subject: trgSubject.trim() || 'Kee Pup Celebration Wish',
        body: trgBody.trim(),
        libraryMessageId: '',
        scheduledAtIso: fireAt.toISOString(),
        scheduledUtcMs: fireAt.getTime(),
        timezoneName: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        isActive: true,
        repeatAnnually: trgRepeat,
        status: 'scheduled',
      });
      await onRefreshTriggers();
      setTriggerModalOpen(false);
      setTrgBody('');
      triggerHapticPulse('celebrate');
      onNotice('Auto-Trigger armed!', 'ok');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not schedule trigger.', 'err');
    } finally {
      setTrgSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
    >
      {/* Segmented Sub-Tab Switcher */}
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
        <TouchableOpacity
          onPress={() => setSubTab('library')}
          style={{
            flex: 1,
            paddingVertical: 10,
            borderRadius: 11,
            alignItems: 'center',
            backgroundColor: subTab === 'library' ? palette.teal : 'transparent',
          }}
        >
          <Text
            style={{
              color: subTab === 'library' ? '#fff' : palette.textMuted,
              fontSize: 13,
              fontWeight: '800',
            }}
          >
            120 Templates Library
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setSubTab('triggers')}
          style={{
            flex: 1,
            paddingVertical: 10,
            borderRadius: 11,
            alignItems: 'center',
            backgroundColor: subTab === 'triggers' ? palette.teal : 'transparent',
          }}
        >
          <Text
            style={{
              color: subTab === 'triggers' ? '#fff' : palette.textMuted,
              fontSize: 13,
              fontWeight: '800',
            }}
          >
            Auto-Triggers ({scheduledTriggers.length})
          </Text>
        </TouchableOpacity>
      </View>

      {subTab === 'library' ? (
        <>
          {!isProUser && (
            <View
              style={{
                backgroundColor: palette.tealSoft,
                borderColor: palette.teal,
                borderWidth: 1,
                borderRadius: 16,
                padding: 13,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
                  Free Plan: {unlockedIds.size} of 120 Templates Unlocked
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                  1 sample template unlocked in each of all 12 categories.
                </Text>
              </View>
              <TouchableOpacity
                onPress={onUpgrade}
                style={{
                  backgroundColor: palette.teal,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 10,
                }}
              >
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>Unlock 120</Text>
              </TouchableOpacity>
            </View>
          )}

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
              placeholder="Search wishes, birthdays, tones..."
              placeholderTextColor={palette.textMuted}
              style={{ flex: 1, color: palette.text, fontSize: 14 }}
            />
          </View>

          {/* Horizontal Category Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(['All', 'Favourites', ...MESSAGE_LIBRARY_CATEGORIES.map((c) => c.category)] as const).map(
              (cat) => {
                const active = selectedCategory === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 12,
                      backgroundColor: active ? palette.teal : palette.card,
                      borderColor: active ? palette.teal : palette.cardBorder,
                      borderWidth: 1,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? '#fff' : palette.textMuted,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              },
            )}
          </ScrollView>

          {/* Cards */}
          {filtered.slice(0, 60).map((msg) => {
            const locked = !unlockedIds.has(msg.id);
            const isFav = favoriteMessageIds.includes(msg.id);
            return (
              <View
                key={msg.id}
                style={{
                  backgroundColor: palette.card,
                  borderColor: locked ? palette.cardBorder : palette.cardBorder,
                  borderWidth: 1,
                  borderRadius: 18,
                  padding: 15,
                  gap: 10,
                  opacity: locked ? 0.85 : 1,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ color: palette.tealText, fontSize: 10, fontWeight: '800' }}>
                      {msg.category} · {msg.tone}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      {locked && <Lock size={13} color="#f59e0b" />}
                      <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800', flex: 1 }}>
                        {msg.title}
                      </Text>
                    </View>
                  </View>
                  {!locked && (
                    <TouchableOpacity onPress={() => void onToggleFavorite(msg.id)} style={{ padding: 4 }}>
                      <Bookmark
                        size={17}
                        color={isFav ? '#f59e0b' : palette.textMuted}
                        fill={isFav ? '#f59e0b' : 'transparent'}
                      />
                    </TouchableOpacity>
                  )}
                </View>

                {locked ? (
                  <Text style={{ color: palette.textMuted, fontSize: 12, fontStyle: 'italic' }}>
                    Pro Template Locked — Upgrade to unlock all 120 heartfelt &amp; business templates.
                  </Text>
                ) : (
                  <Text style={{ color: palette.textMuted, fontSize: 13, lineHeight: 19 }}>
                    {msg.content}
                  </Text>
                )}

                {locked ? (
                  <TouchableOpacity
                    onPress={onUpgrade}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      backgroundColor: palette.teal,
                      borderRadius: 11,
                      paddingVertical: 10,
                    }}
                  >
                    <Lock size={13} color="#fff" />
                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
                      Upgrade to Unlock
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => openStudio(msg)}
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        backgroundColor: palette.teal,
                        borderRadius: 11,
                        paddingVertical: 10,
                      }}
                    >
                      <Wand2 size={14} color="#fff" />
                      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
                        AI Customize &amp; Send
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => void Share.share({ message: msg.content })}
                      style={{
                        backgroundColor: palette.inputBg,
                        borderRadius: 11,
                        paddingHorizontal: 14,
                        justifyContent: 'center',
                      }}
                    >
                      <Share2 size={15} color={palette.teal} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })}
        </>
      ) : (
        /* AUTO-TRIGGERS TAB */
        <>
          <TouchableOpacity
            onPress={() => {
              setTrgContactKey(allRecipients[0]?.key || '');
              setTriggerModalOpen(true);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: palette.teal,
              borderRadius: 14,
              paddingVertical: 13,
            }}
          >
            <Plus size={16} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>
              Schedule New Auto-Trigger
            </Text>
          </TouchableOpacity>

          {scheduledTriggers.map((t) => (
            <View
              key={t.id}
              style={{
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
                borderWidth: 1,
                borderRadius: 18,
                padding: 15,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                    {t.contactName}
                  </Text>
                  <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '700' }}>
                    {t.channel.toUpperCase()} · {t.status.toUpperCase()}
                    {t.repeatAnnually ? ' · Yearly Repeat' : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={async () => {
                    try {
                      await deleteScheduledTriggerMobile(t.id);
                      await onRefreshTriggers();
                      onNotice('Auto-trigger removed.', 'ok');
                    } catch {
                      onNotice('Could not remove trigger.', 'err');
                    }
                  }}
                >
                  <Trash2 size={16} color="#ef4444" />
                </TouchableOpacity>
              </View>
              <Text style={{ color: palette.textMuted, fontSize: 12 }} numberOfLines={3}>
                {t.body}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                Scheduled: {new Date(t.scheduledAtIso).toLocaleDateString()}
              </Text>
            </View>
          ))}

          {scheduledTriggers.length === 0 && (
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
              <Clock size={28} color={palette.teal} />
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                No Auto-Triggers Armed Yet
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12, textAlign: 'center' }}>
                Schedule automated Email, WhatsApp, or Webhook wishes that fire automatically on the big day.
              </Text>
            </View>
          )}
        </>
      )}

      {/* AI Personalize & Send Modal */}
      <Modal visible={Boolean(studioTemplate)} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: '88%',
              gap: 11,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 16, fontWeight: '900', flex: 1 }}>
                {studioTemplate?.title}
              </Text>
              <TouchableOpacity onPress={() => setStudioTemplate(null)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            {allRecipients.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {allRecipients.slice(0, 15).map((r) => (
                  <TouchableOpacity
                    key={r.key}
                    onPress={() => setStudioRecipientKey(r.key)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 10,
                      backgroundColor: studioRecipientKey === r.key ? palette.teal : palette.inputBg,
                    }}
                  >
                    <Text
                      style={{
                        color: studioRecipientKey === r.key ? '#fff' : palette.text,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {r.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['personalize', 'rewrite', 'shorten', 'expand'] as const).map((op) => (
                <TouchableOpacity
                  key={op}
                  disabled={studioBusy}
                  onPress={() => void runAiOperation(op)}
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    backgroundColor: palette.tealSoft,
                    paddingVertical: 8,
                    borderRadius: 10,
                  }}
                >
                  <Sparkles size={11} color={palette.teal} />
                  <Text
                    style={{
                      color: palette.tealText,
                      fontSize: 11,
                      fontWeight: '800',
                      textTransform: 'capitalize',
                    }}
                  >
                    {op}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {studioBusy && <ActivityIndicator size="small" color={palette.teal} />}

            <TextInput
              value={studioBody}
              onChangeText={setStudioBody}
              multiline
              numberOfLines={4}
              style={{
                backgroundColor: palette.inputBg,
                color: palette.text,
                borderRadius: 14,
                padding: 13,
                minHeight: 115,
                textAlignVertical: 'top',
                fontSize: 14,
              }}
            />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['whatsapp', 'sms', 'email'] as ChannelType[]).map((ch) => (
                <TouchableOpacity
                  key={ch}
                  onPress={async () => {
                    const rec = allRecipients.find((r) => r.key === studioRecipientKey);
                    await openChannelIntent({
                      channel: ch,
                      phone: rec?.phone,
                      email: rec?.email,
                      subject: studioSubject,
                      body: studioBody,
                    });
                    setStudioTemplate(null);
                  }}
                  style={{
                    flex: 1,
                    backgroundColor: ch === 'whatsapp' ? palette.teal : palette.tealSoft,
                    borderRadius: 11,
                    paddingVertical: 11,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      color: ch === 'whatsapp' ? '#fff' : palette.tealText,
                      fontSize: 11,
                      fontWeight: '800',
                      textTransform: 'uppercase',
                    }}
                  >
                    {ch}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={() => {
                  setStudioTemplate(null);
                  setTrgContactKey(studioRecipientKey);
                  setTrgSubject(studioSubject);
                  setTrgBody(studioBody);
                  setSubTab('triggers');
                  setTriggerModalOpen(true);
                }}
                style={{
                  backgroundColor: palette.inputBg,
                  borderRadius: 11,
                  paddingHorizontal: 12,
                  justifyContent: 'center',
                }}
              >
                <Clock size={16} color={palette.teal} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Schedule Trigger Modal */}
      <Modal visible={triggerModalOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              gap: 11,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 16, fontWeight: '900' }}>
                Arm Scheduled Auto-Trigger
              </Text>
              <TouchableOpacity onPress={() => setTriggerModalOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {allRecipients.slice(0, 15).map((r) => (
                <TouchableOpacity
                  key={r.key}
                  onPress={() => setTrgContactKey(r.key)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: trgContactKey === r.key ? palette.teal : palette.inputBg,
                  }}
                >
                  <Text
                    style={{
                      color: trgContactKey === r.key ? '#fff' : palette.text,
                      fontSize: 11,
                      fontWeight: '700',
                    }}
                  >
                    {r.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['whatsapp', 'email', 'sms'] as ChannelType[]).map((ch) => (
                <TouchableOpacity
                  key={ch}
                  onPress={() => setTrgChannel(ch)}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 10,
                    alignItems: 'center',
                    backgroundColor: trgChannel === ch ? palette.teal : palette.inputBg,
                  }}
                >
                  <Text
                    style={{
                      color: trgChannel === ch ? '#fff' : palette.text,
                      fontSize: 11,
                      fontWeight: '800',
                      textTransform: 'uppercase',
                    }}
                  >
                    {ch}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              value={trgDaysAhead}
              onChangeText={setTrgDaysAhead}
              keyboardType="number-pad"
              placeholder="Send in how many days? (e.g. 1)"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 11, padding: 11 }}
            />
            <TextInput
              value={trgBody}
              onChangeText={setTrgBody}
              multiline
              numberOfLines={3}
              placeholder="Scheduled message body..."
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.inputBg,
                color: palette.text,
                borderRadius: 11,
                padding: 11,
                minHeight: 80,
                textAlignVertical: 'top',
              }}
            />

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }}>
                Repeat Every Year
              </Text>
              <Switch
                value={trgRepeat}
                onValueChange={setTrgRepeat}
                trackColor={{ false: palette.inputBg, true: palette.teal }}
                thumbColor="#fff"
              />
            </View>

            <TouchableOpacity
              disabled={trgSaving}
              onPress={handleSaveTrigger}
              style={{
                backgroundColor: palette.teal,
                borderRadius: 12,
                paddingVertical: 13,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>
                {trgSaving ? 'Arming...' : 'Save & Arm Trigger'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};
