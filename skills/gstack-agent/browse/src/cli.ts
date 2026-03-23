#!/usr/bin/env bun
/**
 * browse CLI — Headless browser automation for AI agents.
 *
 * Architecture:
 *   - Persistent Chromium daemon (long-lived process)
 *   - HTTP server on localhost with bearer token auth
 *   - CLI sends commands to the daemon
 *   - Sub-100ms command latency
 *
 * Usage:
 *   browse start          Start the daemon
 *   browse stop           Stop the daemon
 *   browse status         Check daemon status
 *   browse goto <url>     Navigate to URL
 *   browse click <ref>    Click element by ref (@e1, @e2, ...)
 *   browse type <ref> <text>  Type into element
 *   browse screenshot [path]  Take screenshot
 *   browse elements       List interactive elements
 *   browse text           Get page text
 *   browse console        Get console messages
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { join } from "path";
import { spawn } from "child_process";

const STATE_DIR = join(
  process.env.HOME || "~",
  ".gstack-agent",
  "state"
);
const STATE_FILE = join(STATE_DIR, "browse-daemon.json");

interface DaemonState {
  pid: number;
  port: number;
  token: string;
}

function readState(): DaemonState | null {
  try {
    if (!existsSync(STATE_FILE)) return null;
    return JSON.parse(readFileSync(STATE_FILE, "utf-8"));
  } catch {
    return null;
  }
}

function writeState(state: DaemonState): void {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function generateToken(): string {
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let token = "";
  for (let i = 0; i < 32; i++) {
    token += chars[Math.floor(Math.random() * chars.length)];
  }
  return token;
}

function randomPort(): number {
  return 10000 + Math.floor(Math.random() * 50000);
}

async function sendCommand(
  state: DaemonState,
  command: string,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  const res = await fetch(`http://127.0.0.1:${state.port}/command`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${state.token}`,
    },
    body: JSON.stringify({ command, ...args }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Daemon error (${res.status}): ${text}`);
  }
  return res.json();
}

async function startDaemon(): Promise<void> {
  const existing = readState();
  if (existing) {
    try {
      process.kill(existing.pid, 0);
      console.log(
        `Daemon already running (pid: ${existing.pid}, port: ${existing.port})`
      );
      return;
    } catch {
      // Process not running, clean up
    }
  }

  const port = randomPort();
  const token = generateToken();

  const serverPath = join(import.meta.dir, "server.ts");
  const child = spawn("bun", ["run", serverPath], {
    env: {
      ...process.env,
      BROWSE_PORT: String(port),
      BROWSE_TOKEN: token,
    },
    detached: true,
    stdio: "ignore",
  });

  child.unref();

  writeState({ pid: child.pid!, port, token });

  // Wait for server to be ready
  for (let i = 0; i < 30; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/health`);
      console.log(`Daemon started (pid: ${child.pid}, port: ${port})`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  console.error("Daemon failed to start within 6 seconds.");
  process.exit(1);
}

async function stopDaemon(): Promise<void> {
  const state = readState();
  if (!state) {
    console.log("No daemon running.");
    return;
  }
  try {
    process.kill(state.pid, "SIGTERM");
    console.log(`Daemon stopped (pid: ${state.pid})`);
  } catch {
    console.log("Daemon was not running.");
  }
  try {
    const { unlinkSync } = await import("fs");
    unlinkSync(STATE_FILE);
  } catch {}
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "help") {
    console.log(`Usage: browse <command> [args]

Commands:
  start                  Start the browser daemon
  stop                   Stop the browser daemon
  status                 Check daemon status
  restart                Restart the daemon
  goto <url>             Navigate to URL
  back                   Go back
  forward                Go forward
  reload                 Reload page
  text                   Get visible text
  html                   Get page HTML
  title                  Get page title
  url                    Get current URL
  screenshot [path]      Take screenshot
  click <ref>            Click element
  type <ref> <text>      Type into element
  select <ref> <value>   Select dropdown option
  hover <ref>            Hover element
  focus <ref>            Focus element
  press <key>            Press key
  scroll <dir> [amount]  Scroll page
  elements               List interactive elements
  find <selector>        Find by CSS selector
  aria                   Get accessibility tree
  wait <ref>             Wait for element
  wait-gone <ref>        Wait for element to disappear
  wait-network           Wait for network idle
  console                Get console messages
  network                Get network requests
  cookies                Get cookies`);
    return;
  }

  // Commands that don't need the daemon
  if (command === "start") return startDaemon();
  if (command === "stop") return stopDaemon();
  if (command === "restart") {
    await stopDaemon();
    return startDaemon();
  }

  // All other commands need the daemon
  const state = readState();
  if (!state) {
    console.error("Daemon not running. Start it with: browse start");
    process.exit(1);
  }

  try {
    const result = await sendCommand(state, command, {
      args: args.slice(1),
    });
    if (typeof result === "string") {
      console.log(result);
    } else {
      console.log(JSON.stringify(result, null, 2));
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error: ${message}`);
    process.exit(1);
  }
}

main();
