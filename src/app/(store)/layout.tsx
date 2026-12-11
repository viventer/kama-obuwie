import { ShoppingCartProvider } from "@/modules/checkout/components/shopping-cart/ShoppingCartProvider";
import Footer from "@/modules/storefront/components/layout/Footer";
import Header from "@/modules/storefront/components/layout/Header";
import MainNav from "@/modules/storefront/components/layout/MainNav";
import MainNavBar from "@/modules/storefront/components/search/MainNavBar";
import { StoreSearchProvider } from "@/modules/storefront/components/search/StoreSearchContext";
import StoreSearchOverlay from "@/modules/storefront/components/search/StoreSearchOverlay";
import StoreShell from "@/modules/storefront/components/search/StoreShell";

export default async function layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ShoppingCartProvider>
      <StoreSearchProvider>
        <StoreShell>
          <div className="sticky top-0 z-100 left-0 right-0">
            <Header />
            <MainNavBar>
              <MainNav />
            </MainNavBar>
          </div>
          <StoreSearchOverlay />
          <main className="flex-1 mt-4 mb-32 mx-auto w-[90vw] max-w-[1440px]">
            {children}
          </main>
          <Footer />
        </StoreShell>
      </StoreSearchProvider>
    </ShoppingCartProvider>
  );
}
