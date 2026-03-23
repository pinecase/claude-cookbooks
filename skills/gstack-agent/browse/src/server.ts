#!/usr/bin/env bun
/**
 * browse daemon server — Persistent Chromium browser for AI agents.
 *
 * Binds to localhost only with bearer token authentication.
 * Uses Playwright for browser control.
 * Elements are referenced via sequential IDs (@e1, @e2, ...) from the accessibility tree.
 */

import { chromium, type Browser, type Page, type Locator } from "playwright";

const PORT = parseInt(process.env.BROWSE_PORT || "0");
const TOKEN = process.env.BROWSE_TOKEN || "";

if (!PORT || !TOKEN) {
  console.error("BROWSE_PORT and BROWSE_TOKEN environment variables required.");
  process.exit(1);
}

let browser: Browser | null = null;
let page: Page | null = null;
let consoleMessages: Array<{ type: string; text: string }> = [];
let networkRequests: Array<{
  url: string;
  method: string;
  status: number | null;
}> = [];
let elementRefs: Map<string, Locator> = new Map();
let nextRef = 1;

async function ensureBrowser(): Promise<Page> {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
  }
  if (!page || page.isClosed()) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    page = await context.newPage();

    // Capture console
    page.on("console", (msg) => {
      consoleMessages.push({ type: msg.type(), text: msg.text() });
      if (consoleMessages.length > 1000) consoleMessages.shift();
    });

    // Capture network
    page.on("response", (response) => {
      networkRequests.push({
        url: response.url(),
        method: response.request().method(),
        status: response.status(),
      });
      if (networkRequests.length > 1000) networkRequests.shift();
    });
  }
  return page;
}

async function refreshElements(p: Page): Promise<void> {
  elementRefs.clear();
  nextRef = 1;

  // Get interactive elements from the page
  const interactiveSelectors = [
    "a[href]",
    "button",
    "input",
    "textarea",
    "select",
    '[role="button"]',
    '[role="link"]',
    '[role="tab"]',
    '[role="menuitem"]',
    "[onclick]",
    '[tabindex]:not([tabindex="-1"])',
  ];

  for (const selector of interactiveSelectors) {
    const elements = p.locator(selector);
    const count = await elements.count();
    for (let i = 0; i < count && nextRef <= 500; i++) {
      const el = elements.nth(i);
      const visible = await el.isVisible().catch(() => false);
      if (visible) {
        const ref = `@e${nextRef++}`;
        elementRefs.set(ref, el);
      }
    }
  }
}

function getLocator(ref: string): Locator {
  const locator = elementRefs.get(ref);
  if (!locator) {
    throw new Error(
      `Element ${ref} not found. Run 'browse elements' to refresh.`
    );
  }
  return locator;
}

type CommandResult = {
  ok: boolean;
  data?: unknown;
  error?: string;
};

