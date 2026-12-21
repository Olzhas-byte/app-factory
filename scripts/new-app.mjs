#!/usr/bin/env node
// Scaffolds a standalone app project from templates/app.
// Usage: node scripts/new-app.mjs <Name> [--display "Display Name"] [--bundle-id com.example.name]
//                                        [--out <dir>] [--local-kit <path to this repository>]
// Without --out the project is created next to this repository, in ../<Name>.
// --local-kit makes the app use FactoryKit from a folder instead of a pinned release (CI uses it).
import { cpSync, existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const name = args[0];

function option(flag) {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!name || !/^[A-Z][A-Za-z0-9]*$/.test(name)) {
  fail("Name must be PascalCase letters and digits, for example: ExpenseVoice");
}

const config = JSON.parse(readFileSync(join(root, "factory.config.json"), "utf8"));
const displayName = option("--display") ?? name;
const bundleId = option("--bundle-id") ?? `${config.bundlePrefix}.${name.toLowerCase()}`;
const target = resolve(option("--out") ?? join(root, "..", name));
const localKit = option("--local-kit");

if (!/^[A-Za-z0-9.-]+$/.test(bundleId)) {
  fail(`Bundle id may contain only letters, digits, dots and hyphens: ${bundleId}`);
}
if (existsSync(target)) {
  fail(`Already exists: ${target}`);
}

cpSync(join(root, "templates", "app"), target, { recursive: true });

const textExtensions = new Set([".swift", ".yml", ".yaml", ".md", ".json", ".plist", ".strings"]);
const replacements = [
  ["__APP_NAME__", name],
  ["__DISPLAY_NAME__", displayName],
  ["__BUNDLE_ID__", bundleId],
  ["__FACTORY_REPO__", config.factoryRepo],
  ["__KIT_VERSION__", config.kitVersion],
];

function substitute(text) {
  return replacements.reduce((result, [from, to]) => result.split(from).join(to), text);
}

function walk(directory) {
  for (const entry of readdirSync(directory)) {
    let path = join(directory, entry);
    const renamed = substitute(entry);
    if (renamed !== entry) {
      renameSync(path, join(directory, renamed));
      path = join(directory, renamed);
    }
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (textExtensions.has(extname(path))) {
      writeFileSync(path, substitute(readFileSync(path, "utf8")));
    }
  }
}

walk(target);

if (localKit) {
  const projectPath = join(target, "project.yml");
  const project = readFileSync(projectPath, "utf8");
  const pinned = /    url: .*\n    exactVersion: .*\n/;
  if (!pinned.test(project)) {
    fail("project.yml has no pinned FactoryKit entry to replace");
  }
  const kitPath = resolve(localKit).split("\\").join("/");
  writeFileSync(projectPath, project.replace(pinned, `    path: ${kitPath}\n`));
}

console.log(`Created ${target}`);
console.log(`Bundle id: ${bundleId}`);
console.log(localKit ? `FactoryKit: local ${resolve(localKit)}` : `FactoryKit: ${config.kitVersion}`);
