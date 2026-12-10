import { upsertDemoUser } from "@/lib/backend";
import { useSession } from "@/lib/session-context";
import {
  connectConversation,
  ConversationEventName,
  type ConversationListItem,
  type Message,
} from "@examples/api";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function ChatScreen() {
  const { session, client, apiBaseUrl } = useSession();
  const [conversations, setConversations] = useState<ConversationListItem[]>(
    []
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [peerName, setPeerName] = useState("Budi");
  const [draft, setDraft] = useState("");

  const refreshConversations = useCallback(async () => {
    if (!client) return;
    const page = await client.chat.list({ limit: 20 });
    setConversations(page.data);
  }, [client]);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  useEffect(() => {
    if (!client || !session || !activeId) return;
    let active = true;

    void client.chat.messages(activeId, { limit: 30 }).then((page) => {
      if (!active) return;
      const ordered = [...page.data].reverse();
      setMessages(ordered);
      const latestSeq = ordered.at(-1)?.sequence;
      if (latestSeq) {
        void client.chat.markRead(activeId, latestSeq);
      }
    });

    const ws = connectConversation({
      token: session.token,
      conversationId: activeId,
      baseUrl: apiBaseUrl,
      onEvent: (event) => {
        if (event.event === ConversationEventName.MESSAGE_CREATED) {
          const msg = event.payload.message;
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
          void client.chat.markRead(activeId, msg.sequence);
        }
      },
    });

    return () => {
      active = false;
      ws.close();
    };
  }, [client, session, activeId, apiBaseUrl]);

  const startDm = async () => {
    if (!client || !session || !peerName.trim()) return;
    const peer = await upsertDemoUser(session.token, peerName.trim());
    const created = await client.chat.create({
      name: `Chat with ${peer.displayName ?? peerName.trim()}`,
      memberUserIds: [peer.id],
    });
    await refreshConversations();
    setActiveId(created.conversation.id);
  };

  const send = async () => {
    if (!client || !activeId || !draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    await client.chat.send(activeId, { body });
    await refreshConversations();
  };

  if (activeId) {
    return (
      <View style={styles.container}>
        <View style={styles.threadHeader}>
          <Pressable
            onPress={() => {
              setActiveId(null);
            }}
          >
            <Text style={styles.backLink}>← Back</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Conversation</Text>
        </View>
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const mine = item.senderId === session?.user.id;
            return (
              <View
                style={[
                  styles.bubble,
                  mine ? styles.myBubble : styles.otherBubble,
                ]}
              >
                <Text style={mine ? styles.myText : styles.otherText}>
                  {item.body}
                </Text>
              </View>
            );
          }}
        />
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Message..."
            style={styles.input}
          />
          <Pressable
            onPress={() => {
              void send();
            }}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Send</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.composer}>
        <TextInput
          value={peerName}
          onChangeText={setPeerName}
          placeholder="Start DM with name..."
          style={styles.input}
        />
        <Pressable
          onPress={() => {
            void startDm();
          }}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Start</Text>
        </Pressable>
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(item) => item.conversation.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              setActiveId(item.conversation.id);
            }}
            style={styles.card}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                {item.conversation.name ?? item.conversation.id}
              </Text>
              {item.unreadCount > 0 && (
                <Text style={styles.badge}>{item.unreadCount}</Text>
              )}
            </View>
            <Text style={styles.muted} numberOfLines={1}>
              {item.conversation.lastMessage?.body ?? "No messages yet"}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  threadHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  backLink: { color: "#0d9488", fontWeight: "600" },
  headerTitle: { fontSize: 15, fontWeight: "600", color: "#0f172a" },
  listContent: { padding: 12, gap: 8 },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 12,
    gap: 4,
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: { fontSize: 14, fontWeight: "600", color: "#0f172a" },
  badge: {
    backgroundColor: "#0d9488",
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  muted: { fontSize: 12, color: "#64748b" },
  bubble: {
    maxWidth: "80%",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  myBubble: { alignSelf: "flex-end", backgroundColor: "#0f172a" },
  otherBubble: { alignSelf: "flex-start", backgroundColor: "#e2e8f0" },
  myText: { color: "#ffffff", fontSize: 13 },
  otherText: { color: "#0f172a", fontSize: 13 },
  composer: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  button: {
    backgroundColor: "#0d9488",
    borderRadius: 8,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  buttonText: { color: "#ffffff", fontWeight: "600", fontSize: 13 },
});
