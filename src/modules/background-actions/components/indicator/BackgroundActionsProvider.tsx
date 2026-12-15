"use client";

import {
  BackgroundActionsContext,
  PageRegistryContext,
  useBackgroundActionsPoll,
} from "@/modules/background-actions/hooks/useBackgroundActions";

/** In the layout of the panel: one read of the state of actions for the indicator, the menu, the messages and the tab. */
export default function BackgroundActionsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { state, registry } = useBackgroundActionsPoll();
  return (
    <BackgroundActionsContext.Provider value={state}>
      <PageRegistryContext.Provider value={registry}>
        {children}
      </PageRegistryContext.Provider>
    </BackgroundActionsContext.Provider>
  );
}
