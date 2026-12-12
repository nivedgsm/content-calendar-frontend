'use client';

import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';

function excludeCalendarShares<Event extends { url: string }>(event: Event): Event | null {
  const { pathname } = new URL(event.url, window.location.origin);
  return pathname.startsWith('/share/') ? null : event;
}

export default function VercelObservability() {
  return (
    <>
      <SpeedInsights beforeSend={excludeCalendarShares} />
      <Analytics beforeSend={excludeCalendarShares} />
    </>
  );
}
