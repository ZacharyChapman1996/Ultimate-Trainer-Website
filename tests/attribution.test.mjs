import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const scriptPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/js/attribution.js");
const source = readFileSync(scriptPath, "utf8");

function createPage({ search = "", pathname = "/", referrer = "", stored = null, storageThrows = false } = {}) {
  const dataLayer = [];
  const storage = new Map();
  if (stored) storage.set("ut_website_attribution_v1", JSON.stringify(stored));
  const listeners = new Map();
  const window = {
    dataLayer,
    location: { search, pathname, hostname: "ultimatetrainer.xyz", href: "https://ultimatetrainer.xyz" + pathname + search },
    addEventListener() {}
  };
  const document = {
    title: "Ultimate Trainer Test",
    referrer,
    addEventListener(name, handler) { listeners.set(name, handler); }
  };
  const localStorage = {
    getItem(key) { if (storageThrows) throw new Error("blocked"); return storage.get(key) || null; },
    setItem(key, value) { if (storageThrows) throw new Error("blocked"); storage.set(key, value); },
    removeItem(key) { if (storageThrows) throw new Error("blocked"); storage.delete(key); }
  };
  vm.runInNewContext(source, { window, document, localStorage, URL, URLSearchParams, Date, Map, Set });
  return { window, document, storage, listeners };
}

test("records page view and sanitized UTM acquisition touch", () => {
  const page = createPage({ search: "?utm_source=reddit&utm_medium=community&utm_campaign=winter_2026" });
  assert.equal(page.window.dataLayer[0].event, "ut_page_view");
  const touch = page.window.dataLayer.find(item => item.event === "ut_acquisition_touch");
  assert.ok(touch);
  assert.equal(touch.touch_source, "reddit");
  assert.equal(touch.touch_medium, "community");
  assert.equal(touch.touch_campaign, "winter_2026");
  assert.equal(touch.page_name, "home");
  assert.equal(JSON.stringify(touch).includes("utm_source="), false);
});

test("captures a short referral code without retaining the full URL", () => {
  const page = createPage({ search: "?ref=coach42" });
  const touch = page.window.dataLayer.find(item => item.event === "ut_acquisition_touch");
  assert.ok(touch);
  assert.equal(touch.touch_source, "referral_code");
  assert.equal(touch.touch_medium, "referral");
  assert.equal(touch.touch_referral_code, "coach42");
});

test("retains first touch and updates most recent touch without storing query strings", () => {
  const first = createPage({ search: "?utm_source=reddit&utm_medium=community&utm_campaign=first" });
  const saved = JSON.parse(first.storage.get("ut_website_attribution_v1"));
  const next = createPage({ search: "?utm_source=discord&utm_medium=social&utm_campaign=second", stored: saved, pathname: "/premium.html" });
  const pageView = next.window.dataLayer.find(item => item.event === "ut_page_view");
  assert.equal(pageView.attribution_first_source, "reddit");
  assert.equal(pageView.attribution_last_source, "discord");
  assert.equal(pageView.page_name, "premium");
  assert.equal(JSON.stringify(next.storage.get("ut_website_attribution_v1")).includes("utm_source="), false);
});

test("does not break when local storage is unavailable", () => {
  const page = createPage({ search: "?utm_source=reddit", storageThrows: true });
  assert.equal(page.window.dataLayer[0].event, "ut_page_view");
});

test("records plan-information interest without claiming a purchase", () => {
  const page = createPage({ pathname: "/premium.html" });
  const target = {
    matches(selector) { return selector === "[data-plan]"; },
    getAttribute(name) { return name === "data-plan" ? "Monthly Pro Tier" : null; },
    closest() { return this; }
  };
  page.listeners.get("click")({ target });
  const event = page.window.dataLayer.find(item => item.event === "ut_pro_plan_interest");
  assert.ok(event);
  assert.equal(event.plan_key, "monthly");
  assert.equal(event.action_type, "plan_information_opened");
});

test("records only a contact category, not an email address or message", () => {
  const page = createPage({ pathname: "/contact.html" });
  const target = {
    matches() { return false; },
    getAttribute(name) { return name === "href" ? "mailto:private@example.com?subject=UltimateTrainer%20Technical%20Support" : null; },
    closest() { return this; }
  };
  page.listeners.get("click")({ target });
  const event = page.window.dataLayer.find(item => item.event === "ut_contact_intent");
  assert.ok(event);
  assert.equal(event.contact_type, "support");
  assert.equal(JSON.stringify(event).includes("private@example.com"), false);
});

test("exposes only the approved explicit tracking helper", () => {
  const page = createPage();
  page.window.UTWebsiteAnalytics.track("ut_download_ready", { release_version: "available" });
  page.window.UTWebsiteAnalytics.track("arbitrary_event", {});
  assert.equal(page.window.dataLayer.filter(item => item.event === "ut_download_ready").length, 1);
  assert.equal(page.window.dataLayer.some(item => item.event === "arbitrary_event"), false);
});

test("download click captures location without exposing destination URL", () => {
  const page = createPage();
  const section = { id: "download" };
  const target = {
    matches(selector) { return selector === ".js-download"; },
    getAttribute() { return "https://github.com/example/private-release.exe"; },
    closest(selector) { return selector === "section" ? section : this; }
  };
  page.listeners.get("click")({ target });
  const event = page.window.dataLayer.find(item => item.event === "ut_download_click");
  assert.ok(event);
  assert.equal(event.download_location, "download");
  assert.equal(event.download_target, "windows_installer");
  assert.equal(JSON.stringify(event).includes("github.com"), false);
});
