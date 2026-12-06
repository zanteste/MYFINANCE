import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'MYFINANCE', description: 'Il tuo centro di controllo finanziario personale' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="it"><body>{children}</body></html>; }
