// Functional modules of the test catalog.
//
// Every automated case is placed in a module AUTOMATICALLY, from the file it
// lives in and its title path ("describe › test"). Nothing is registered by
// hand: a new case in an existing file joins that file's module; a case in a
// mixed file (side menu flows, service screens...) joins the module whose
// keywords its title has; a case in a brand-new file that no rule knows goes
// to a module named after its section ("Other · <section>").
//
// Rules are checked in order; the first match wins.
//   file:  regular expression on the spec path, relative to tests/ (with "/")
//   text:  regular expression on "describe › ... › title"

export const MODULES = [
  { id: 'login', name: 'Login & authentication', icon: 'lock', description: 'Login page, SSO security and negative cases, real-account login and logout' },
  { id: 'registration', name: 'Registration', icon: 'user-plus', description: 'New account from "Regístrate": document, email, profile, service validation (registration API simulated, fictitious data)' },
  { id: 'main-menu', name: 'Main menu', icon: 'home', description: 'Home page after login: services, plan details, navigation and stability' },
  { id: 'balances', name: 'Usage & balances', icon: 'activity', description: 'Internet, minutes, SMS and Cambiazo usage cards' },
  { id: 'billing', name: 'Billing & Consultas', icon: 'receipt', description: 'Bill card, invoices, payment history and outgoing calls' },
  { id: 'payments', name: 'Payments & cards', icon: 'card', description: 'Pagos, saved cards, card registration (test cards only), simulated bills' },
  { id: 'recharges', name: 'Recharges', icon: 'bolt', description: 'Recargas: limits, amounts, numbers and payment method (nothing bought)' },
  { id: 'faults', name: 'Fault reports (Averías)', icon: 'wrench', description: 'Fault report wizard up to the summary, never confirmed' },
  { id: 'roaming', name: 'Roaming', icon: 'plane', description: 'Roaming lines, settings (read only), countries and help' },
  { id: 'buy-internet', name: 'Buy Internet', icon: 'cart', description: 'Package types and packages, nothing bought' },
  { id: 'third-party', name: 'Third-party services', icon: 'users', description: 'Third-party lines, their menu and the add form (nothing added)' },
  { id: 'side-menu', name: 'Side menu', icon: 'menu', description: 'Side menu navigation, Consultas submenu, keyboard use' },
  { id: 'account', name: 'Account & devices', icon: 'user', description: 'Profile, Mis Tarjetas and the trusted device / session' },
  { id: 'security', name: 'Security & session', icon: 'shield', description: 'Session protection, cookies, headers, injection, access without session' },
  { id: 'mobile', name: 'Mobile view', icon: 'phone', description: 'The app at 390 × 844 with touch' },
  { id: 'quality', name: 'Quality, performance & accessibility', icon: 'gauge', description: 'Load times, assets, API contracts, WCAG 2.1 AA' },
  { id: 'simulated', name: 'Simulated scenarios (mocks)', icon: 'flask', description: 'Backend data and failures simulated in the browser' },
  { id: 'browsers', name: 'Other browsers', icon: 'globe', description: 'Firefox and WebKit smoke' },
  { id: 'clarobot', name: 'ClaroBot', icon: 'chat', description: 'Aivo chat of the public Claro site (Ayuda → Web): channels, menus, queries and the chat window' },
];

const RULES = [
  { module: 'clarobot', file: /^clarobot\// },
  { module: 'registration', file: /^register\.spec\.ts$/ },
  { module: 'login', file: /^(login|login-real|sso|sso-real|logout)\.spec\.ts$/ },
  { module: 'browsers', file: /^cross-browser\// },
  { module: 'simulated', file: /^mocked\/(11|23)-/ },
  { module: 'payments', file: /^mocked\/28-/ },
  { module: 'mobile', file: /^dashboard\/18-/ },
  { module: 'mobile', file: /^dashboard\/30-/, text: /(^| › )Mobile view( › |$)/ },
  { module: 'security', file: /^dashboard\/(17|26)-/ },
  { module: 'security', file: /^dashboard\/30-/, text: /Without a session/ },
  { module: 'quality', file: /^dashboard\/(19|21|24|25)-/ },
  { module: 'main-menu', file: /^dashboard\/(01|02|03|09)-/ },
  { module: 'balances', file: /^dashboard\/(04|05|06|07)-/ },
  { module: 'billing', file: /^dashboard\/(08|15)-/ },
  { module: 'payments', file: /^dashboard\/(13|27)-/ },
  { module: 'recharges', file: /^dashboard\/14-/ },
  { module: 'account', file: /^dashboard\/12-/ },
  { module: 'side-menu', file: /^dashboard\/10-/ },
  // Mixed files (side menu flows): first by the block (describe) the case is in...
  { module: 'faults', file: /^dashboard\/(29|30)-/, text: /(^| › )Aver[ií]as/ },
  { module: 'billing', file: /^dashboard\/(29|30)-/, text: /(^| › )(Consultas|Facturas|Llamadas salientes)/ },
  { module: 'payments', file: /^dashboard\/(29|30)-/, text: /(^| › )Pagos/ },
  { module: 'recharges', file: /^dashboard\/(29|30)-/, text: /(^| › )Recargas/ },
  { module: 'roaming', file: /^dashboard\/(29|30)-/, text: /(^| › )Roaming/ },
  { module: 'third-party', file: /^dashboard\/(29|30)-/, text: /(^| › )Servicios de tercero/ },
  // ...then by what the case is about.
  { module: 'faults', file: /^dashboard\/(16|20|29|30)-/, text: /aver[ií]a|fault/i },
  { module: 'roaming', file: /^dashboard\/(16|20|29|30)-/, text: /roaming/i },
  { module: 'buy-internet', file: /^dashboard\/(16|20|29|30)-/, text: /comprar internet|internet packages/i },
  { module: 'third-party', file: /^dashboard\/(16|20|29|30)-/, text: /tercero|third-party/i },
  { module: 'side-menu', file: /^dashboard\/(16|20|29|30)-/ },
];

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Module of a case: { id, name, icon, description }. `icon` is the name of a line icon of the board (qa-board/public/js/icons.mjs). `file` is relative to
 * tests/ ("dashboard/29-side-menu-flows.spec.ts"), `path` is the describe
 * titles and the case title.
 */
export function moduleOf(file, path) {
  const f = file.replace(/\\/g, '/');
  const text = path.join(' › ');
  for (const r of RULES) {
    if (r.file.test(f) && (!r.text || r.text.test(text))) return MODULES.find((m) => m.id === r.module);
  }
  const section = path.length > 1 ? path[0] : f.replace(/\.spec\.ts$/, '');
  return { id: `other-${slug(section)}`, name: `Other · ${section}`, icon: 'folder', description: 'Cases of a file no module rule knows yet (qa-board/lib/modules.mjs)' };
}
