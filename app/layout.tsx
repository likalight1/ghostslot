import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostSlot | Pass it on. Get it back.",
  metadataBase: new URL("https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site"),
  openGraph: {title: "GhostSlot | Pass it on. Get it back.",description: "Turn a cancellation into a paid replacement, then return the original customer’s deposit.",images: [{url:"/social-preview.png",width:1200,height:630,alt:"GhostSlot Deposit Rescue: S$80 for the business, S$20 back to the customer"}]},
  twitter: {card:"summary_large_image",title:"GhostSlot | Pass it on. Get it back.",images:["/social-preview.png"]},
  description: "Customers share their cancelled appointment to recover their deposit. GhostSlot links the replacement payment, service completion and original-deposit refund.",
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
