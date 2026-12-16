import LinkText from "@/components/admin/LinkText";
import { getDraftCount } from "@/modules/stats/server/queries";
import type { Actor } from "@/server/auth/permissions";
import DashboardCard from "./DashboardCard";

export default async function DraftCountSection({ actor }: { actor: Actor }) {
  const count = await getDraftCount(actor);
  return (
    <DashboardCard title="Wersje robocze" className="h-full">
      <p className="text-3xl font-medium tabular-nums">{count}</p>
      <LinkText href="/admin-panel/drafts" className="text-sm font-normal">
        Otwórz wystawianie
      </LinkText>
    </DashboardCard>
  );
}
