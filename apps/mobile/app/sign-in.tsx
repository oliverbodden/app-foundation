// Sign in. Sign-up and "create your family" come with onboarding; for now this
// signs in to an existing account, such as a sample parent on the dev database.
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SproutMark } from "../components/Icon";
import { ErrorNote, PrimaryButton, T } from "../components/ui";
import { useApp } from "../lib/app";
import { colors, fonts } from "../lib/theme";

// Sample parents seeded on the dev database (supabase/seed). The password is
// shared privately and never committed.
const DEMO = [
  { email: "maya.rivera@example.com", label: "Maya", family: "Riveras" },
  { email: "dan.rivera@example.com", label: "Dan", family: "Riveras" },
  { email: "priya.patel@example.com", label: "Priya", family: "Patels" },
  { email: "grace.okafor@example.com", label: "Grace", family: "Okafors" },
];
const SHOW_DEMO = process.env.EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS !== "false";

export default function SignIn() {
  const { db } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!db) {
    return (
      <SafeAreaView style={styles.wrap}>
        <T size={15} color={colors.ink2}>
          Supabase isn't configured yet. Copy apps/mobile/.env.example to apps/mobile/.env and fill in the dev
          project's URL and anon key.
        </T>
      </SafeAreaView>
    );
  }

  async function signIn() {
    setBusy(true);
    setError(null);
    const { error } = await db!.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError(error);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <SproutMark size={48} />
            <T w="display" size={30} style={{ letterSpacing: -0.5 }}>
              Roots <T w="display" size={30} color={colors.route}>&amp;</T> Routes
            </T>
          </View>
          <T w="semibold" size={17} color={colors.ink2}>
            Grow closer. Go further.
          </T>

          <View style={{ gap: 12, marginTop: 24 }}>
            <T w="semibold" size={13} color={colors.ink2}>
              Email
            </T>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor="#9ca3af"
              style={styles.input}
              accessibilityLabel="Email"
            />
            <T w="semibold" size={13} color={colors.ink2}>
              Password
            </T>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="Password"
              placeholderTextColor="#9ca3af"
              style={styles.input}
              accessibilityLabel="Password"
              onSubmitEditing={signIn}
            />
            <ErrorNote error={error} />
            <PrimaryButton label="Sign in" onPress={signIn} busy={busy} disabled={!email || !password} />
          </View>

          {SHOW_DEMO ? (
            <View style={{ gap: 10, marginTop: 28 }}>
              <T w="bold" size={12} color={colors.muted} style={{ letterSpacing: 0.7, textTransform: "uppercase" }}>
                Sample families (dev)
              </T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {DEMO.map((d) => (
                  <Pressable
                    key={d.email}
                    accessibilityRole="button"
                    onPress={() => setEmail(d.email)}
                    style={[styles.demo, email === d.email && { borderColor: colors.root, backgroundColor: colors.rootTint }]}
                  >
                    <T w="semibold" size={14}>
                      {d.label}
                    </T>
                    <T size={12.5} color={colors.muted}>
                      {d.family}
                    </T>
                  </Pressable>
                ))}
              </View>
              <T size={13} color={colors.muted}>
                Tap a parent to fill in the email, then type the dev password.
              </T>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: 24, paddingTop: 56, gap: 6, backgroundColor: colors.cream },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.ink,
  },
  demo: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    justifyContent: "center",
  },
});
