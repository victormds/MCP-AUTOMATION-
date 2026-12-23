import { expect, type Locator, type Page } from '@playwright/test';
import { CLAROBOT_URL, PAGE_LOAD_TIMEOUT } from '../utils/env';

/**
 * ClaroBot: the Aivo chat of the public Claro site (no login).
 *
 * Route: the "Ayuda" button at the bottom of the page (#cChatEv-1__ayuda) opens
 * a menu with "WhatsApp" (a wa.me link) and "Web - Obtén Asistencia en línea"
 * (#telcel-chatbot-inicia-sesion), which opens the chat.
 *
 * The chat is usually drawn in the page itself (.aivochat-container), but it
 * can also come inside an iframe: open() looks for it in the page first and
 * then in every frame, and every locator of this class works in either case.
 *
 * Inside the chat:
 *   - bot messages: .aivochat-message; the user's: .aivochat-message.aivochat-message-client
 *   - menu options: [role=list] > [role=listitem] > a[role=button]
 *   - text box: textarea "Escribe tu consulta"
 *   - header: maximize, minimize (.aivochat-header-minimize) and close (.aivochat-header-close)
 *
 * Every message sent here is a real conversation with the production bot:
 * the tests never choose options that hand the chat to a human agent.
 */
export class ClaroBotPage {
  static readonly url = CLAROBOT_URL;
  static readonly MAIN_MENU = ['Productos y Servicios', 'Muévete a Claro', 'Ofertas y Promociones', 'Mis Servicios', 'Tienda en Línea', 'Ayuda', 'Tutorial Uso ClaroBot'];
  /** Longest wait for an answer of the bot. */
  static readonly ANSWER_TIMEOUT = 20_000;
  /** Bubble the bot shows while it prepares an answer (it reads "Experando respuesta", sic). */
  static readonly WAITING = /^\s*e[sx]perando respuesta\W*$/;

  readonly page: Page;
  readonly helpButton: Locator;
  readonly whatsappOption: Locator;
  readonly webOption: Locator;
  /** The chat window, in the page or in its iframe (set by open()). */
  root!: Locator;

  constructor(page: Page) {
    this.page = page;
    this.helpButton = page.locator('#cChatEv-1__ayuda');
    this.whatsappOption = page.locator('#cChatEv-1_whatsapp');
    this.webOption = page.locator('#telcel-chatbot-inicia-sesion');
  }

  async goto(): Promise<void> {
    // Ads and analytics of the public site make it slow and do not touch the bot: not loaded.
    await this.page.route(/doubleclick|googletagmanager|google-analytics|googleads|analytics\.(google|tiktok|twitter)|connect\.facebook|clarity\.ms|ads-twitter|\bt\.co\/|bing\.com|qualtrics/, (r) => r.abort());
    await this.page.goto(ClaroBotPage.url, { waitUntil: 'domcontentloaded' });
    await expect(this.helpButton, 'the "Ayuda" button of the page').toBeVisible({ timeout: PAGE_LOAD_TIMEOUT });
  }

  /** Ayuda → Web → the chat. Returns how long the chat took to be ready (ms). */
  async open(): Promise<number> {
    const t0 = Date.now();
    // If the page has not finished loading the Aivo script, the click on "Web"
    // does nothing: click it again (as a person would), up to 4 times.
    let chat: Locator | null = null;
    for (let attempt = 1; attempt <= 4 && !chat; attempt++) {
      if (!(await this.webOption.isVisible().catch(() => false))) await this.helpButton.click();
      await expect(this.webOption, 'Ayuda menu: "Web" option').toBeVisible();
      await this.webOption.click();
      chat = await this.findChat(attempt < 4 ? 8_000 : PAGE_LOAD_TIMEOUT).catch(() => null);
    }
    if (!chat) throw new Error('The ClaroBot chat did not open (neither in the page nor in an iframe).');
    this.root = chat;
    await expect(this.textBox, 'the chat text box').toBeVisible();
    await expect(this.botMessages.first(), 'the greeting of the bot').toBeVisible({ timeout: ClaroBotPage.ANSWER_TIMEOUT });
    return Date.now() - t0;
  }

  /** The chat window: in the page, or else in whichever iframe holds it. */
  private async findChat(timeout: number): Promise<Locator> {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      for (const frame of this.page.frames()) {
        const chat = frame.locator('.aivochat-container').filter({ has: frame.locator('textarea') }).first();
        if (await chat.locator('textarea').isVisible().catch(() => false)) return chat;
      }
      await this.page.waitForTimeout(500);
    }
    throw new Error('The ClaroBot chat did not open (neither in the page nor in an iframe).');
  }

  get title(): Locator {
    return this.root.locator('.aivochat-header-title');
  }
  get textBox(): Locator {
    return this.root.locator('textarea');
  }
  get botMessages(): Locator {
    return this.root.locator('.aivochat-message:not(.aivochat-message-client)');
  }
  get userMessages(): Locator {
    return this.root.locator('.aivochat-message-client');
  }
  get maximizeButton(): Locator {
    return this.root.locator('.aivochat-header-maximize');
  }
  get minimizeButton(): Locator {
    return this.root.locator('.aivochat-header-minimize');
  }
  get closeButton(): Locator {
    return this.root.locator('.aivochat-header-close');
  }
  /** "Aceptar" of the chat's own confirmation window (shown when closing). */
  get confirmButton(): Locator {
    return this.root.locator('.aivochat-alert-modal-close');
  }

  /** Options of the last menu the bot showed. */
  lastOptions(): Locator {
    return this.root.locator('[role=list]').last().locator('a[role=button]');
  }
  async lastOptionTexts(): Promise<string[]> {
    return (await this.lastOptions().allInnerTexts()).map((t) => t.trim());
  }

  /** Text of the bot messages that came after the last message of the user. */
  async answer(): Promise<string> {
    return this.root.evaluate((root, waiting) => {
      const all = [...root.querySelectorAll('.aivochat-message')];
      const lastUser = all.map((m) => m.classList.contains('aivochat-message-client')).lastIndexOf(true);
      return all.slice(lastUser + 1).map((m) => (m as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).filter((t) => t && !new RegExp(waiting, 'i').test(t)).join(' ');
    }, ClaroBotPage.WAITING.source);
  }

  /** Waits for the bot to answer the user message number `n` (1 = first). Returns the wait (ms). */
  private async waitForAnswer(n: number): Promise<number> {
    const t0 = Date.now();
    await expect(this.userMessages, 'the message appears in the chat').toHaveCount(n, { timeout: 10_000 });
    await expect
      .poll(async () => (await this.answer()).length, { message: 'the bot answers', timeout: ClaroBotPage.ANSWER_TIMEOUT })
      .toBeGreaterThan(0);
    const ms = Date.now() - t0;
    await this.page.waitForTimeout(1500); // an answer can come in several bubbles
    return ms;
  }

  /** Clicks an option of the last menu. Returns how long the bot took to answer (ms). */
  async choose(option: string): Promise<number> {
    const n = (await this.userMessages.count()) + 1;
    await this.lastOptions().filter({ hasText: new RegExp(`^\\s*${option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i') }).click();
    return this.waitForAnswer(n);
  }

  /** Writes a query in the text box and sends it. Returns how long the bot took to answer (ms). */
  async ask(text: string): Promise<number> {
    const n = (await this.userMessages.count()) + 1;
    await this.textBox.fill(text);
    await this.textBox.press('Enter');
    return this.waitForAnswer(n);
  }
}
