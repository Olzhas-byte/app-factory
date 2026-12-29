#!/usr/bin/env node
// App Store Connect helper for a machine without a Mac. No dependencies besides openssl and gh.
// Private files live outside any repository, in ~/.app-factory:
//   asc.json   {"keyId": "...", "issuerId": "...", "keyFile": "AuthKey_XXXX.p8"}
//   dist.key, dist.p12, dist.password, team.txt   (written by `cert`)
//
//   node scripts/asc.mjs check                    list apps the key can see
//   node scripts/asc.mjs bundle <id> <name>       register a bundle id (no-op if it exists)
//   node scripts/asc.mjs cert                     create the distribution certificate once
//   node scripts/asc.mjs testers <id> [owner]     internal TestFlight group with the whole team, or only the account holder
//   node scripts/asc.mjs builds <id>              uploaded builds and their state
//   node scripts/asc.mjs state <id>               versions and reviews in the App Store, only reads
//   node scripts/asc.mjs secrets                  push everything to the factory repo as secrets
import { execFileSync } from "node:child_process";
import { createHash, createPrivateKey, randomBytes, sign } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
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
  // On CI the key comes from the secrets of this repository.
  if (process.env.ASC_KEY_CONTENT) {
    const key = Buffer.from(process.env.ASC_KEY_CONTENT, "base64").toString("utf8");
    return { keyId: process.env.ASC_KEY_ID, issuerId: process.env.ASC_ISSUER_ID, key };
  }
  const path = join(home, "asc.json");
  if (!existsSync(path)) fail(`Missing ${path}`);
  const config = JSON.parse(readFileSync(path, "utf8"));
  config.key = readFileSync(join(home, config.keyFile), "utf8");
  return config;
}

