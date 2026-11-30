import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Davinci competentiedatabase",
  description: "Vaardigheden, ervaring en beschikbaarheid van Davinci-collega's",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" className={cn("font-sans", geist.variable)}>
      <body className="bg-muted/30 min-h-screen">
        <header className="bg-background border-b">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
            <Link href="/profielen" className="font-semibold">
              Competentiedatabase
            </Link>
            <Link href="/profielen" className="text-muted-foreground hover:text-foreground text-sm">
              Profielen
            </Link>
            <Link href="/zoeken" className="text-muted-foreground hover:text-foreground text-sm">
              Zoeken
            </Link>
            <span className="text-muted-foreground ml-auto text-xs">Sandbox · fictieve data</span>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <Toaster />
      </body>
    </html>
  );
}
