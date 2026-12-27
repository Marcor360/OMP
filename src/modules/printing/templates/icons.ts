import { html, type SafeHtml } from '@/src/modules/printing/utils/safe-html';

/** Trazos propios de 24 × 24; toman el color del texto que acompañan. */
const PATHS = {
  calendar: html`<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>`,
  person: html`<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>`,
  people: html`<circle cx="9" cy="9" r="3.5"/><path d="M2.5 19.500c.7-3.5 3.2-5 6.5-5s5.8 1.5 6.5 5M15.5 5.800a3.5 3.5 0 0 1 0 6.400M18 15c1.9.7 3 2.2 3.5 4.5"/>`,
  door: html`<path d="M6 20.500V5a1.5 1.5 0 0 1 1.5-1.500h9A1.5 1.5 0 0 1 18 5v15.500M3.5 20.500h17M14.5 12v1"/>`,
  book: html`<path d="M12 6.500C10 5 7 4.5 3.5 4.500v14c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2v-14C17 4.5 14 5 12 6.500zM12 6.500v14"/>`,
  microphone: html`<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.500a6.5 6.5 0 0 0 13 0M12 18v3"/>`,
  music: html`<circle cx="7" cy="17.500" r="3"/><path d="M10 17.500V5l9-1.500v11.500"/><circle cx="16" cy="15" r="3"/>`,
  speech: html`<path d="M5.500 4.500h13a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2H11l-4.500 4v-4h-1a2 2 0 0 1-2-2V6.500a2 2 0 0 1 2-2zM8 8.500h8M8 12h5"/>`,
  screen: html`<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8.5 20.500h7"/>`,
  sparkle: html`<path d="M10.5 4.500l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2-5.2-1.8 5.2-1.800zM18.5 3.500v4M16.5 5.500h4"/>`,
  chart: html`<rect x="9" y="3.5" width="6" height="5" rx="1.2"/><rect x="3" y="15.5" width="6" height="5" rx="1.2"/><rect x="15" y="15.5" width="6" height="5" rx="1.2"/><path d="M12 8.500V12M6 15.500V12h12v3.5"/>`,
  pin: html`<path d="M12 21c4.5-4.8 6.5-8 6.5-11a6.5 6.5 0 0 0-13 0c0 3 2 6.2 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>`,
} as const;

export type PrintIcon = keyof typeof PATHS;

export const renderIcon = (icon: PrintIcon): SafeHtml =>
  html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${PATHS[icon]}</svg>`;
