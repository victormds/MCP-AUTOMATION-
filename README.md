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
BASE_URL=https://usuario.claro.com.do   # login portal (SSO)
APP_URL=https://miclaro.claro.com.do    # Mi Claro app (optional, this is the default)
CLARO_USERNAME=your_test_user
CLARO_PASSWORD=your_test_password
CLARO_PHONE=8091234567   # line that receives the device-validation SMS
PAGE_LOAD_TIMEOUT=45000  # optional: longest wait for a page to load, in ms (default 45000)
```

`.env` is listed in `.gitignore`. Never commit it, and never put credentials in the source code. For another environment, add `.env.<name>` (e.g. `.env.qa`, also ignored) and run with `QA_ENV=<name>`, or pick it in the QA board.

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

### Traceability matrix (Excel)

`npm run matrix` writes `reports/traceability-matrix.xlsx`:
- **Matrix:** every automated case (taken from Playwright's own list, so none is missing) with its area, section, file, groups, type (real data or simulated), last result and date, linked defects, notes, and an **Open ↗** link to its evidence in the QA board.
- **Defects:** severity, summary, cases, and whether each one reproduced.
- **Summary:** totals by last result, group and area.

Results come from the archived runs (`reports/runs/`); a case that never ran shows "Not run yet". Phone numbers in the notes are masked to their last 4 digits. The evidence links need the board running (`npm run board`).

### Cards and payments with fictitious data (TC-205 to TC-220)

`tests/dashboard/27-card-form.spec.ts` checks the card registration form with the card networks' **test numbers** (`fixtures/payment-guard.ts`: `TEST_CARDS`) and a made-up document; `tests/mocked/28-payments-simulated.spec.ts` replaces the cards and bills the payments API returns with **fictitious** ones (`fixtures/mocks.ts`: `fakeCards`, `fakeBills`, built on the real format). "Agregar tarjeta", "Pagar" and "Comprar recarga" are never pressed, and `guardPayments()` answers in the browser any request that would send something to the payments API or the payments portal, so nothing reaches the server; every case checks nothing was sent.

### Side menu flows (TC-221 to TC-244)

`tests/dashboard/29-side-menu-flows.spec.ts` uses each side-menu option the way a customer would, step by step:

- **Averías:** the whole fault report wizard (`pages/services.page.ts`: `FaultWizard`). It covers:
  - the service step, with own and third-party lines; Claro tv and Internet not available;
  - the six fault types, each with its technician-visit warning and RD$1,180.00 charge;
  - answering "No";
  - the optional services and the voicemail problems;
  - contact-number validations: required, invalid, digits only, 1 to 3 numbers, add and remove;
  - the summary and the back links;
  - the third-party number.
- **Consultas:** Solicitudes, Equipos en reparación, and the outgoing-calls query of every billing period.
- **Comprar Internet:** every package type, without buying.

**The fault report is never created:** "Confirmar" is never pressed, and `guardFaults()` answers in the browser any request that would send something to the outage or order APIs. Every case checks that nothing was sent. Contact numbers are made up (809-555-01xx).

### More side menu flows (TC-245 to TC-296)

`tests/dashboard/30-side-menu-more.spec.ts` covers what section 29 did not reach:
- **Averías:** every optional service, the third-party line of the account, and the rules for contact numbers.
- **Llamadas salientes:** the prepaid calendar (no future dates, three months back at most, end date not before the start date), a date-range query, and clearing the number.
- **Facturas:** a download button for every invoice, and PDFs of every service.
- **Pagos:** the tabs, «Cambiar», and «Pagar» disabled when nothing is selected.
- **Recargas:** the list of own lines (known defect D-15), «Seleccionar», and the number needed to buy.
- **Roaming:** the help panel, the prepaid line's options, clearing the line, and the restart notice.
- **Servicios de tercero:** the line menu (⋮) and the add form's document rules.
- **Every menu screen** opened without a session goes to the login.
- **Keyboard use** of the side menu.
- **Mobile view:** every option.

Nothing is confirmed, paid, bought, deleted or added. `guardSends()` (in `fixtures/payment-guard.ts`) answers in the browser any request other than GET to the Mi Claro APIs or the payments portal.

### Stability (no flaky tests)

- **No fixed pauses.** Tests wait for what they need: an element, a URL, an API answer, `networkidle` or `expect.poll` on a condition, never `waitForTimeout`. Page loads and clicks wait at most `PAGE_LOAD_TIMEOUT` and go on as soon as the page is ready.
- **Stable locators.** Elements are found by role, label, visible text or id (page objects in `pages/`), never by position or long CSS paths.
- **One login.** The `setup` project logs in once and saves the session (`playwright/.auth/user.json`); every other test starts from it. Only the login cases themselves log in again (LOGIN-003, LOGIN-005, LOGIN-021, LOGIN-022), with the correct password.
- **SMS code window.** If the saved session no longer works and Mi Claro asks for device validation, `setup` sends the code to `CLARO_PHONE`. Then:
  - A window opens on top of the others ("Mi Claro - validación del dispositivo"). Type the code from the SMS and press **Continuar**.
  - The code is typed into the page and the run goes on.
  - A wrong code opens the window again, up to 3 times.
  - **Cancelar**, or 5 minutes without an answer, stops the run.

  The window only appears when the login does not get straight in. The code is never printed or written to a report. To go through the validation on purpose (for example, to renew the trusted device), run `npm run login:fresh`. The window is in `utils/sms-code-prompt.ts`: Windows Forms on Windows, osascript on macOS, zenity on Linux.
- `npm run check:stability` fails if a fixed pause, a positional locator or a `test.only` is added.
- `npm run test:flaky` runs a group 10 times in a row without retries and lists the cases that pass in some runs and fail in others (`reports/flaky.md`). Options: `-- --group critical`, `-- --times 5`.

### Evidence in the report

`npx playwright show-report` opens the HTML report. Every test shows its steps and a screenshot of the end screen, also when it passes. A failed test also has its **trace** (steps, DOM snapshots, network), its **video**, and its **console errors** and **network errors** (HTTP 4xx/5xx and requests with no answer) as attachments. The QA board links to this report.

### The password never appears

- Screenshots **cover the username and password fields** (`fixtures/evidence.ts`); in videos the characters of those fields are hidden.
- The credentials are typed without Playwright's `fill()`, whose step title would show the value (`pages/login.page.ts`).
- Where the real password is typed (setup, `login-real.spec.ts`, `logout.spec.ts`, `sso-real.spec.ts`) there is no trace and no video, since traces record typed values.
- `npm run check:secrets` reads every report (`playwright-report/`, `test-results/`, `reports/`), including traces and the data inside the HTML report, and fails if the password appears in any form (as typed, URL-encoded, JSON-escaped, base64). It prints only where, never the value. Run it before sharing a report.

### QA board: test management

```bash
npm run board        # then open http://127.0.0.1:4321
```

A local control center (`qa-board/`, Node only, no extra dependency) to organise, run and follow every automated case without the terminal. Five tabs:

- **Test catalog:** every case grouped by functional module (Login, Registration, Main menu, Usage & balances, Billing, Payments, Recharges, Fault reports, Roaming, Side menu, Security, Mobile view, Quality...). The list comes from Playwright itself (`playwright test --list`), so **a new case shows up on its own**; the module is chosen from the file and describe by the rules in `qa-board/lib/modules.mjs` (a file no rule knows gets its own "Other" module). Each module opens to show its cases with tags, project, last result, history dots, average time, the **screenshot** of its last run (camera button) and its report. Search and filters (last result, unstable, never run, tag, project). Run **one case** (▶), **a whole module**, or **tick cases and modules** and run the selection (`--test-list` with exactly those cases); a selection can be **saved as a suite**.
- **Execution:** the run live: progress bar, executed / to go, Passed, Failed, Known defect, Running, Pending and Skipped counters (click one to filter), elapsed time and time left, each case with its status and first error line, the Playwright log, **Stop**. At the end: **Open report**, **View results**, **PDF**, **Excel**, **Run again** and **Rerun failed**, and for each case the **screenshot** of its end screen and a **Steps & trace ↗** link (steps, and for failures trace, video, console and network errors). A run started from the terminal shows up here too (read only).
- **Suites:** the built-in ones follow the tags (Smoke, Critical, Post Producción, Full Regression); your own suites (create, edit, duplicate, delete) hold whole modules (new cases of the module join on their own), tags and single cases, and are kept in `qa-board/suites.json` (only module ids, tags and case keys: no code). "Critical Business Flows" comes as an example.
- **Results:** the dashboard of any archived run: KPIs, alerts (unexpected failures, known defects that no longer reproduce), last run of each suite, results by type and by module, trend over time, comparison of two runs, least stable and slowest cases, known defects, and the cases as a **table** (with a screenshot per case) or a **screenshot gallery**, with filters and the Playwright report embedded.

**Screenshots:** every case already attaches the screen it ended on (`fixtures/evidence.ts`, login fields covered); the board reads them from each run's archived HTML report (`qa-board/lib/screenshots.mjs`), so older runs have them too. A click opens the viewer: big image, previous / next case (← →), the other screenshots of the case (e.g. the screen at the failure and the one of the retry) and its steps, trace and video.
- **History:** every archived run with its name, environment, result, pass rate, duration and password check of its report; **View**, **Report ↗**, **PDF**, **Excel**, **Rerun failed** and **Run again**.

**Export to PDF and Excel:** every run (Results, History, and Execution when a run ends) downloads as
- **PDF** (`qa-report-<run>.pdf`, A4 landscape): run data, KPIs, results bar, results by module, unexpected failures with their evidence link, known defects, every case with its result, time, notes and error, and the **screenshots** (two per row, with the case, module and result);
- **Excel** (`qa-report-<run>.xlsx`): sheets *Summary* (run data, totals by result and by module), *Cases* (with filters, coloured results, an **Open ↗** link to each case's evidence and an **Image ↗** link to its screenshot), *Defects* and *Screenshots* (the image of each case, embedded).

In Results, the selector next to the buttons chooses the screenshots: every case (default), only the cases that did not pass, or none (`?shots=all|issues|none`).

Both are built on this machine with what the project already has (`exceljs`, and Playwright's Chromium to print the PDF), and phone numbers in the text are masked to their last 4 digits. The screenshots show the app as the test account sees it (its name and line numbers): only the login fields are covered, so choose "Without screenshots" before sending a file outside the team. The evidence links need the board running.

**Look:** Claro colours (red and white) and the Claro logo (`qa-board/public/brand/claro-logo.png`) in the board, the PDF (header and footer of every page) and the Excel (Summary sheet, red headers). Result colours stay green / orange / red / purple so a result is never confused with the brand red.

**Environments:** the selector at the top chooses where the runs go. The **Environments** button next to it opens a window to **add, edit and delete** them: name, Mi Claro address, login (SSO) address, the **user and password** the runs log in with, and the phone for device validation. Each one is a `.env` file of the project (`.env` is Production, the others `.env.<id>`, all ignored by git), so they can also be edited by hand. A run in another environment gets `QA_ENV=<id>`, which loads only that file and keeps its own saved session (`playwright/.auth/user-<id>.json`). From the terminal: `QA_ENV=qa npm run test:smoke`. The password is written to the file and **never sent back** to the page: the list only shows whether one is set. Saving a new user, password or address discards the saved session of that environment.

**Lockout protection:** the SSO locks a user after 3 failed logins. If it answers "El usuario y/o la contraseña son incorrectos" to the credentials of an environment, the setup writes `playwright/.auth/rejected[-<id>].txt` and stops; while that mark exists the credentials are not typed again (not even by the automatic retry), the board shows "Password rejected" and refuses runs there. Correcting the password in the board deletes the mark.

**Teams notice:** when a run ends with a success rate of **80 % or more**, a card "✅ Pruebas realizadas satisfactoriamente" is posted to a Microsoft Teams channel: environment, run, date, duration, success rate, failed cases (and how many by known defects), not applicable / blocked and the defects seen. Below the threshold nothing is sent. Success rate = cases passed (first try, on retry, or a known defect that no longer reproduces) ÷ cases executed (not applicable, blocked and skipped cases do not count); failures by known defects count as not passed. Setup: in the Teams channel, **Workflows → "Post to a channel when a webhook request is received"**, and put the URL it gives in the `.env` file of the environment as `TEAMS_WEBHOOK_URL` (never in git: whoever has it can post to the channel). Optional: `TEAMS_MIN_PASS_RATE` (default 80) and `TEAMS_MIN_CASES` (default 10, so a single case run from the board does not post). `npm run teams:test` posts a test card; `node scripts/notify-teams.mjs --dry-run` prints the card of the last run without sending it. A problem posting the notice is only logged; it never fails the run.

Every run (from the board or the terminal) is archived in `reports/runs/<date>-<label>/` with its full HTML report, its data and, for selections, the list of cases it ran (to run it again); the last 20 are kept (`QA_KEEP_RUNS`). The summary reporter writes the live status of each case in `reports/progress.json` and runs `check:secrets` on each archived report.

Safety: it only listens on 127.0.0.1 and answers only its own host; requests that change something must be JSON from the board's own page. No command is built from what the browser sends: a run is a list of cases taken from the catalog, or one of the known tags, in one of the `.env` environments. One run at a time (every case uses the same test account). `reports/` holds account data and stays out of git.

### Test groups (tags)

Every case carries tags (Playwright tags), set in one place: [utils/tags.ts](utils/tags.ts).

| Tag | Group | Cases | Run |
|---|---|---|---|
| `@regression` | Full Regression: every case | 324 | `npm run test:regression` |
| `@critical` | Critical Test: login and session, service data and usage, bill, payments, recharges, main Consultas, session security | 103 | `npm run test:critical` |
| `@smoke` | Smoke Test: the app is up, the login works, the main menu and its data appear (about 1 minute) | 13 | `npm run test:smoke` |
| `@postprod` | Post Producción: after a release, the smoke cases plus every screen loading, basic security, files and load times; no mocks | 57 | `npm run test:postprod` |

A case can be in several groups. The setup step carries every tag, so each group logs in first. To move a case to another group, edit its id in `utils/tags.ts`. `reports/summary.md` shows the tags of each case and the count per tag.

### Projects

| Project         | Files                          | Session                                                          |
|-----------------|--------------------------------|------------------------------------------------------------------|
| `setup`         | `tests/auth.setup.ts`          | Logs in (and does device validation if needed), saves the session |
| `login`         | `tests/login.spec.ts`, `sso.spec.ts`, `register.spec.ts` | None: starts on the login page                                   |
| `authenticated` | `tests/dashboard/*.spec.ts`, `tests/logout.spec.ts` | Saved session; runs after `setup`            |
| `mocked`        | `tests/mocked/*.spec.ts`       | Saved session; API responses partly mocked; runs after `setup` |
| `firefox`, `webkit` | `tests/cross-browser/*.spec.ts` | Saved session; smoke test in Firefox and WebKit (Safari engine). Firefox on Windows needs the Microsoft Visual C++ Redistributable |

## Test cases

### Login

| ID        | Scenario                                                                | Needs credentials |
|-----------|-------------------------------------------------------------------------|-------------------|
| LOGIN-001 | The login page loads (URL, title, logo, heading)                        | No                |
| LOGIN-002 | The username field, password field and "Acceder" button are shown      | No                |
| LOGIN-003 | A valid login opens Mi Claro (home page or device validation page)      | Yes               |
| LOGIN-004 | Validation when the required fields are empty                           | No                |
| LOGIN-005 | "Cerrar sesión" ends the session; Back and the home page then lead to login | Yes            |
| LOGIN-006 | Wrong credentials (a made-up user) show an error and stay on login       | No                |
| LOGIN-007 | The password can be shown and hidden                                     | No                |
| LOGIN-008 | "Olvidé mi usuario/contraseña" opens account recovery                    | No                |
| LOGIN-009 | "Regístrate" opens registration                                          | No                |
| LOGIN-010 to LOGIN-028 | SSO security and negative cases (`tests/sso.spec.ts`): security headers, HTTPS only, credentials in the POST body, no session on failure, user enumeration (D-16), blank / injection / script / very long usernames, Enter submits, unknown clientId, open redirect, session reuse after logout (D-17), recovery and registration field validation | Only LOGIN-021 and LOGIN-022 |

**Account safety:** the SSO locks a user after 3 failed logins. Every negative case uses a made-up user; the real account is only used with its correct password. The recovery form is validated but never sent.

If `CLARO_USERNAME` or `CLARO_PASSWORD` is empty, the tests that need them are **skipped**, not failed.

LOGIN-005 logs in with a session of its own (keeping only the trusted-device id), so logging out does not end the session the other tests use.

### Registration

Its own module. New account from "Regístrate" on the login page (`tests/register.spec.ts`), step by step, with the registration API simulated.

| ID      | Scenario | Needs credentials |
|---------|----------|-------------------|
| REG-001 | Full registration with a mobile line: document → email code → profile → SMS code → "Registro exitoso" (D-25) | No |
| REG-002 | Several kinds of service: the "Servicios" step and validation by the last bill | No |
| REG-003 | A document already registered offers to recover the access | No |
| REG-004 | An invalid document is rejected | No |
| REG-005 | A passport without Claro services is offered to buy one | No |
| REG-006 | A wrong email code is rejected; the right one lets you go on | No |
| REG-007 | Profile: the real username and password rules, password mismatch | No |
| REG-008 | A wrong SMS code is rejected ("te quedan 2 intentos") and no account is created | No |
| REG-009 | If the account cannot be created the user is told to start again | No |

**Registration without registering:** `fixtures/register-mock.ts` answers every registration API in the browser and the data is fictitious (made-up cédula, `example.com` email, reserved 809-555-01xx number). The pages and the username/password rules are the real ones, but no account is created and no SMS or email is sent. reCAPTCHA is replaced by a stub, because nothing reaches the server. Any other request to the SSO services is blocked and fails the test.

### Main menu and app screens (TC-001 to TC-104, TC-115 to TC-156)

161 cases in twenty sections, one file each under `tests/dashboard/`: main menu (1-9), side menu (10), account (12), payments (13), recharges (14), Consultas in detail (15), service screens (16), security and session (17), mobile view (18), quality (19), more screens (20) passive API contracts (21), assets and performance (24) and accessibility with axe-core (25). Section 22 (TC-172, TC-173) is a cross-browser smoke test; section 23 (`tests/mocked/23-resilience.spec.ts`, TC-174 to TC-187) simulates backend failures, slowness and lost connection. They only look and navigate: nothing is bought, paid or changed on the account. The services, numbers and balances are read from the app's API at run time, and each case runs on every service it applies to.

See [docs/menu-principal.md](docs/menu-principal.md) for the case list, the expected result of each, the defects found and what is still pending, and [docs/defectos.md](docs/defectos.md) for the defect reports (ticket format) for the Mi Claro team.

Cases that do not apply to the account's data, or that are blocked, are skipped with the reason in the report (annotations "Not applicable", "Blocked", "Defect", "Simulated", "Observation").

### Simulated scenarios (TC-105 to TC-114)

`tests/mocked/` covers what the test account cannot provide today: a pending or overdue bill, used-up minutes and SMS, Internet available, a service not eligible for Cambiazo, and the plan details that D-02 blocks. Each mock ([fixtures/mocks.ts](fixtures/mocks.ts)) takes the **real** API response and changes only the fields the scenario needs, so the format is always the current one. They check how the page shows the data, not the backend; the real-data cases stay as they are. Each title names the case it stands in for.

TC-112 is a diagnostic: with `packets/summation` answering instead of its real 500 (D-01), D-02, D-07, D-08 and D-09 no longer reproduce. Its notes say which ones, run after run.

```bash
npx playwright test --project=mocked
```

### Known defects and results summary

Known defects are listed in [utils/defects.ts](utils/defects.ts). A case that fails every time because of one of them calls `expectedFailure('D-xx')` and is marked as expected to fail, so:

- a run with only known defects is green, and any other failure stands out;
- when the app fixes the defect, the case fails with "Expected to fail, but passed". Then set `reproducible: false` for that defect (or remove it) and update the docs.

Defects that depend on the account data or on the backend at the time of the run only add a note (`defect('D-xx')`).

Every run writes `reports/summary.md` (ignored by git): totals by result (passed, failed, failing by a known defect, defect no longer reproduces, not applicable, blocked, not run), the defects seen with their cases, and one row per case with its notes and, for failures, the first line of the error.

Long walks through every menu screen (TC-099 to TC-104) record a failing screen and go on with the next one, so a run reports every broken screen and not only the first.

Page loads and clicks wait at most `PAGE_LOAD_TIMEOUT` (45 s by default, set it in `.env` when the backend is slow). It is a maximum, not a fixed pause: a test goes on as soon as the page is ready. The walks through every screen have 5 minutes.

When an authenticated test fails, its screenshot and trace are kept in `test-results/` and shown in the HTML report (`npx playwright show-trace <trace.zip>` opens a trace).

## Project structure

```text
pages/login.page.ts                       Login page object
pages/device-validation.page.ts           Device validation (service type, SMS line)
pages/home.page.ts                        Main menu page object (header, services, usage, billing)
pages/side-menu.component.ts              Side menu: options, Consultas submenu, destinations table
fixtures/mi-claro.ts                      Fixtures: services from the API, API data, console errors
tests/auth.setup.ts                       Login + device validation, saves the session
tests/login.spec.ts                       Login page tests (no session)
tests/login-real.spec.ts                  LOGIN-003 with the real account (no trace, no video)
tests/sso-real.spec.ts                    LOGIN-021, LOGIN-022 with the real account (no trace, no video)
tests/register.spec.ts                    REG-001..009: registration step by step (simulated API)
pages/register.page.ts                    Registration steps: document, email, profile, validation
fixtures/register-mock.ts                 Simulated registration API, fictitious data, blocks the rest
fixtures/evidence.ts                      Masked screenshots, console and network errors on failure
scripts/check-secrets.mjs                 npm run check:secrets: the password appears in no report
scripts/notify-teams.mjs                  Teams notice "Pruebas realizadas satisfactoriamente" at >= 80 % success
scripts/flaky-check.mjs                   npm run test:flaky: a group 10 times in a row, lists flaky cases
scripts/check-stability.mjs               npm run check:stability: no fixed pauses or positional locators
scripts/build-matrix.mjs                  npm run matrix: traceability matrix in Excel (reports/)
fixtures/payment-guard.ts                 Answers locally any request that would send something to payments; test card numbers
tests/sso.spec.ts                         SSO security and negative cases (made-up user)
pages/sso.page.ts                         SSO recovery / registration document form
tests/logout.spec.ts                      Logout test (own session)
tests/dashboard/01-...19-*.spec.ts        Main menu, side menu and app screens, sections 1 to 19
tests/dashboard/helpers.ts                Shared checks (per-tab loops, balance consistency)
tests/mocked/11-simulated-scenarios.spec.ts  Simulated scenarios TC-105 to TC-114
fixtures/mocks.ts                         API mocks: patch the real response, scenario builders
utils/auth.ts                             Path of the saved session file
utils/format.ts                           Number, unit, money and date formats
utils/services.ts                         Service model built from the API
utils/results.ts                          "Not applicable" / "Blocked" / defect annotations, expected failures
utils/defects.ts                          Known defects (D-01...) and whether each reproduces every time
utils/env.ts                              BASE_URL / APP_URL / PAGE_LOAD_TIMEOUT from .env (or .env.<QA_ENV>)
reporters/summary-reporter.ts             Writes reports/summary.md after each run and the live progress
qa-board/server.mjs                       QA board: API, runs, evidence (npm run board)
qa-board/lib/                             Catalog (playwright --list), modules, suites, environments, screenshots, PDF/Excel export
qa-board/public/                          QA board page (plain ES modules)
qa-board/suites.json                      Custom suites (modules, tags, case keys)
pages/portal.page.ts                      SSO portal that sometimes appears after login ("Mi Claro" link)
pages/account.page.ts, payments.page.ts, recharge.page.ts, history.page.ts, services.page.ts, screen.ts
                                          Page objects of the other app screens
docs/menu-principal.md                    Main menu cases: status, defects, pending work
playwright.config.ts                      Projects: setup, login, authenticated, mocked
```

## Language

All code is in English: names, comments, test titles, assertion messages, annotations and the run summary. The only Spanish in the code is the app's own text that the tests click or check (button names, labels, messages, page titles, month names), because Mi Claro is in Spanish and changing it would break the tests. Where a Spanish UI text appears in a message or title, it is quoted, sometimes with an English gloss: `"¡Tu servicio está al día!" (up to date)`.

## Notes on the application

- The `<label>` elements on the login form are not linked to their inputs, so `getByLabel()` does not work. The fields are found with `getByRole('textbox', { name })`, which uses the placeholder as the accessible name.
- With empty fields, "Acceder" sends no request and shows no text message. Fields that were edited and left empty get a red border (CSS class `wrong-value`). TC004 checks for both behaviours.
- On the device validation page the radio buttons have no accessible name, so options are clicked by their text. Phone numbers are shown masked: `8095550101` → `(**9) 555-0***`.
- On the home page the active Internet/Cambiazo tab has the CSS class `active`; `aria-selected` only appears after the first click.
- The user dropdown (Perfil, Mis Tarjetas, Cerrar sesión) opens on hover over the user name. The icon next to it is covered by the tab bar, so hover the name.
- The side menu links are always in the DOM, off screen until the menu opens: check them with `toBeInViewport()`, not `toBeVisible()`.
- Going to the same `#/` route with `page.goto()` does not reload the app, so an open modal stays open. Use a new page if a test needs a clean state.

## Sensitive data in reports

- `playwright/.auth/user.json` holds a live session. Do not share it.
- When a login test fails, a full-page screenshot is attached to the report with the username and password fields **masked**.
- When a page-level assertion such as `expect(page).toHaveURL()` fails, Playwright saves a text snapshot of the whole page that includes the values typed into fields. Once credentials have been typed, wait with `page.waitForURL()` and assert on locators instead.
- Playwright traces record the values typed into fields, so they are off wherever the password is typed: the `setup` and `login` projects and LOGIN-005. The other authenticated tests keep a trace and a screenshot only when they fail. Those traces hold the session cookies and account data: they stay in `test-results/` and `playwright-report/` (ignored by git); do not share them. Videos are off.
- `reports/summary.md` shows the account's lines and names in its notes. Share it only with people who may see that account.
- Reports of the authenticated tests show account data (name, lines, plan). Share them only with people who may see that account.
