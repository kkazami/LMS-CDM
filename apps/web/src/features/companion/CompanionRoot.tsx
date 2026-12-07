"use client";

import AssistantPanel from "./AssistantPanel";
import CompanionDock from "./CompanionDock";
import CompanionPicker from "./CompanionPicker";
import UnlockCelebration from "./UnlockCelebration";

/** Everything the ICS companion draws on top of the dashboard. Render inside CompanionProvider. */
export default function CompanionRoot() {
  return (
    <>
      <CompanionDock />
      <AssistantPanel />
      <CompanionPicker />
      <UnlockCelebration />
    </>
  );
}
