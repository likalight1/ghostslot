import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostSlot | Recover cancelled bookings",
  description: "Turn cancelled appointments into paid replacement bookings. Follow customer matching, payment and recovered revenue in the GhostSlot business demo.",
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
