import './globals.css';
import type { Metadata } from 'next';
import { Red_Hat_Display } from 'next/font/google';
import VercelObservability from '@/components/vercel-observability';

const redHatDisplay = Red_Hat_Display({ subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: 'GSM Client Management Portal',
  description: 'The GSM client management portal by Global Studio Media.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={redHatDisplay.className}>
        {children}
        <VercelObservability />
      </body>
    </html>
  );
}
