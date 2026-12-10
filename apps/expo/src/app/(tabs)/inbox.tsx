import { sendDemoNotification } from "@/lib/backend";
import { useSession } from "@/lib/session-context";
import type { Notification } from "@examples/api";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

export default function InboxScreen() {
  const { session, client } = useSession();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!client) return;
    const [page, unread] = await Promise.all([
      client.notifications.list({ limit: 20 }),
      client.notifications.unreadCount(),
    ]);
    setItems(page.data);
    setUnreadCount(unread);
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const sendTest = async () => {
    if (!session) return;
    await sendDemoNotification(session.token, {
      title: "Hello from Expo",
      body: "Triggered via the Hono backend /api/notify route.",
    });
    await refresh();
  };

  const markAll = async () => {
    if (!client) return;
    await client.notifications.markAllRead();
    await refresh();
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.unread}>Unread: {unreadCount}</Text>
        <View style={styles.actions}>
          <Pressable
            onPress={() => {
              void sendTest();
            }}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Send test</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              void markAll();
            }}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>Mark all read</Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              if (!client || item.readAt) return;
              void client.notifications.markRead(item.id).then(refresh);
            }}
            style={[styles.card, !item.readAt && styles.unreadCard]}
          >
            <Text style={styles.title}>{item.title ?? "Notification"}</Text>
            {item.body && <Text style={styles.body}>{item.body}</Text>}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  toolbar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  unread: { fontSize: 13, fontWeight: "600", color: "#0f172a" },
  actions: { flexDirection: "row", gap: 8 },
  button: {
    backgroundColor: "#0d9488",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  buttonText: { color: "#ffffff", fontSize: 12, fontWeight: "600" },
  secondary: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  secondaryText: { color: "#0f172a", fontSize: 12 },
  listContent: { padding: 12, gap: 8 },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 12,
    gap: 4,
  },
  unreadCard: { borderColor: "#14b8a6", backgroundColor: "#f0fdfa" },
  title: { fontSize: 14, fontWeight: "600", color: "#0f172a" },
  body: { fontSize: 12, color: "#475569" },
});
