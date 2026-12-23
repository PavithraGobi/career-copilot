import AuthGate from "@/components/AuthGate";
import "./globals.css";

export const metadata = { title: "CareerCopilot AI", description: "Data Analyst placement prep roadmap" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased"><AuthGate>{children}</AuthGate></body>
    </html>
  );
}
