import { redirect } from "next/navigation";
import AppSidebar from "@/components/admin/AppSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { getAllegroConnection } from "@/integrations/allegro/auth";
import BackgroundActions from "@/modules/background-actions/components/indicator/BackgroundActions";
import BackgroundActionsProvider from "@/modules/background-actions/components/indicator/BackgroundActionsProvider";
import CustomerServiceIndicator from "@/modules/customer-service/components/indicator/CustomerServiceIndicator";
import { requirePanelUser } from "@/server/auth/panelUser";

export default async function layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { email, role } = await requirePanelUser();
  const { AL1: allegroConnected } = await getAllegroConnection();
  if (!allegroConnected) {
    redirect("/admin-auth/allegro-connect");
  }

  return (
    <BackgroundActionsProvider>
      <SidebarProvider defaultOpen={false}>
        <AppSidebar
          email={email}
          role={role}
          allegroConnected={allegroConnected}
        />
        <SidebarTrigger className="mt-4 ml-4 absolute md:sticky top-4 left-0 z-50" />
        <BackgroundActions />
        <CustomerServiceIndicator />
        <main className="my-20 mx-auto w-[90%] max-w-[1440px] pb-8">
          {children}
        </main>
      </SidebarProvider>
    </BackgroundActionsProvider>
  );
}
