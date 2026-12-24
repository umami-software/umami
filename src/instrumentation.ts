import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { getAppSecret } from './lib/app-secret';

export async function register() {
  // Deployment secrets are required at runtime, not while building the image.
  if (process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD) {
    getAppSecret();
  }

  // Create the websites listed in WEBSITES_CONFIG once, when the server starts.
  if (
    process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD &&
    process.env.NEXT_RUNTIME === 'nodejs' &&
    process.env.WEBSITES_CONFIG
  ) {
    const { provisionWebsitesFromFile } = await import('./lib/websites-config');

    await provisionWebsitesFromFile(process.env.WEBSITES_CONFIG);
  }
}
