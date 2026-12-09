import { View } from "react-native";
import { SproutMark } from "../components/Icon";
import { ErrorNote, OutlineButton, Screen, T } from "../components/ui";
import { useApp } from "../lib/app";
import { colors } from "../lib/theme";

export default function NoFamily() {
  const { db, session, familyError, reloadFamily } = useApp();
  return (
    <Screen>
      <View style={{ gap: 14, paddingTop: 40 }}>
        <SproutMark size={56} />
        <T w="display" size={26}>
          No family yet
        </T>
        <T size={15} color={colors.ink2}>
          {session?.user.email} isn't part of a family. Setting up a new family comes with onboarding, which isn't
          built yet. For now, sign in as one of the sample parents.
        </T>
        <ErrorNote error={familyError} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <OutlineButton label="Try again" onPress={reloadFamily} />
          <OutlineButton label="Sign out" onPress={() => db?.auth.signOut()} />
        </View>
      </View>
    </Screen>
  );
}
