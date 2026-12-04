# Mi Claro – UI Automation

UI tests for the Mi Claro web portal (Dominican Republic), built with Playwright, TypeScript and the Page Object Model.

## Requirements

- Node.js 20 or newer (tested with v26)
- An **authorized** Mi Claro test account, and access to the phone that receives its SMS codes

## Setup

```bash
npm install
npx playwright install chromium
```

Copy `.env.example` to `.env` and fill it in:

```env
BASE_URL=https://usuario.claro.com.do
CLARO_USERNAME=your_test_user
CLARO_PASSWORD=your_test_password
CLARO_PHONE=8091234567   # line that receives the device-validation SMS
```

`.env` is listed in `.gitignore`. Never commit it, and never put credentials in the source code.

## First login: device validation (SMS)

On a browser it does not trust yet, Mi Claro asks for device validation after login:

1. Choose the service type (the tests choose **Móvil**).
2. Choose the line that receives an SMS code (the one in `CLARO_PHONE`).
3. Type the SMS code.

The tests never read or bypass the SMS code: a person types it once.

```bash
npm run auth
```

This opens a visible browser, logs in, sends the SMS and waits up to 5 minutes for you to type the code. Then it saves the session in `playwright/.auth/user.json` (ignored by git).

That file also keeps the trusted-device id (`mcp-claro_device_id` in localStorage). On later runs the setup step reuses the session, and if it has expired it logs in again **without** an SMS. Delete the file, or let Mi Claro forget the device, and you have to run `npm run auth` again.

## Running the tests

```bash
npx playwright test            # all tests (headless, Chromium)
npx playwright test --headed   # with the browser visible
npx playwright test --ui       # Playwright UI mode
npx playwright show-report     # open the HTML report
```

### Projects

| Project         | Files                          | Session                                                          |
|-----------------|--------------------------------|------------------------------------------------------------------|
| `setup`         | `tests/auth.setup.ts`          | Logs in (and does device validation if needed), saves the session |
| `login`         | `tests/login.spec.ts`          | None: starts on the login page                                   |
| `authenticated` | `tests/dashboard/*.spec.ts`, `tests/logout.spec.ts` | Saved session; runs after `setup`            |

## Test cases

### Login

| ID        | Scenario                                                                | Needs credentials |
|-----------|-------------------------------------------------------------------------|-------------------|
| LOGIN-001 | The login page loads (URL, title, logo, heading)                        | No                |
| LOGIN-002 | The username field, password field and "Acceder" button are shown      | No                |
| LOGIN-003 | A valid login opens Mi Claro (home page or device validation page)      | Yes               |
| LOGIN-004 | Validation when the required fields are empty                           | No                |
| LOGIN-005 | "Cerrar sesión" ends the session; the home page then redirects to login | Yes               |

If `CLARO_USERNAME` or `CLARO_PASSWORD` is empty, the tests that need them are **skipped**, not failed.

LOGIN-005 logs in with a session of its own (keeping only the trusted-device id), so logging out does not end the session the other tests use.

### Main menu (TC-001 to TC-104)

104 cases in ten sections, one file each under `tests/dashboard/` (section 10 is the side menu). They only look and navigate: nothing is bought, paid or changed on the account. The services, numbers and balances are read from the app's API at run time, and each case runs on every service it applies to.

See [docs/menu-principal.md](docs/menu-principal.md) for the case list, the expected result of each, the defects found and what is still pending. **These cases have not been run yet**: the backend was partly down when they were written.

Cases that do not apply to the account's data, or that are blocked, are skipped with the reason in the report (annotations "No aplica", "Bloqueado", "Defecto", "Simulado", "Observación").

## Project structure

```text
pages/login.page.ts                       Login page object
pages/device-validation.page.ts           Device validation (service type, SMS line)
pages/home.page.ts                        Main menu page object (header, services, usage, billing)
pages/side-menu.component.ts              Side menu: options, Consultas submenu, destinations table
fixtures/mi-claro.ts                      Fixtures: services from the API, API data, console errors
tests/auth.setup.ts                       Login + device validation, saves the session
tests/login.spec.ts                       Login page tests (no session)
tests/logout.spec.ts                      Logout test (own session)
tests/dashboard/01-...10-*.spec.ts        Main menu, sections 1 to 10
tests/dashboard/helpers.ts                Shared checks (per-tab loops, balance consistency)
utils/auth.ts                             Path of the saved session file
utils/format.ts                           Number, unit, money and date formats
utils/services.ts                         Service model built from the API
utils/results.ts                          "No aplica" / "Bloqueado" / defect annotations
docs/menu-principal.md                    Main menu cases: status, defects, pending work
playwright.config.ts                      Projects: setup, login, authenticated
```

## Notes on the application

- The `<label>` elements on the login form are not linked to their inputs, so `getByLabel()` does not work. The fields are found with `getByRole('textbox', { name })`, which uses the placeholder as the accessible name.
- With empty fields, "Acceder" sends no request and shows no text message. Fields that were edited and left empty get a red border (CSS class `wrong-value`). TC004 checks for both behaviours.
- On the device validation page the radio buttons have no accessible name, so options are clicked by their text. Phone numbers are shown masked: `8099131515` → `(**9) 913-1***`.
- On the home page the active Internet/Cambiazo tab has the CSS class `active`; `aria-selected` only appears after the first click.
- The user dropdown (Perfil, Mis Tarjetas, Cerrar sesión) opens on hover over the user name. The icon next to it is covered by the tab bar, so hover the name.
- The side menu links are always in the DOM, off screen until the menu opens: check them with `toBeInViewport()`, not `toBeVisible()`.
- Going to the same `#/` route with `page.goto()` does not reload the app, so an open modal stays open. Use a new page if a test needs a clean state.

## Sensitive data in reports

- `playwright/.auth/user.json` holds a live session. Do not share it.
- When a login test fails, a full-page screenshot is attached to the report with the username and password fields **masked**.
- When a page-level assertion such as `expect(page).toHaveURL()` fails, Playwright saves a text snapshot of the whole page that includes the values typed into fields. Once credentials have been typed, wait with `page.waitForURL()` and assert on locators instead.
- Traces and videos are turned off because Playwright traces record the values typed into fields, which would expose the password in the report. If you turn traces on for debugging, do it only on your own machine and never share the resulting report.
- Reports of the authenticated tests show account data (name, lines, plan). Share them only with people who may see that account.
