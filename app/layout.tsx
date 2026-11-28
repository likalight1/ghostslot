import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostSlot | Cancelled. Not lost.",
  metadataBase: new URL("https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site"),
  openGraph: {title: "GhostSlot | Cancelled. Not lost.",description: "Turn a cancelled S$80 appointment into a paid replacement through your WhatsApp waitlist.",images: [{url:"/social-preview.png",width:1200,height:630,alt:"GhostSlot: one empty hour, S$80 on the line"}]},
  twitter: {card:"summary_large_image",title:"GhostSlot | Cancelled. Not lost.",images:["/social-preview.png"]},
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
