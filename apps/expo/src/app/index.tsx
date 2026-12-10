import { useSession } from "@/lib/session-context";
import { Redirect } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export default function SignInScreen() {
  const { session, ready, signIn } = useSession();
  const [name, setName] = useState("Ada");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!ready) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  if (session) {
    return <Redirect href="/(tabs)/chat" />;
  }

  const handleSignIn = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>BusyHour × Expo</Text>
        <Text style={styles.subtitle}>
          Sign in with any display name. Session tokens are minted by the Hono
          backend and stored in SecureStore.
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Your display name"
          style={styles.input}
          autoCapitalize="words"
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable
          onPress={() => {
            void handleSignIn();
          }}
          disabled={busy}
          style={styles.button}
        >
          <Text style={styles.buttonText}>
            {busy ? "Signing in..." : "Continue"}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    backgroundColor: "#f8fafc",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 20,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: "700", color: "#0f172a" },
  subtitle: { fontSize: 13, color: "#64748b", lineHeight: 18 },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  error: { fontSize: 12, color: "#dc2626" },
  button: {
    backgroundColor: "#0d9488",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonText: { color: "#ffffff", fontWeight: "600", fontSize: 14 },
});
