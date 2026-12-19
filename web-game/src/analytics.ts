/**
 * Google Analytics 4 (the Firebase project's measurement ID), for the acquisition funnel:
 * game loaded → story → run started → run ended → shared / joined the waitlist.
 * No ads features, no personalisation signals, and IP-level location is all GA keeps.
 */
const ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: Gtag;
  }
}

export function initAnalytics() {
  if (!ID || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
  document.head.appendChild(s);
}

export function track(event: string, params: Record<string, string | number | boolean> = {}) {
  window.gtag?.('event', event, params);
}
