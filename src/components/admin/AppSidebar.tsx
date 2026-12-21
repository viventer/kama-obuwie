"use client";

import { CircleAlert, LinkIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/admin/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useToast } from "@/hooks/useToast";
import { countActions } from "@/modules/background-actions/components/indicator/logic";
import { useBackgroundActions } from "@/modules/background-actions/hooks/useBackgroundActions";
import type { Role } from "@/server/auth/permissions";
import LinkText from "./LinkText";

export default function AppSidebar({
  email,
  role,
  allegroConnected,
}: {
  email: string;
  role: Role;
  allegroConnected: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { setOpen } = useSidebar();
  const { data, error, customerService } = useBackgroundActions();
  // Unknown while loading or when the read failed: no number rather than a wrong one.
  const failedActions = data && !error ? countActions(data.actions).failed : 0;
  const waitingThreads = !error && customerService ? customerService : null;

  const handleLinkClick = () => {
    setOpen(false);
  };

  const logout = async () => {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      router.push("/admin-auth/login");
      router.refresh(); // drops the cached panel of this user
      showToast("Pomyślnie wylogowano.", "success");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  return (
    <Sidebar className="bg-sidebar-background">
      <SidebarHeader>
        <LinkText href="/admin-panel/" onClick={handleLinkClick}>
          <h1 className="text-2xl font-medium px-3 py-2">Admin Panel</h1>
        </LinkText>
      </SidebarHeader>
      <SidebarContent className="px-3 scrollbar">
        <SidebarGroup>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText
                href="/admin-panel/background-actions"
                onClick={handleLinkClick}
              >
                Akcje w tle
                {failedActions ? (
                  <span
                    role="img"
                    aria-label={`nieudane: ${failedActions}`}
                    className="ml-2 inline-flex items-center gap-1 align-middle font-medium tabular-nums"
                  >
                    <CircleAlert
                      aria-hidden
                      className="size-4 text-destructive"
                    />
                    <span aria-hidden>{failedActions}</span>
                  </span>
                ) : null}
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Produkty</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/drafts" onClick={handleLinkClick}>
                Wystawianie
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/products" onClick={handleLinkClick}>
                Wystawione produkty
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText
                href="/admin-panel/sizing-tables"
                onClick={handleLinkClick}
              >
                Tabele rozmiarów
              </LinkText>
            </SidebarMenuItem>
            {/* <SidebarMenuItem>
              <LinkText href="/admin-panel/brands">Marki</LinkText>
            </SidebarMenuItem> */}
            <SidebarMenuItem>
              <LinkText
                href="/admin-panel/categories"
                onClick={handleLinkClick}
              >
                Kategorie
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Sprzedaż</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/orders/new">Zamówienia</LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/returns">Zwroty</LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText
                href="/admin-panel/customer-service/messages"
                onClick={handleLinkClick}
              >
                Obsługa klienta
                {waitingThreads?.total ? (
                  <span
                    role="img"
                    aria-label={`czeka: ${waitingThreads.total}${waitingThreads.urgentClaims ? `, pilne reklamacje: ${waitingThreads.urgentClaims}` : ""}`}
                    className={`ml-2 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 align-middle text-xs tabular-nums ${waitingThreads.urgentClaims ? "bg-destructive text-destructive-foreground" : "bg-foreground/15"}`}
                  >
                    <span aria-hidden>{waitingThreads.total}</span>
                  </span>
                ) : null}
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Oferty</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/offers">
                Zarządzanie ofertami
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/offers/highlights">
                Wyróżnienia
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/offers/quantity-discounts">
                Rabaty ilościowe
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/offers/bundles">Zestawy</LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/offers/sync">
                Synchronizacja z Allegro
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/offers/merchant-center">
                Google Merchant Center
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Raporty</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/reports" onClick={handleLinkClick}>
                Raporty
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Ustawienia</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText
                href="/admin-panel/settings/ai-rules"
                onClick={handleLinkClick}
              >
                Zasady AI
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText
                href="/admin-panel/settings/reply-templates"
                onClick={handleLinkClick}
              >
                Szablony odpowiedzi
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {/* <SidebarGroup>
          <SidebarGroupLabel>Szablony</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/templates/description">
                Szablony opisów
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/templates/message">
                Szablony wiadomości
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Konfiguracja</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/package-dimensions">
                Wymiary paczek
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Administracja</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/users">
                Zarządzanie użytkownikami
              </LinkText>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/error-reports">
                Zgłoszenia błędów
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Pozostałe</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem>
              <LinkText href="/admin-panel/net-profit-calc">
                Kalkulator zysku netto
              </LinkText>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup> */}
      </SidebarContent>
      <SidebarFooter className="mb-4">
        <div className="text-sm px-3 py-2">
          <p className="font-medium">{email}</p>
          <p className="opacity-75">Rola: {role.toLowerCase()}</p>
          {allegroConnected ? (
            <div className="flex items-center gap-2 mt-4">
              <LinkIcon className="size-4 text-success" />
              <p className="font-medium">Podłączono konto Allegro</p>
            </div>
          ) : (
            <div className="flex items-center gap-2 mt-4">
              <LinkIcon className="size-4 text-destructive" />
              <LinkText
                href={`/admin-auth/allegro-connect`}
                className="font-medium"
                onClick={handleLinkClick}
              >
                Połącz konto Allegro
              </LinkText>
            </div>
          )}
        </div>
        <Button onClick={logout} variant={"destructive"}>
          Wyloguj się
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
