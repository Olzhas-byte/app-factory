#!/usr/bin/env node
// App Store Connect helper for a machine without a Mac. No dependencies besides openssl and gh.
// Private files live outside any repository, in ~/.app-factory:
//   asc.json   {"keyId": "...", "issuerId": "...", "keyFile": "AuthKey_XXXX.p8"}
//   dist.key, dist.p12, dist.password, team.txt   (written by `cert`)
//
//   node scripts/asc.mjs check                    list apps the key can see
//   node scripts/asc.mjs bundle <id> <name>       register a bundle id (no-op if it exists)
//   node scripts/asc.mjs cert                     create the distribution certificate once
//   node scripts/asc.mjs secrets                  push everything to the factory repo as secrets
import { execFileSync } from "node:child_process";
import { createPrivateKey, randomBytes, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const home = join(homedir(), ".app-factory");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const factory = JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8"));

function fail(message) {
  console.error(message);
  process.exit(1);
}

function loadConfig() {
  const path = join(home, "asc.json");
  if (!existsSync(path)) fail(`Missing ${path}`);
  const config = JSON.parse(readFileSync(path, "utf8"));
  config.key = readFileSync(join(home, config.keyFile), "utf8");
  return config;
}

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function token(config) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "ES256", kid: config.keyId, typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iss: config.issuerId, iat: now, exp: now + 600, aud: "appstoreconnect-v1" }));
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key: createPrivateKey(config.key),
    dsaEncoding: "ieee-p1363",
  });
  return `${header}.${payload}.${signature.toString("base64url")}`;
}

async function api(config, method, path, body) {
  const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token(config)}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) fail(`${method} ${path} -> ${response.status}\n${text}`);
  return text ? JSON.parse(text) : {};
}

function openssl(args) {
  return execFileSync("openssl", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

const commands = {
  async check() {
    const config = loadConfig();
    const apps = await api(config, "GET", "/v1/apps?limit=50&fields[apps]=name,bundleId");
    console.log(`Key works. Apps: ${apps.data.length}`);
    for (const app of apps.data) console.log(`  ${app.attributes.bundleId}  ${app.attributes.name}`);
  },

  async bundle(identifier, name) {
    if (!identifier || !name) fail("Usage: bundle <identifier> <name>");
    const config = loadConfig();
    const found = await api(config, "GET", `/v1/bundleIds?filter[identifier]=${encodeURIComponent(identifier)}`);
    if (found.data.some((item) => item.attributes.identifier === identifier)) {
      console.log(`Bundle id already registered: ${identifier}`);
      return;
    }
    await api(config, "POST", "/v1/bundleIds", {
      data: { type: "bundleIds", attributes: { identifier, name, platform: "IOS" } },
    });
    console.log(`Registered bundle id: ${identifier}`);
  },

  async cert() {
    const p12 = join(home, "dist.p12");
    if (existsSync(p12)) fail(`Certificate already exists: ${p12}. Apple limits how many can be created; reuse it.`);
    const config = loadConfig();
    const key = join(home, "dist.key");
    const csr = join(home, "dist.csr");
    const cer = join(home, "dist.cer");
    const pem = join(home, "dist.pem");

    openssl(["req", "-new", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", csr, "-subj", "/CN=App Factory Distribution"]);
    const created = await api(config, "POST", "/v1/certificates", {
      data: { type: "certificates", attributes: { certificateType: "DISTRIBUTION", csrContent: readFileSync(csr, "utf8") } },
    });
    writeFileSync(cer, Buffer.from(created.data.attributes.certificateContent, "base64"));
    openssl(["x509", "-inform", "DER", "-in", cer, "-out", pem]);

    const password = randomBytes(18).toString("base64url");
    // 3DES + SHA1 is what the macOS keychain can import; OpenSSL 3 defaults are not.
    openssl([
      "pkcs12", "-export", "-inkey", key, "-in", pem, "-out", p12, "-passout", `pass:${password}`,
      "-keypbe", "PBE-SHA1-3DES", "-certpbe", "PBE-SHA1-3DES", "-macalg", "sha1",
    ]);
    writeFileSync(join(home, "dist.password"), password);

    const subject = openssl(["x509", "-in", pem, "-noout", "-subject"]);
    const team = /OU\s*=\s*([A-Z0-9]{10})/.exec(subject)?.[1];
    if (!team) fail(`Could not read the team id from: ${subject}`);
    writeFileSync(join(home, "team.txt"), team);
    console.log(`Distribution certificate created: ${created.data.attributes.name}, expires ${created.data.attributes.expirationDate}`);
  },

  async secrets() {
    const config = loadConfig();
    const values = {
      ASC_KEY_ID: config.keyId,
      ASC_ISSUER_ID: config.issuerId,
      ASC_KEY_CONTENT: Buffer.from(config.key).toString("base64"),
      APPLE_TEAM_ID: readFileSync(join(home, "team.txt"), "utf8").trim(),
      DIST_CERT_P12: readFileSync(join(home, "dist.p12")).toString("base64"),
      DIST_CERT_PASSWORD: readFileSync(join(home, "dist.password"), "utf8").trim(),
    };
    for (const [name, value] of Object.entries(values)) {
      execFileSync("gh", ["secret", "set", name, "-R", factory.factoryRepo], { input: value, stdio: ["pipe", "inherit", "inherit"] });
    }
    console.log(`Set ${Object.keys(values).length} secrets on ${factory.factoryRepo}`);
  },
};

const [command, ...rest] = process.argv.slice(2);
if (!commands[command]) fail(`Commands: ${Object.keys(commands).join(", ")}`);
await commands[command](...rest);
