// Poppins, as on the parent company's site, served from our own build so deploys never wait on Google Fonts.
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "./globals.css";
import Nav from "./components/Nav";
import Footer from "./components/Footer";
import StaffScreen from "./components/StaffScreen";

export const metadata = {
  title: { default: "TikEventz", template: "%s | TikEventz" },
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
      </body>
    </html>
  );
}
