import type { Metadata } from 'next';
import CronLauncher from '@/components/dashboard/CronLauncher';

// Pages d'administration : jamais indexées (06/12/2026)
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <CronLauncher floating />
    </>
  );
}
