import type { Metadata } from "next";
import { Ubuntu, Ubuntu_Mono } from "next/font/google";
import "./globals.css";
import Script from "next/script";
import { Toaster } from "sonner";
import { FullPageLoaderProvider } from "@/components/admin/FullPageLoader";
import GlobalDialogWindow from "@/components/admin/GlobalDialogWindow";
import { ConfirmDialogProvider } from "@/components/providers/ConfirmDialogProvider";
import { DialogWindowProvider } from "@/components/providers/DialogWindowProvider";
import { publicEnv } from "@/lib/public-env";
import CookieConsentBanner from "@/modules/storefront/components/layout/cookie-consent/CookieConsentBanner";

const ubuntuSans = Ubuntu({
  variable: "--font-ubuntu-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
});

const ubuntuMono = Ubuntu_Mono({
  variable: "--font-ubuntu-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Kama Obuwie",
  description:
    "Obuwie dla całej rodziny w jednym miejscu. Wygodne buty na każdą okazję - od sportowych po eleganckie. Znajdź idealne buty dla siebie!",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isProduction = publicEnv.nodeEnv === "production";
  const googleTagManagerId = "GTM-W5BW5CCQ";

  return (
    <html
      lang="pl"
      // globals.css sets `scroll-behavior: smooth`; Next 16 stops overriding it on navigation unless this is set.
      data-scroll-behavior="smooth"
      className="scrollbar scrollbar-track-transparent scrollbar-thumb-secondary"
    >
      <head>
        <Script id="consent-default" strategy="beforeInteractive">
          {`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('set', 'ads_data_redaction', true);
gtag('set', 'url_passthrough', true);
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  personalization_storage: 'denied',
  functionality_storage: 'granted',
  security_storage: 'granted',
  wait_for_update: 500
});
try {
  var consentMatch = document.cookie.split('; ').find(function(row){
    return row.indexOf('kama_cookie_consent=') === 0;
  });
  if (consentMatch) {
    var stored = JSON.parse(decodeURIComponent(consentMatch.substring('kama_cookie_consent='.length)));
    if (stored && stored.version === 1) {
      var marketing = stored.marketing ? 'granted' : 'denied';
      gtag('consent', 'update', {
        analytics_storage: stored.analytics ? 'granted' : 'denied',
        ad_storage: marketing,
        ad_user_data: marketing,
        ad_personalization: marketing,
        personalization_storage: marketing
      });
    }
  }
} catch (e) {}
          `.trim()}
        </Script>
        {isProduction ? (
          <>
            <Script id="gtm-script" strategy="afterInteractive">
              {`
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${googleTagManagerId}');
              `.trim()}
            </Script>
            <meta
              name="google-site-verification"
              content="9Ud0WgGabcpBktv5pzGZ3nP51iLK9GslHEo-s1j8WZk"
            />
          </>
        ) : (
          <meta
            name="google-site-verification"
            content="q2HwT7PPwI-INPFKZgq-biCl3lUX7luJe4MX0lkrN8M"
          />
        )}
      </head>
      <body
        className={`${ubuntuSans.variable} ${ubuntuMono.variable} antialiased font-sans bg-background text-text max-h-screen`}
      >
        {isProduction ? (
          <noscript>
            <iframe
              title="Google Tag Manager"
              src={`https://www.googletagmanager.com/ns.html?id=${googleTagManagerId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        ) : null}
        <ConfirmDialogProvider>
          <FullPageLoaderProvider>
            <DialogWindowProvider>
              {children}
              <GlobalDialogWindow />
            </DialogWindowProvider>
          </FullPageLoaderProvider>
          <Toaster
            // At the bottom "Cofnij" would cover "Gotowe" in the footer of a draft card.
            position="top-center"
            offset={8}
            // Below the sticky header of the store, so the search and the cart stay free.
            mobileOffset={{ top: "9rem" }}
            toastOptions={{
              unstyled: true,
              className:
                "bg-background flex gap-2 backdrop-blur-[0.2rem] items-center border-[0.1rem]  px-4 py-3 rounded-xs",
            }}
          />
          <CookieConsentBanner />
        </ConfirmDialogProvider>
      </body>
    </html>
  );
}
