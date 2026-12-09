import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from "@expo-google-fonts/dm-sans";
import { Fraunces_700Bold } from "@expo-google-fonts/fraunces";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Loading } from "../components/ui";
import { AppProvider, useApp } from "../lib/app";
import { colors } from "../lib/theme";

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Fraunces_700Bold,
  });
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        {fontsLoaded ? <Routes /> : <Loading />}
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Routes() {
  const { ready, session, family } = useApp();
  if (!ready) return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.white } }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !family}>
        <Stack.Screen name="no-family" />
      </Stack.Protected>
      <Stack.Protected guard={!!session && !!family}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="activity/[id]" />
        <Stack.Screen name="plan/[id]" />
        <Stack.Screen name="stamp/[id]" options={{ gestureEnabled: false }} />
      </Stack.Protected>
    </Stack>
  );
}
