import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JosTEL — Joseph's Technology Enhanced Learning",
  description:
    "Service booking, attendance, task workflow, and payroll platform for JosTEL faculty, squaddies, co-ordinators, and administrators.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
