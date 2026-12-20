import "./globals.css";

export const metadata = { title: "CareerCopilot AI", description: "Data Analyst placement prep roadmap" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
