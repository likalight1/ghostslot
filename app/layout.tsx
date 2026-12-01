import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostSlot | Cancelled appointment. Recovered revenue.",
  metadataBase: new URL("https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site"),
  openGraph: {title: "GhostSlot | Cancelled appointment. Recovered revenue.",description: "Match a cancelled appointment to the waitlist, offer it one customer at a time, and stop when someone pays.",images: [{url:"/social-preview.png",width:1200,height:630,alt:"GhostSlot appointment recovery demo"}]},
  twitter: {card:"summary_large_image",title:"GhostSlot | Cancelled appointment. Recovered revenue.",images:["/social-preview.png"]},
  description: "For appointment businesses: GhostSlot offers cancelled slots to your waitlist one customer at a time, takes payment through Stripe test Checkout, and shows recovered revenue. Try the guided demo.",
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
