import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SettingsProvider } from "@/providers/settings-provider";
import { I18nProvider } from "@/providers/i18n-provider";
import { CommandPaletteProvider } from "@/providers/command-palette-provider";
import { MotionProvider } from "@/providers/motion-provider";
import { ToastProvider } from "@/providers/toast-provider";
import { SessionProvider } from "@/providers/session-provider";
import { AppShell } from "@/components/layout/app-shell";
import { TrayBridge } from "@/components/layout/tray-bridge";
import { GlobalLoader } from "@/components/layout/global-loader";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FlowLedger",
  description: "Time tracking and productivity for developers",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <MotionProvider>
          <I18nProvider>
            <SettingsProvider>
              <ToastProvider>
                <SessionProvider>
                  <CommandPaletteProvider>
                    <GlobalLoader />
                    <TrayBridge />
                    <AppShell>{children}</AppShell>
                  </CommandPaletteProvider>
                </SessionProvider>
              </ToastProvider>
            </SettingsProvider>
          </I18nProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