// The logs of this repository are public: names and addresses must not show up there, not even in an error.
function hide(...values) {
  if (!process.env.GITHUB_ACTIONS) return;
  for (const value of values.filter(Boolean)) {
    console.log(`::add-mask::${value}`);
    console.log(`::add-mask::${encodeURIComponent(value)}`);
  }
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

  // Creates the internal TestFlight group for an app and adds every team member to it.
  async testers(identifier, who) {
    if (!identifier) fail("Usage: testers <bundle id> [owner]");
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);

    const groups = await api(config, "GET", `/v1/apps/${app.id}/betaGroups?limit=50`);
    let group = groups.data.find((item) => item.attributes.isInternalGroup);
    if (!group) {
      const created = await api(config, "POST", "/v1/betaGroups", {
        data: {
          type: "betaGroups",
          attributes: { name: "Team", isInternalGroup: true, hasAccessToAllBuilds: true },
          relationships: { app: { data: { type: "apps", id: app.id } } },
        },
      });
      group = created.data;
      console.log("Created internal group: Team");
    }

    // Apple takes nobody into the group of an app until its first build has been processed.
    for (let minute = 0; ; minute += 1) {
      const builds = await api(config, "GET", `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=1`);
      const state = builds.data[0]?.attributes.processingState;
      console.log(`Newest build: ${builds.data[0]?.attributes.version ?? "none"} ${state ?? "not visible yet"}`);
      if (state === "VALID") break;
      if (state === "FAILED" || state === "INVALID" || minute >= 15) fail("No build to test");
      await new Promise((resolve) => setTimeout(resolve, 60_000));
    }

    const members = await api(config, "GET", `/v1/betaGroups/${group.id}/betaTesters?limit=200`);
    const inside = new Set(members.data.map((tester) => tester.id));
    const users = await api(config, "GET", "/v1/users?limit=50");
    const chosen = users.data.filter((user) => who !== "owner" || user.attributes.roles.includes("ACCOUNT_HOLDER"));
    if (chosen.length === 0) fail("Nobody to add");
    for (const user of chosen) {
      const { username, firstName, lastName } = user.attributes;
      hide(username, firstName, lastName);
      const existing = await api(config, "GET", `/v1/betaTesters?filter[email]=${encodeURIComponent(username)}`);
      if (existing.data.some((tester) => inside.has(tester.id))) {
        console.log("Already in the group");
        continue;
      }
      // Making the tester anew works for a person who already tests another app; linking the old record may not.
      console.log(`Known tester records: ${existing.data.map((t) => `${t.attributes.inviteType} ${t.attributes.state}`).join(", ") || "none"}`);
      await api(config, "POST", "/v1/betaTesters", {
        data: {
          type: "betaTesters",
          attributes: { email: username, firstName, lastName },
          relationships: { betaGroups: { data: [{ type: "betaGroups", id: group.id }] } },
        },
      });
      console.log(who === "owner" ? "Added tester: the account holder" : `Added tester: ${firstName} ${lastName}`);
    }
  },

  // Shows how far an app is on its way to the App Store. Only reads.
  async state(identifier) {
    if (!identifier) fail("Usage: state <bundle id>");
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const versions = await api(config, "GET", `/v1/apps/${app.id}/appStoreVersions`);
    // What is not there yet answers with an error, and that is an answer too.
    const get = async (path) => {
      const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, { headers: { Authorization: `Bearer ${token(config)}` } });
      return response.ok ? response.json() : null;
    };
    for (const version of versions.data) {
      const { versionString, appStoreState, releaseType } = version.attributes;
      const build = await api(config, "GET", `/v1/appStoreVersions/${version.id}/build`);
      console.log(`version ${versionString}  ${appStoreState}  build ${build.data?.attributes.version ?? "none"}  release ${releaseType}`);
      if (appStoreState !== "PREPARE_FOR_SUBMISSION") continue;
      // Only whether things are there: the log is public.
      const has = async (path) => Boolean((await get(path))?.data);
      const pages = await api(config, "GET", `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
      for (const page of pages.data) {
        const sets = await api(config, "GET", `/v1/appStoreVersionLocalizations/${page.id}/appScreenshotSets?include=appScreenshots`);
        console.log(`  page ${page.attributes.locale}: description ${page.attributes.description ? "yes" : "no"}, screenshots ${(sets.included ?? []).length}`);
      }
      console.log(`  review contact: ${(await has(`/v1/appStoreVersions/${version.id}/appStoreReviewDetail`)) ? "yes" : "no"}`);
      console.log(`  price: ${(await has(`/v1/apps/${app.id}/appPriceSchedule`)) ? "yes" : "no"}`);
      console.log(`  countries: ${(await has(`/v1/apps/${app.id}/appAvailabilityV2`)) ? "yes" : "no"}`);
      const info = await get(`/v1/apps/${app.id}/appInfos?include=ageRatingDeclaration,appInfoLocalizations,primaryCategory`);
      const parts = info?.included ?? [];
      console.log(`  names: ${parts.filter((item) => item.type === "appInfoLocalizations").map((item) => `${item.attributes.locale} ${item.attributes.name}`).join(", ")}`);
      console.log(`  category: ${parts.filter((item) => item.type === "appCategories").map((item) => item.id).join(", ") || "none"}`);
      const age = parts.find((item) => item.type === "ageRatingDeclaration")?.attributes ?? {};
      console.log(`  age questions without an answer: ${Object.entries(age).filter(([, value]) => value === null).map(([key]) => key).join(", ") || "none"}`);
    }
    const submissions = await api(config, "GET", `/v1/reviewSubmissions?filter[app]=${app.id}`);
    if (submissions.data.length === 0) console.log("Never sent to review.");
    for (const { attributes } of submissions.data) console.log(`review ${attributes.state}  sent ${attributes.submittedDate ?? "never"}`);
  },

  // Shows uploaded builds of an app and their processing state.
  async builds(identifier) {
    if (!identifier) fail("Usage: builds <bundle id>");
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const builds = await api(config, "GET", `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5`);
    if (builds.data.length === 0) console.log("No builds visible yet.");
    for (const build of builds.data) {
      const beta = await api(config, "GET", `/v1/builds/${build.id}/buildBetaDetail`);
      console.log(`build ${build.attributes.version}  ${build.attributes.processingState}  ${beta.data?.attributes.internalBuildState}  uploaded ${build.attributes.uploadedDate}`);
    }
  },

  // Fills the store page of an app from <app dir>/store/listing.json: categories,
  // names, descriptions, keywords, URLs, age rating (nothing objectionable), content rights.
  async listing(appDir) {
    if (!appDir) fail("Usage: listing <app directory>");
    const config = loadConfig();
    const listing = JSON.parse(readFileSync(join(resolve(appDir), "store", "listing.json"), "utf8"));
    const identifier = readFileSync(join(resolve(appDir), "app.yaml"), "utf8").match(/^bundle_id: *(.+)$/m)[1].trim();
    const limits = { name: 30, subtitle: 30, keywords: 100, promotionalText: 170, description: 4000 };
    for (const [locale, text] of Object.entries(listing.locales)) {
      for (const [field, limit] of Object.entries(limits)) {
        if ((text[field] ?? "").length > limit) fail(`${locale} ${field}: ${text[field].length} characters, limit ${limit}`);
      }
    }

    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);

    await api(config, "PATCH", `/v1/apps/${app.id}`, {
      data: { type: "apps", id: app.id, attributes: { contentRightsDeclaration: "DOES_NOT_USE_THIRD_PARTY_CONTENT" } },
    });

    const versions = await api(config, "GET", `/v1/apps/${app.id}/appStoreVersions?include=appStoreVersionLocalizations`);
    // The first version comes with the app record, an update has to be opened. Apple refuses it while another version is in review.
    const update = versions.data.some((item) => item.attributes.appStoreState === "READY_FOR_SALE");
    let version = versions.data.find((item) => item.attributes.appStoreState === "PREPARE_FOR_SUBMISSION");
    if (!version && update) {
      const opened = await api(config, "POST", "/v1/appStoreVersions", {
        data: {
          type: "appStoreVersions",
          attributes: { platform: "IOS", versionString: listing.version },
          relationships: { app: { data: { type: "apps", id: app.id } } },
        },
      });
      version = opened.data;
      console.log(`Version opened: ${listing.version}`);
    }
    if (!version) fail("No version in Prepare for Submission");
    const infos = await api(config, "GET", `/v1/apps/${app.id}/appInfos?include=appInfoLocalizations`);
    const info = infos.data.find((item) => item.attributes.state !== "READY_FOR_DISTRIBUTION") ?? infos.data[0];
    const category = (id) => ({ data: { type: "appCategories", id } });
    await api(config, "PATCH", `/v1/appInfos/${info.id}`, {
      data: {
        type: "appInfos",
        id: info.id,
        relationships: {
          primaryCategory: category(listing.category),
          ...(listing.secondaryCategory ? { secondaryCategory: category(listing.secondaryCategory) } : {}),
        },
      },
    });
    const infoLocalizations = (infos.included ?? []).filter((item) => item.type === "appInfoLocalizations");

    await api(config, "PATCH", `/v1/appStoreVersions/${version.id}`, {
      data: {
        type: "appStoreVersions",
        id: version.id,
        attributes: { versionString: listing.version, copyright: config.copyright ?? null, releaseType: "AFTER_APPROVAL" },
      },
    });

    for (const [locale, text] of Object.entries(listing.locales)) {
      const infoAttributes = { name: text.name, subtitle: text.subtitle, privacyPolicyUrl: listing.privacyPolicyUrl };
      const existingInfo = infoLocalizations.find((item) => item.attributes.locale === locale);
      if (existingInfo) {
        await api(config, "PATCH", `/v1/appInfoLocalizations/${existingInfo.id}`, {
          data: { type: "appInfoLocalizations", id: existingInfo.id, attributes: infoAttributes },
        });
      } else {
        await api(config, "POST", "/v1/appInfoLocalizations", {
          data: {
            type: "appInfoLocalizations",
            attributes: { locale, ...infoAttributes },
            relationships: { appInfo: { data: { type: "appInfos", id: info.id } } },
          },
        });
      }

      const versionAttributes = {
        description: text.description,
        keywords: text.keywords,
        promotionalText: text.promotionalText,
        supportUrl: listing.supportUrl,
        marketingUrl: listing.marketingUrl ?? null,
        // "What's new" exists only for updates.
        ...(update && text.whatsNew ? { whatsNew: text.whatsNew } : {}),
      };
      // Adding a language to the app info also creates the version page for it, so look again.
      const current = await api(config, "GET", `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
      const existingVersion = current.data.find((item) => item.attributes.locale === locale);
      if (existingVersion) {
        await api(config, "PATCH", `/v1/appStoreVersionLocalizations/${existingVersion.id}`, {
          data: { type: "appStoreVersionLocalizations", id: existingVersion.id, attributes: versionAttributes },
        });
      } else {
        await api(config, "POST", "/v1/appStoreVersionLocalizations", {
          data: {
            type: "appStoreVersionLocalizations",
            attributes: { locale, ...versionAttributes },
            relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: version.id } } },
          },
        });
      }
      console.log(`Listing saved: ${locale}`);
    }
  },

  // Uploads store screenshots. Files are named <language>-<order>-<screen>.png, as
  // scripts/screenshots.sh writes them; every language replaces its whole 6.9" set.
  async screenshots(identifier, directory, displayType = "APP_IPHONE_67") {
    if (!identifier || !directory) fail("Usage: screenshots <bundle id> <directory> [display type]");
    const config = loadConfig();
    const locales = { en: "en-US", ru: "ru" };
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const versions = await api(config, "GET", `/v1/apps/${app.id}/appStoreVersions`);
    const version = versions.data.find((item) => item.attributes.appStoreState === "PREPARE_FOR_SUBMISSION");
    if (!version) fail("No version in Prepare for Submission");
    const localizations = await api(config, "GET", `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
    const files = readdirSync(resolve(directory)).filter((name) => name.endsWith(".png")).sort();

    for (const localization of localizations.data) {
      const language = Object.keys(locales).find((key) => locales[key] === localization.attributes.locale);
      const mine = files.filter((name) => name.startsWith(`${language}-`));
      if (mine.length === 0) continue;

      const sets = await api(config, "GET", `/v1/appStoreVersionLocalizations/${localization.id}/appScreenshotSets`);
      for (const old of sets.data.filter((item) => item.attributes.screenshotDisplayType === displayType)) {
        await api(config, "DELETE", `/v1/appScreenshotSets/${old.id}`);
      }
      const set = await api(config, "POST", "/v1/appScreenshotSets", {
        data: {
          type: "appScreenshotSets",
          attributes: { screenshotDisplayType: displayType },
          relationships: {
            appStoreVersionLocalization: { data: { type: "appStoreVersionLocalizations", id: localization.id } },
          },
        },
      });

      for (const name of mine) {
        const bytes = readFileSync(join(resolve(directory), name));
        const reserved = await api(config, "POST", "/v1/appScreenshots", {
          data: {
            type: "appScreenshots",
            attributes: { fileName: name, fileSize: bytes.length },
            relationships: { appScreenshotSet: { data: { type: "appScreenshotSets", id: set.data.id } } },
          },
        });
        for (const part of reserved.data.attributes.uploadOperations) {
          const headers = Object.fromEntries(part.requestHeaders.map((header) => [header.name, header.value]));
          const response = await fetch(part.url, {
            method: part.method,
            headers,
            body: bytes.subarray(part.offset, part.offset + part.length),
          });
          if (!response.ok) fail(`Upload of ${name} failed: ${response.status}`);
        }
        await api(config, "PATCH", `/v1/appScreenshots/${reserved.data.id}`, {
          data: {
            type: "appScreenshots",
            id: reserved.data.id,
            attributes: { uploaded: true, sourceFileChecksum: createHash("md5").update(bytes).digest("hex") },
          },
        });
        console.log(`Uploaded ${name} -> ${localization.attributes.locale}`);
      }
    }
  },

  // Contact for the Apple reviewer. The name and email come from the account holder's
  // App Store Connect user; the phone is an argument so that it never lands in a repository.
  async review(identifier, phone, notesFile) {
    if (!identifier || !phone) fail("Usage: review <bundle id> <phone> [notes.txt]");
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const versions = await api(config, "GET", `/v1/apps/${app.id}/appStoreVersions?include=appStoreReviewDetail`);
    const version = versions.data.find((item) => item.attributes.appStoreState === "PREPARE_FOR_SUBMISSION");
    if (!version) fail("No version in Prepare for Submission");
    const users = await api(config, "GET", "/v1/users?limit=50");
    const owner = users.data.find((user) => user.attributes.roles.includes("ACCOUNT_HOLDER"));
    if (!owner) fail("No account holder among the users");

    const attributes = {
      contactFirstName: owner.attributes.firstName,
      contactLastName: owner.attributes.lastName,
      contactEmail: owner.attributes.username,
      contactPhone: phone,
      demoAccountRequired: false,
      notes: notesFile ? readFileSync(notesFile, "utf8").trim() : null,
    };
    const existing = version.relationships?.appStoreReviewDetail?.data;
    if (existing) {
      await api(config, "PATCH", `/v1/appStoreReviewDetails/${existing.id}`, {
        data: { type: "appStoreReviewDetails", id: existing.id, attributes },
      });
    } else {
      await api(config, "POST", "/v1/appStoreReviewDetails", {
        data: {
          type: "appStoreReviewDetails",
          attributes,
          relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: version.id } } },
        },
      });
    }
    console.log("Review contact saved.");
  },

  // Turns countries on or off: territories <bundle id> off DEU,FRA or "eu" for the whole EU.
  async territories(identifier, state, list) {
    if (!identifier || !["on", "off"].includes(state) || !list) fail("Usage: territories <bundle id> <on|off> <eu|CODE,CODE>");
    const eu = "AUT,BEL,BGR,HRV,CYP,CZE,DNK,EST,FIN,FRA,DEU,GRC,HUN,IRL,ITA,LVA,LTU,LUX,MLT,NLD,POL,PRT,ROU,SVK,SVN,ESP,SWE";
    const codes = new Set((list === "eu" ? eu : list).split(","));
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const availability = await api(config, "GET", `/v1/apps/${app.id}/appAvailabilityV2`);
    const path = `/v2/appAvailabilities/${availability.data.id}/territoryAvailabilities?include=territory&limit=200`;
    const available = state === "on";
    const items = await api(config, "GET", path);
    for (const item of items.data) {
      if (!codes.has(item.relationships.territory.data.id) || item.attributes.available === available) continue;
      await api(config, "PATCH", `/v1/territoryAvailabilities/${item.id}`, {
        data: { type: "territoryAvailabilities", id: item.id, attributes: { available } },
      });
    }
    const after = await api(config, "GET", path);
    const off = after.data.filter((item) => !item.attributes.available).map((item) => item.relationships.territory.data.id);
    console.log(`Available in ${after.data.length - off.length} countries. Off: ${off.sort().join(", ")}`);
  },

  // Attaches a build to the version being prepared. Does not submit anything.
  async attach(identifier, number) {
    if (!identifier || !number) fail("Usage: attach <bundle id> <build number>");
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const versions = await api(config, "GET", `/v1/apps/${app.id}/appStoreVersions`);
    const version = versions.data.find((item) => item.attributes.appStoreState === "PREPARE_FOR_SUBMISSION");
    if (!version) fail("No version in Prepare for Submission");
    const builds = await api(config, "GET", `/v1/builds?filter[app]=${app.id}&filter[version]=${number}`);
    const build = builds.data.find((item) => item.attributes.processingState === "VALID");
    if (!build) fail(`Build ${number} is not ready`);
    await api(config, "PATCH", `/v1/appStoreVersions/${version.id}/relationships/build`, { data: { type: "builds", id: build.id } });
    console.log(`Build ${number} attached to version ${version.attributes.versionString}`);
  },

  // Sends the prepared version to Apple review. Only on the owner's direct command.
  async submit(identifier) {
    if (!identifier) fail("Usage: submit <bundle id>");
    const config = loadConfig();
    const apps = await api(config, "GET", `/v1/apps?filter[bundleId]=${encodeURIComponent(identifier)}`);
    const app = apps.data.find((item) => item.attributes.bundleId === identifier);
    if (!app) fail(`No app record for ${identifier}`);
    const versions = await api(config, "GET", `/v1/apps/${app.id}/appStoreVersions`);
    const version = versions.data.find((item) => item.attributes.appStoreState === "PREPARE_FOR_SUBMISSION");
    if (!version) fail("No version in Prepare for Submission");
    const open = await api(config, "GET", `/v1/reviewSubmissions?filter[app]=${app.id}&filter[state]=READY_FOR_REVIEW`);
    const submission = open.data[0] ?? (await api(config, "POST", "/v1/reviewSubmissions", {
      data: {
        type: "reviewSubmissions",
        attributes: { platform: "IOS" },
        relationships: { app: { data: { type: "apps", id: app.id } } },
      },
    })).data;
    const items = await api(config, "GET", `/v1/reviewSubmissions/${submission.id}/items`);
    if (items.data.length === 0) {
      await api(config, "POST", "/v1/reviewSubmissionItems", {
        data: {
          type: "reviewSubmissionItems",
          relationships: {
            reviewSubmission: { data: { type: "reviewSubmissions", id: submission.id } },
            appStoreVersion: { data: { type: "appStoreVersions", id: version.id } },
          },
        },
      });
    }
    const sent = await api(config, "PATCH", `/v1/reviewSubmissions/${submission.id}`, {
      data: { type: "reviewSubmissions", id: submission.id, attributes: { submitted: true } },
    });
    console.log(`Submitted for review: ${sent.data.attributes.state}`);
  },

  // Any API call, for exploring: raw GET /v1/apps, raw PATCH /v1/... body.json
  async raw(method, path, bodyFile) {
    if (!method || !path) fail("Usage: raw <METHOD> <path> [body.json]");
    const body = bodyFile ? JSON.parse(readFileSync(bodyFile, "utf8")) : undefined;
    console.log(JSON.stringify(await api(loadConfig(), method, path, body), null, 1));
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
