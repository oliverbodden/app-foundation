import { Tabs } from "expo-router";
import { Platform, type ColorValue } from "react-native";
import { Icon, type IconName } from "../../components/Icon";
import { colors, fonts } from "../../lib/theme";

function tabIcon(name: IconName) {
  return ({ color }: { color: ColorValue }) => <Icon name={name} color={String(color)} size={22} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.coral,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 11.5 },
        tabBarStyle: Platform.OS === "web" ? { borderTopColor: colors.line, height: 64, paddingBottom: 8 } : { borderTopColor: colors.line },
        sceneStyle: { backgroundColor: colors.white },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: tabIcon("home") }} />
      <Tabs.Screen name="ideas" options={{ title: "Ideas", tabBarIcon: tabIcon("compass") }} />
      <Tabs.Screen name="passport" options={{ title: "Passport", tabBarIcon: tabIcon("passport") }} />
    </Tabs>
  );
}
