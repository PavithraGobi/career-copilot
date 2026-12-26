import AuthGate from "@/components/AuthGate";
import "./globals.css";

export const metadata = { title: "CareerCopilot AI", description: "Career readiness and placement prep for students" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased"><AuthGate>{children}</AuthGate></body>
    </html>
  );
}
