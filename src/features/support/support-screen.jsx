import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { Spinner } from '../../components/ui/Spinner';
import { Badge } from '../../components/ui/controls';
import { supportApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function toWhatsappUrl(rawPhone, restaurantName) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const text = encodeURIComponent(
    `Hello Support Team, I need assistance regarding ${restaurantName || 'my restaurant'}.`,
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export function SupportScreen() {
  const { colors } = useTheme();
  const [thread, setThread] = useState(null);
  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const chatRef = useRef(null);

  const loadSupport = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await supportApi.get();
      setThread(data?.thread || null);
      setContact(data?.contact || null);
      setError('');
    } catch (err) {
      if (!silent) setError(err?.message || "Couldn't load support chat.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = setTimeout(() => loadSupport(), 0);
    const timer = setInterval(() => loadSupport({ silent: true }), 4000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, [loadSupport]);

  const handleSend = async () => {
    const clean = message.trim();
    if (!clean || sending) return;
    setSending(true);
    setError('');
    try {
      const data = await supportApi.sendMessage(clean);
      setThread(data?.thread || null);
      if (data?.contact) setContact(data.contact);
      setMessage('');
    } catch (err) {
      setError(err?.message || "Couldn't send message.");
    } finally {
      setSending(false);
    }
  };

  const waUrl = toWhatsappUrl(
    contact?.supportWhatsapp || contact?.supportPhone,
    thread?.restaurantName,
  );

  const styles = makeStyles(colors);

  return (
    <View style={styles.root}>
      <PageHeader
        eyebrow="SUPPORT"
        title="Customer Support"
        description="Contact Super Admin via WhatsApp, phone, email, or live chat."
      />

      {/* Delay Reminder Banner */}
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>
          In-app replies may take some time
        </Text>
        <Text style={styles.bannerText}>
          For an instant response, use WhatsApp chat instead. When Super Admin is away, our AI Support Assistant will help collect your query.
        </Text>
        {waUrl ? (
          <Pressable onPress={() => Linking.openURL(waUrl)} style={styles.waBtn}>
            <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
            <Text style={styles.waBtnText}>Chat on WhatsApp</Text>
          </Pressable>
        ) : null}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {loading ? (
        <SectionCard>
          <Spinner size="large" label="Loading support…" />
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {/* Contact Details */}
          <SectionCard title="Super Admin Contact">
            <View style={styles.statusRow}>
              <Badge
                tone={contact?.supportAvailable ? 'success' : 'warning'}
                label={contact?.supportAvailable ? 'Online' : 'AI Assistant active'}
              />
            </View>
            <View style={styles.contactGrid}>
              <Pressable
                disabled={!waUrl}
                onPress={() => waUrl && Linking.openURL(waUrl)}
                style={styles.contactCard}
              >
                <Ionicons name="logo-whatsapp" size={18} color={colors.success} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactLabel}>WhatsApp (Instant)</Text>
                  <Text style={styles.contactVal}>
                    {contact?.supportWhatsapp || contact?.supportPhone || 'Not configured'}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                disabled={!contact?.supportPhone}
                onPress={() => contact?.supportPhone && Linking.openURL(`tel:${contact.supportPhone}`)}
                style={styles.contactCard}
              >
                <Ionicons name="call-outline" size={18} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactLabel}>Mobile Number</Text>
                  <Text style={styles.contactVal}>
                    {contact?.supportPhone || 'Not configured'}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                disabled={!contact?.supportEmail}
                onPress={() => contact?.supportEmail && Linking.openURL(`mailto:${contact.supportEmail}`)}
                style={styles.contactCard}
              >
                <Ionicons name="mail-outline" size={18} color={colors.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactLabel}>Support Email</Text>
                  <Text style={styles.contactVal}>
                    {contact?.supportEmail || 'Not configured'}
                  </Text>
                </View>
              </Pressable>
            </View>
          </SectionCard>

          {/* Chat */}
          <SectionCard
            title={`${contact?.platformName || 'Super Admin'} Chat`}
            action={thread?.status ? thread.status.replace(/_/g, ' ') : undefined}
          >
            <Text style={styles.chatHint}>
              {contact?.supportAvailable
                ? 'Super Admin is online · AI assists when busy'
                : 'Super Admin is away · AI Assistant is collecting your query'}
            </Text>
            <ScrollView
              ref={chatRef}
              style={styles.chatScroll}
              nestedScrollEnabled
              onContentSizeChange={() => chatRef.current?.scrollToEnd({ animated: false })}
            >
              {(thread?.messages || []).length === 0 ? (
                <Text style={styles.emptyText}>
                  Send a message below to start chatting with Super Admin or our AI Support Assistant.
                </Text>
              ) : (
                <View style={styles.msgList}>
                  {thread.messages.map((m) => {
                    const isMine = m.senderType === 'admin';
                    const isAi = m.senderType === 'ai';
                    return (
                      <View
                        key={m.id}
                        style={[styles.msgRow, isMine ? styles.msgRowEnd : styles.msgRowStart]}
                      >
                        <View
                          style={[
                            styles.bubble,
                            isMine
                              ? styles.bubbleMine
                              : isAi
                                ? styles.bubbleAi
                                : styles.bubbleTheirs,
                          ]}
                        >
                          {!isMine ? (
                            <Text style={styles.senderTag}>
                              {isAi ? 'Support Assistant (AI)' : m.senderName || 'Super Admin'}
                            </Text>
                          ) : null}
                          <Text style={[styles.msgText, isMine && { color: '#FFFFFF' }]}>
                            {m.text}
                          </Text>
                          <View style={styles.metaRow}>
                            <Text style={[styles.timeText, isMine && { color: '#E5E7EB' }]}>
                              {formatTime(m.createdAt)}
                            </Text>
                            {isMine ? (
                              <Text
                                style={[
                                  styles.tickText,
                                  { color: m.readBySuperAdmin ? '#BAE6FD' : '#E5E7EB' },
                                ]}
                              >
                                {m.readBySuperAdmin ? '✓✓' : '✓'}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={styles.composer}>
              <TextInput
                value={message}
                onChangeText={setMessage}
                placeholder="Type your message…"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
              <Pressable
                disabled={sending || !message.trim()}
                onPress={handleSend}
                style={[styles.sendBtn, (sending || !message.trim()) && { opacity: 0.5 }]}
              >
                <Ionicons name="send" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          </SectionCard>
        </View>
      )}
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    root: { gap: 12 },
    sections: { gap: 12 },
    banner: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.warning,
      backgroundColor: colors.warningSoft,
      padding: 12,
      gap: 6,
    },
    bannerTitle: { color: colors.warning, fontSize: 12, fontWeight: '800' },
    bannerText: { color: colors.text, fontSize: 11, lineHeight: 16 },
    waBtn: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.success,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      marginTop: 2,
    },
    waBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    contactGrid: { gap: 8 },
    contactCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    contactLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
    contactVal: { color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 1 },
    statusRow: { marginTop: -6, marginBottom: 10 },
    chatHint: { color: colors.textMuted, fontSize: 11, marginTop: -8, marginBottom: 10 },
    chatScroll: { maxHeight: 340, marginBottom: 10 },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 20 },
    msgList: { gap: 8 },
    msgRow: { flexDirection: 'row' },
    msgRowEnd: { justifyContent: 'flex-end' },
    msgRowStart: { justifyContent: 'flex-start' },
    bubble: { maxWidth: '82%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
    bubbleMine: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
    bubbleAi: {
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
      borderBottomLeftRadius: 4,
    },
    bubbleTheirs: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderBottomLeftRadius: 4,
    },
    senderTag: { color: colors.accent, fontSize: 10, fontWeight: '800', marginBottom: 3 },
    msgText: { color: colors.text, fontSize: 13, lineHeight: 18 },
    metaRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4, marginTop: 3 },
    timeText: { color: colors.textMuted, fontSize: 10 },
    tickText: { fontSize: 10, fontWeight: '800' },
    composer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: {
      flex: 1,
      height: 42,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      color: colors.text,
      fontSize: 13,
    },
    sendBtn: {
      width: 42,
      height: 42,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
