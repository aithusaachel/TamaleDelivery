import type { Metadata } from 'next';
import './globals.css';
import { Toasts } from '@/components/ui';

export const metadata: Metadata = {
  title: { default: 'Dispatch · Tamale Delivery', template: '%s · Tamale Delivery' },
  description: 'Dispatch and operations console for Tamale Delivery.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GH">
      <body><Toasts>{children}</Toasts></body>
    </html>
  );
}
