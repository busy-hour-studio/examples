import { useSession } from "@/lib/session-context";
import { type Activity, ReactionTarget } from "@examples/api";
import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function FeedScreen() {
  const { client } = useSession();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [draft, setDraft] = useState("");

  const refresh = useCallback(async () => {
    if (!client) return;
    const page = await client.feeds.list({ limit: 20 });
    setActivities(page.data);
  }, [client]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const publish = async () => {
    if (!client || !draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    await client.feeds.create({ verb: "post", body });
    await refresh();
  };

  const like = async (activityId: string) => {
    if (!client) return;
    await client.feeds.react(ReactionTarget.ACTIVITY, activityId, "like");
    await refresh();
  };

  return (
    <View style={styles.container}>
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Share a feed post..."
          style={styles.input}
        />
        <Pressable
          onPress={() => {
            void publish();
          }}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Post</Text>
        </Pressable>
      </View>

      <FlatList
        data={activities}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.author}>
              {item.user?.displayName ?? item.user?.externalId ?? "User"} ·{" "}
              {item.verb}
            </Text>
            <Text style={styles.body}>{item.body}</Text>
            <Pressable
              onPress={() => {
                void like(item.id);
              }}
              style={styles.reactBtn}
            >
              <Text style={styles.reactText}>
                Like ({item.reactionCounts.like ?? 0})
              </Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  composer: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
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
  listContent: { padding: 12, gap: 8 },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 12,
    gap: 6,
  },
  author: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  body: { fontSize: 14, color: "#0f172a" },
  reactBtn: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  reactText: { fontSize: 12, color: "#0f172a" },
});
