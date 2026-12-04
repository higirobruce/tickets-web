// Poppins, as on the parent company's site, served from our own build so deploys never wait on Google Fonts.
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "./globals.css";
import Nav from "./components/Nav";
import Footer from "./components/Footer";
import StaffScreen from "./components/StaffScreen";

// Set only when the staging copy is built, so nobody sells or scans on the wrong site.
const staging = process.env.NEXT_PUBLIC_SITE_ENV === "staging";

export const metadata = {
  title: staging ? { default: "STAGING | TikEventz", template: "STAGING | %s | TikEventz" } : { default: "TikEventz", template: "%s | TikEventz" },
  description: "Tickets for concerts and events. Pay by mobile money, get your ticket by SMS, show the QR code at the gate.",
  openGraph: { siteName: "TikEventz", type: "website" },
};

export const viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <Nav />
        <div className="flex-1 flex flex-col">{children}</div>
        <Footer />
        <StaffScreen />
        {staging && (
          <div className="pointer-events-none fixed bottom-3 left-3 z-50 rounded-full bg-gold px-4 py-1.5 text-xs font-semibold text-night shadow-lg print:hidden">
            STAGING: test site, tickets are not valid
          </div>
        )}
      </body>
    </html>
  );
}
