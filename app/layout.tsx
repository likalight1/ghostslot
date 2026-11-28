import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostSlot | Recover cancelled bookings",
  description: "Fill cancelled slots from your WhatsApp waitlist. Share one slot link, let a customer pay to claim it, and track recovered revenue.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
