#!/usr/bin/env node
// Generates the admin secrets locally. Nothing is sent anywhere unless you pass --apply.
//
//   node scripts/setup-secrets.mjs           print the values and the commands to run
//   node scripts/setup-secrets.mjs --apply   also upload them with `wrangler secret put`
//   node scripts/setup-secrets.mjs --dev     also write .dev.vars for `wrangler dev`
import { webcrypto, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import readline from "node:readline";

const ITERATIONS = 100_000; // Cloudflare Workers' PBKDF2 maximum

// One readline interface for the whole run; typed passwords are not echoed.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let muted = false;
rl._writeToOutput = (s) => {
  if (!muted || s === "\r\n" || s === "\n") rl.output.write(s);
};

const lines = rl[Symbol.asyncIterator](); // buffers lines, so piped input works too

async function ask(question, hidden = false) {
  muted = false;
  rl.output.write(question);
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  return done ? "" : value;
}

function base32(bytes) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
  return out;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await webcrypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${ITERATIONS}$${salt.toString("base64")}$${Buffer.from(bits).toString("base64")}`;
}

const apply = process.argv.includes("--apply");
const dev = process.argv.includes("--dev");

const pw = await ask("Hasło administratora (min. 14 znaków): ", true);
if (pw.length < 14) {
  console.error("Hasło jest za krótkie — użyj co najmniej 14 znaków (najlepiej menedżer haseł).");
  process.exit(1);
}
if ((await ask("Powtórz hasło: ", true)) !== pw) {
  console.error("Hasła się różnią.");
  process.exit(1);
}

const secrets = {
  ADMIN_PASSWORD_HASH: await hashPassword(pw),
  APP_SECRET: randomBytes(48).toString("base64url"),
};

const totp = (await ask("Włączyć logowanie dwuetapowe 2FA (TOTP)? [T/n]: ")).trim().toLowerCase();
if (totp !== "n" && totp !== "nie") {
  secrets.ADMIN_TOTP_SECRET = base32(randomBytes(20));
}
rl.close();

console.log("\n=== Wygenerowane sekrety (nie commituj ich!) ===\n");
for (const [k, v] of Object.entries(secrets)) console.log(`${k}=${v}`);

if (secrets.ADMIN_TOTP_SECRET) {
  const uri = `otpauth://totp/KosixOS:admin?secret=${secrets.ADMIN_TOTP_SECRET}&issuer=KosixOS&algorithm=SHA1&digits=6&period=30`;
  console.log("\nDodaj konto 2FA w aplikacji (Aegis, Google Authenticator, Bitwarden...):");
  console.log(`  klucz:  ${secrets.ADMIN_TOTP_SECRET}`);
  console.log(`  albo URI (np. do generatora QR offline): ${uri}`);
}

console.log("\nUWAGA: zmiana APP_SECRET później unieważni zaszyfrowane e-maile, bany i blokadę podwójnych głosów.");

if (dev) {
  // `$` must be escaped, otherwise wrangler expands "$100000" in the hash as a variable.
  const line = ([k, v]) => `${k}="${v.replace(/\$/g, "\\$")}"`;
  writeFileSync(".dev.vars", Object.entries(secrets).map(line).join("\n") + "\n", { mode: 0o600 });
  console.log("\nZapisano .dev.vars (dla `wrangler dev`, plik jest w .gitignore).");
}

if (apply) {
  for (const [k, v] of Object.entries(secrets)) {
    console.log(`\n> wrangler secret put ${k}`);
    const r = spawnSync("npx", ["wrangler", "secret", "put", k], { input: v, stdio: ["pipe", "inherit", "inherit"] });
    if (r.status !== 0) {
      console.error(`Nie udało się ustawić ${k}.`);
      process.exit(1);
    }
  }
  console.log("\nGotowe — sekrety są w Cloudflare.");
} else {
  console.log("\nAby wgrać je do Cloudflare uruchom ten skrypt z --apply albo ręcznie:");
  for (const k of Object.keys(secrets)) console.log(`  npx wrangler secret put ${k}`);
}
