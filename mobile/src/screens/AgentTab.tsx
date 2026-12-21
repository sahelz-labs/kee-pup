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
import { Send, Sparkles } from 'lucide-react-native';
import { apiPost } from '../services/api';
import type { ThemePalette } from '../theme';
import type { BusinessContact, PersonalContact, SpecialOccasion, UserProfile } from '../types';

interface Props {
  palette: ThemePalette;
  profile: UserProfile;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export const AgentTab: React.FC<Props> = ({
  palette,
  profile,
  personalContacts,
  businessContacts,
  occasions,
  onNotice,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi ${profile.displayName || 'there'}! I am your Kee Pup AI companion. Ask me about upcoming occasions, gift ideas, or personalized messages for your contacts.`,
    },
  ]);

  const sendPrompt = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    if (!promptText) setInput('');
    const userMsg: ChatMsg = { id: `u_${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    try {
      const res = await apiPost<{ reply?: string; message?: string }>('/api/ai/assistant', {
        message: text,
        context: {
          displayName: profile.displayName,
          personalCount: personalContacts.length,
          businessCount: businessContacts.length,
          upcomingOccasions: occasions.slice(0, 8).map((o) => ({
            title: o.title,
            monthDay: o.monthDay,
            contactName: o.contactName,
          })),
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.reply || res.message || 'Here to help! Try asking about a contact or occasion.',
        },
      ]);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'AI Agent unavailable right now.', 'err');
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
            'Write a warm client thank-you note',
            'Suggest a thoughtful gift idea',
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
              maxWidth: '86%',
              backgroundColor: m.role === 'user' ? palette.teal : palette.card,
              borderColor: m.role === 'user' ? palette.teal : palette.cardBorder,
              borderWidth: 1,
              borderRadius: 16,
              padding: 13,
              gap: 4,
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
