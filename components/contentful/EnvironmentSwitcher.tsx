import { listEnvironments, currentEnvironmentId, isContentfulConfigured } from "@/lib/contentful";
import { EnvironmentSwitcherClient } from "./EnvironmentSwitcherClient";

export async function EnvironmentSwitcher() {
  if (!isContentfulConfigured()) return null;
  const [environments, current] = await Promise.all([
    listEnvironments().catch(() => []),
    currentEnvironmentId(),
  ]);
  return <EnvironmentSwitcherClient environments={environments} current={current} />;
}
