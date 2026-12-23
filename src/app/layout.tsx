import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { ConfirmProvider } from "@/components/ui/confirm";
import { UndoProvider } from "@/components/ui/undo";
import { UpdateNotice } from "@/components/shell/update-notice";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Novatr Learn", template: "%s · Novatr Learn" },
  description: "Novatr internal training",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The portal theme is set per layout via data-portal on a wrapper; login uses the trainee theme.
  return (
    <html lang="en-IN" data-portal="trainee" className={figtree.variable}>
      <body>
        <ToastProvider>
          <UndoProvider>
            <ConfirmProvider>{children}</ConfirmProvider>
          </UndoProvider>
          <UpdateNotice />
        </ToastProvider>
      </body>
    </html>
  );
}
