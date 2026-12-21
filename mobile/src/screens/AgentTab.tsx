import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Send, Sparkles, UserPlus } from 'lucide-react-native';
import { apiPost } from '../services/api';
import type { ThemePalette } from '../theme';
import type {
  BusinessContact,
  ContactCategory,
  PersonalContact,
  SpecialOccasion,
  UserProfile,
} from '../types';

interface ExtractedContact {
  category: ContactCategory;
  name: string;
  businessName?: string;
  relationship?: string;
  importantDate?: string;
  importantDateLabel?: string;
  notesOrMemories?: string;
  phone?: string;
  email?: string;
}

interface Props {
  palette: ThemePalette;
  profile: UserProfile;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  onSaveExtracted?: (c: ExtractedContact) => Promise<void>;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  extracted?: ExtractedContact;
}

export const AgentTab: React.FC<Props> = ({
  palette,
  profile,
  personalContacts,
  businessContacts,
  occasions,
  onSaveExtracted,
  onNotice,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi ${profile.displayName || 'there'}! Tell me someone to add (e.g., "Add Maya, my sister, birthday May 14"), ask about upcoming dates, or ask me to draft a message.`,
    },
  ]);

  const sendPrompt = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    if (!promptText) setInput('');
    const userMsg: ChatMsg = { id: `u_${Date.now()}`, role: 'user', text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);
    try {
      const res = await apiPost<{
        reply?: string;
        actionType?: string;
        readyToSave?: boolean;
        category?: ContactCategory;
        extracted?: ExtractedContact;
      }>('/api/ai/agent-parse', {
        messages: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        allowedMode: profile.categoryMode === 'unset' ? 'both' : profile.categoryMode,
        todayIso: new Date().toISOString().slice(0, 10),
        personalContacts: personalContacts.slice(0, 30).map((c) => ({
          id: c.id,
          name: c.name,
          relationship: c.relationship,
          importantDate: c.importantDate,
          memories: c.memories,
        })),
        businessContacts: businessContacts.slice(0, 30).map((c) => ({
          id: c.id,
          name: c.name,
          businessName: c.businessName,
          relationship: c.relationship,
          importantDate: c.importantDate,
          businessNotes: c.businessNotes,
        })),
        occasions: occasions.slice(0, 30).map((o) => ({
          id: o.id,
          title: o.title,
          contactName: o.contactName,
          monthDay: o.monthDay,
        })),
      });

      const assistantMsg: ChatMsg = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.reply || 'Done! Let me know if you want to save or draft anything else.',
        extracted:
          res.actionType === 'add' && res.readyToSave && res.extracted?.name
            ? { ...res.extracted, category: res.category || 'personal' }
            : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'AI Agent unavailable offline.', 'err');
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 20 }}
      >
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
          {[
            'Who has an upcoming birthday?',
            'Add Maya, best friend, birthday 08-15',
            'Write a warm client thank-you note',
          ].map((chip) => (
            <TouchableOpacity
              key={chip}
              onPress={() => void sendPrompt(chip)}
              style={{
                backgroundColor: palette.tealSoft,
                borderColor: palette.cardBorder,
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 11,
                paddingVertical: 7,
              }}
            >
              <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '700' }}>
                {chip}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {messages.map((m) => (
          <View
            key={m.id}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              backgroundColor: m.role === 'user' ? palette.teal : palette.card,
              borderColor: m.role === 'user' ? palette.teal : palette.cardBorder,
              borderWidth: 1,
              borderRadius: 16,
              padding: 13,
              gap: 8,
            }}
          >
            {m.role === 'assistant' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Sparkles size={12} color={palette.teal} />
                <Text style={{ color: palette.tealText, fontSize: 10, fontWeight: '800' }}>
                  KEE PUP AI
                </Text>
              </View>
            )}
            <Text
              style={{
                color: m.role === 'user' ? '#fff' : palette.text,
                fontSize: 13,
                lineHeight: 19,
              }}
            >
              {m.text}
            </Text>
            {m.extracted && onSaveExtracted && (
              <TouchableOpacity
                disabled={savingId === m.id}
                onPress={async () => {
                  setSavingId(m.id);
                  try {
                    await onSaveExtracted(m.extracted!);
                  } finally {
                    setSavingId(null);
                  }
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: palette.teal,
                  borderRadius: 10,
                  paddingVertical: 9,
                  paddingHorizontal: 12,
                }}
              >
                <UserPlus size={14} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
                  {savingId === m.id ? 'Saving...' : `Save ${m.extracted.name}`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ))}

        {sending && (
          <View style={{ alignSelf: 'flex-start', padding: 10 }}>
            <ActivityIndicator size="small" color={palette.teal} />
          </View>
        )}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          padding: 12,
          borderTopWidth: 1,
          borderTopColor: palette.cardBorder,
          backgroundColor: palette.navBg,
        }}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask Kee Pup AI anything..."
          placeholderTextColor={palette.textMuted}
          style={{
            flex: 1,
            backgroundColor: palette.inputBg,
            color: palette.text,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 10,
            fontSize: 14,
          }}
        />
        <TouchableOpacity
          disabled={sending || !input.trim()}
          onPress={() => void sendPrompt()}
          style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            backgroundColor: palette.teal,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: sending || !input.trim() ? 0.5 : 1,
          }}
        >
          <Send size={17} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};
