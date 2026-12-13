import type { Metadata } from 'next';
import { InstallationPage } from './InstallationPage';

export default function () {
  return <InstallationPage />;
}

export const metadata: Metadata = {
  title: 'Installation',
};
