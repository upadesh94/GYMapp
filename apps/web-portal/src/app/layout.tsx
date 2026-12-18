import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PULSE by GymApp — Smart Fitness, Access & Operations Portal',
  description:
    'Multi-tenant fitness operations, AI coaching telemetry, class scheduling, POS turnstile check-in, and contactless member portal.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0B0B0F] text-[#F5F6FA] antialiased selection:bg-[#FF416C]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
