import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Video CRM',
  description: 'Video CRM web application',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