async function handleCommand(
  command: string,
  args: string[]
): Promise<CommandResult> {
  const p = await ensureBrowser();

  switch (command) {
    case "goto": {
      let url = args[0];
      if (!url) return { ok: false, error: "URL required" };
      if (!url.startsWith("http")) url = `https://${url}`;
      await p.goto(url, { waitUntil: "domcontentloaded" });
      await refreshElements(p);
      return { ok: true, data: { url: p.url(), title: await p.title() } };
    }

    case "back":
      await p.goBack();
      await refreshElements(p);
      return { ok: true, data: { url: p.url() } };

    case "forward":
      await p.goForward();
      await refreshElements(p);
      return { ok: true, data: { url: p.url() } };

    case "reload":
      await p.reload();
      await refreshElements(p);
      return { ok: true, data: { url: p.url() } };

    case "text": {
      const text = await p.innerText("body");
      return { ok: true, data: text };
    }

    case "html": {
      const html = await p.content();
      return { ok: true, data: html };
    }

    case "title": {
      const title = await p.title();
      return { ok: true, data: title };
    }

    case "url":
      return { ok: true, data: p.url() };

    case "screenshot": {
      const path = args[0] || `screenshot-${Date.now()}.png`;
      const fullPage = args.includes("--full");
      await p.screenshot({ path, fullPage });
      return { ok: true, data: { path } };
    }

    case "click": {
      const locator = getLocator(args[0]);
      await locator.click();
      await refreshElements(p);
      return { ok: true };
    }

    case "type": {
      const locator = getLocator(args[0]);
      const text = args.slice(1).join(" ");
      await locator.fill(text);
      return { ok: true };
    }

    case "select": {
      const locator = getLocator(args[0]);
      await locator.selectOption(args[1]);
      return { ok: true };
    }

    case "hover": {
      const locator = getLocator(args[0]);
      await locator.hover();
      return { ok: true };
    }

    case "focus": {
      const locator = getLocator(args[0]);
      await locator.focus();
      return { ok: true };
    }

    case "press":
      await p.keyboard.press(args[0]);
      return { ok: true };

    case "scroll": {
      const dir = args[0] || "down";
      const amount = parseInt(args[1] || "500");
      const deltaY = dir === "up" ? -amount : amount;
      await p.mouse.wheel(0, deltaY);
      return { ok: true };
    }

    case "elements": {
      await refreshElements(p);
      const elements: Array<{
        ref: string;
        tag: string;
        text: string;
        role: string;
      }> = [];
      for (const [ref, locator] of elementRefs) {
        try {
          const tag = await locator.evaluate((el) => el.tagName.toLowerCase());
          const text = (await locator.textContent())?.trim().slice(0, 80) || "";
          const role =
            (await locator.getAttribute("role")) ||
            (await locator.evaluate((el) => el.tagName.toLowerCase()));
          elements.push({ ref, tag, text, role });
        } catch {
          // Element may have been removed from DOM
        }
      }
      return { ok: true, data: elements };
    }

    case "find": {
      const selector = args[0];
      if (!selector) return { ok: false, error: "Selector required" };
      const found = p.locator(selector);
      const count = await found.count();
      const results: Array<{ index: number; text: string }> = [];
      for (let i = 0; i < Math.min(count, 20); i++) {
        const text =
          (await found.nth(i).textContent())?.trim().slice(0, 80) || "";
        results.push({ index: i, text });
      }
      return { ok: true, data: { count, results } };
    }

    case "aria": {
      const snapshot = await p.accessibility.snapshot();
      return { ok: true, data: snapshot };
    }

    case "wait": {
      const locator = getLocator(args[0]);
      await locator.waitFor({ state: "visible", timeout: 10000 });
      return { ok: true };
    }

    case "wait-gone": {
      const locator = getLocator(args[0]);
      await locator.waitFor({ state: "hidden", timeout: 10000 });
      return { ok: true };
    }

    case "wait-network":
      await p.waitForLoadState("networkidle", { timeout: 10000 });
      return { ok: true };

    case "console":
      return { ok: true, data: consoleMessages.slice(-50) };

    case "network":
      return { ok: true, data: networkRequests.slice(-50) };

    case "cookies": {
      const context = p.context();
      const cookies = await context.cookies();
      return { ok: true, data: cookies };
    }

    default:
      return { ok: false, error: `Unknown command: ${command}` };
  }
}

// HTTP Server
const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  fetch: async (req) => {
    const url = new URL(req.url);

    // Health check (no auth)
    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ status: "ok" }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Auth check
    const auth = req.headers.get("Authorization");
    if (auth !== `Bearer ${TOKEN}`) {
      return new Response("Unauthorized", { status: 401 });
    }

    // Command endpoint
    if (url.pathname === "/command" && req.method === "POST") {
      try {
        const body = (await req.json()) as {
          command: string;
          args?: string[];
        };
        const result = await handleCommand(
          body.command,
          body.args || []
        );
        const status = result.ok ? 200 : 400;
        return new Response(JSON.stringify(result), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return new Response(
          JSON.stringify({ ok: false, error: message }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      }
    }

    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Browse daemon listening on http://127.0.0.1:${PORT}`);

// Graceful shutdown
process.on("SIGTERM", async () => {
  if (browser) await browser.close();
  server.stop();
  process.exit(0);
});

process.on("SIGINT", async () => {
  if (browser) await browser.close();
  server.stop();
  process.exit(0);
});
