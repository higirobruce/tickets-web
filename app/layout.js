// Poppins, as on the parent company's site, served from our own build so deploys never wait on Google Fonts.
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "./globals.css";
import Nav from "./components/Nav";
import Footer from "./components/Footer";
import StaffScreen from "./components/StaffScreen";
import FormMessages from "./components/FormMessages";
import { LanguageProvider } from "./lib/i18n/client";
import { getT } from "./lib/i18n/server";

// Set only when the staging copy is built, so nobody sells or scans on the wrong site.
const staging = process.env.NEXT_PUBLIC_SITE_ENV === "staging";

export async function generateMetadata() {
  const t = await getT();
  return {
    title: staging ? { default: "STAGING | TikEventz", template: "STAGING | %s | TikEventz" } : { default: "TikEventz", template: "%s | TikEventz" },
    description: t("Tickets for concerts and events. Get your ticket by SMS and show the QR code at the gate."),
    openGraph: { siteName: "TikEventz", type: "website", locale: t.lang === "fr" ? "fr_FR" : "en_US" },
  };
}

export const viewport = { themeColor: "#ffffff" };

export default async function RootLayout({ children }) {
  const t = await getT();
  return (
    <html lang={t.lang}>
      <body className="min-h-screen flex flex-col">
        <LanguageProvider lang={t.lang}>
          <Nav />
          <div className="flex-1 flex flex-col">{children}</div>
          <Footer />
          <StaffScreen />
          <FormMessages />
          {staging && (
            <div className="pointer-events-none fixed bottom-3 left-3 z-50 rounded-full bg-gold px-4 py-1.5 text-xs font-semibold text-night shadow-lg print:hidden">
              {t("STAGING: test site, tickets are not valid")}
            </div>
          )}
        </LanguageProvider>
      </body>
    </html>
  );
}
