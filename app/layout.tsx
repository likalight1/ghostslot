import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostSlot | Refill the slot. Skip the chasing.",
  metadataBase: new URL("https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site"),
  openGraph: {title: "GhostSlot | Refill the slot. Skip the chasing.",description: "Match a cancelled appointment to the waitlist, offer it one customer at a time, and stop when someone pays.",images: [{url:"/social-preview.png",width:1200,height:630,alt:"GhostSlot appointment recovery demo"}]},
  twitter: {card:"summary_large_image",title:"GhostSlot | Refill the slot. Skip the chasing.",images:["/social-preview.png"]},
  description: "GhostSlot matches cancellations to suitable waitlist requests, advances after declined or expired offers, and connects Stripe payment to recovered booking value. Hackathon demo with simulated messaging.",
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
