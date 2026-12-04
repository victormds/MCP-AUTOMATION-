# Mi Claro – UI Automation

UI tests for the Mi Claro web portal (Dominican Republic), built with Playwright, TypeScript and the Page Object Model.

## Requirements

- Node.js 20 or newer (tested with v26)
- An **authorized** Mi Claro test account (only needed for the successful-login test)

## Setup

```bash
npm install
npx playwright install chromium
```

Copy `.env.example` to `.env` and fill in the credentials:

```env
BASE_URL=https://usuario.claro.com.do
CLARO_USERNAME=your_test_user
CLARO_PASSWORD=your_test_password
```

`.env` is listed in `.gitignore`. Never commit it, and never put credentials in the source code.

## Running the tests

```bash
npx playwright test            # run all tests (headless, Chromium)
npx playwright test --headed   # run with the browser visible
npx playwright test --ui       # Playwright UI mode
npx playwright test --debug    # step through with the Playwright Inspector
npx playwright show-report     # open the HTML report
```

## Test cases

| ID    | Scenario                                                           | Needs credentials |
|-------|--------------------------------------------------------------------|-------------------|
| TC001 | The login page loads (URL, title, logo, heading)                   | No                |
| TC002 | The username field, password field and "Acceder" button are shown | No                |
| TC003 | A valid login opens the Mi Claro home page                         | Yes               |
| TC004 | Validation when the required fields are empty                      | No                |

If `CLARO_USERNAME` or `CLARO_PASSWORD` is empty, TC003 is **skipped**, not failed.

The tests do not get around CAPTCHA, MFA or any other security control. If the account is challenged, TC003 fails and the account has to be set up for automation.

## Project structure

```text
pages/login.page.ts   Login page object (locators and actions)
pages/home.page.ts    Mi Claro home page object
tests/login.spec.ts   Login test cases
playwright.config.ts  Playwright configuration (Chromium, HTML report)
```

## Notes on the application

- The `<label>` elements on the login form are not linked to their inputs, so `getByLabel()` does not work. The fields are found with `getByRole('textbox', { name })`, which uses the placeholder as the accessible name.
- With empty fields, "Acceder" sends no request and shows no text message. Fields that were edited and left empty get a red border (CSS class `wrong-value`). TC004 checks for both behaviours.
- The home page (`miclaro.claro.com.do/#/Pagina-Inicio`) is protected: without a session it redirects to the login page. TC003 confirms a login by reaching that route and staying on it. Once a test account is available, add a visible home-page element to `pages/home.page.ts` and assert on it as well.

## Sensitive data in reports

- When a test fails, a full-page screenshot is attached to the report with the username and password fields **masked**.
- When a page-level assertion such as `expect(page).toHaveURL()` fails, Playwright saves a text snapshot of the whole page that includes the values typed into fields. Once credentials have been typed, wait with `page.waitForURL()` and assert on locators instead.
- Traces and videos are turned off because Playwright traces record the values typed into fields, which would expose the password in the report. If you turn traces on for debugging, do it only on your own machine and never share the resulting report.
