import { useSession } from "@/lib/session-context";
import { Redirect, Tabs } from "expo-router";
import { Pressable, Text } from "react-native";

export default function TabsLayout() {
  const { session, ready, signOut } = useSession();

  if (ready && !session) {
    return <Redirect href="/" />;
  }

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "#0d9488",
        headerRight: () => (
          <Pressable
            onPress={() => {
              void signOut();
            }}
            style={{ marginRight: 16 }}
          >
            <Text style={{ color: "#64748b", fontSize: 13 }}>Sign out</Text>
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen name="chat" options={{ title: "Chat" }} />
      <Tabs.Screen name="feed" options={{ title: "Feed" }} />
      <Tabs.Screen name="inbox" options={{ title: "Inbox" }} />
    </Tabs>
  );
}
