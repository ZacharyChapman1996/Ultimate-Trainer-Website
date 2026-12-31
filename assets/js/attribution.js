/* Privacy-conscious website acquisition and funnel events for the GTM dataLayer.
 * Captures campaign labels and referrer host only; never stores full URLs or form content.
 * No fingerprinting, advertising click IDs, or generated visitor identifiers.
 */
(function () {
  "use strict";

  window.dataLayer = window.dataLayer || [];
  const STORAGE_KEY = "ut_website_attribution_v1";
  const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
  const allowedPageNames = new Map([
    ["/", "home"],
    ["/index.html", "home"],
    ["/premium.html", "premium"],
    ["/contact.html", "contact"],
    ["/privacy.html", "privacy"]
  ]);

  function clean(value, maxLength) {
    if (typeof value !== "string") return "";
    const result = value.trim().replace(/[^A-Za-z0-9._ -]/g, "").replace(/\s+/g, " ").slice(0, maxLength || 100);
    // Reject values that look like email addresses or URLs rather than campaign labels.
    if (/@|https?:\/\//i.test(result)) return "";
    return result;
  }

  function safeHost(value) {
    try {
      const host = new URL(value).hostname.toLowerCase();
      return host && host !== window.location.hostname ? host.slice(0, 120) : "";
    } catch (_) {
      return "";
    }
  }

  function readStored() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!value || !value.first || !value.last) return null;
      if (Date.now() - Number(value.updated_at || 0) > MAX_AGE_MS) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return value;
    } catch (_) {
      return null;
    }
  }

  function writeStored(value) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch (_) {}
  }

  const params = new URLSearchParams(window.location.search);
  const utm = {
    source: clean(params.get("utm_source"), 80),
    medium: clean(params.get("utm_medium"), 80),
    campaign: clean(params.get("utm_campaign"), 100),
    content: clean(params.get("utm_content"), 100),
    term: clean(params.get("utm_term"), 100)
  };
  const referrerDomain = safeHost(document.referrer);
  const referralCode = clean(params.get("ref") || params.get("referral") || params.get("ref_code"), 80);
  const hasCampaign = Object.values(utm).some(Boolean) || Boolean(referralCode);
  const touch = {
    source: utm.source || (referrerDomain ? referrerDomain : (referralCode ? "referral_code" : "direct")),
    medium: utm.medium || (referrerDomain || referralCode ? "referral" : "none"),
    campaign: utm.campaign,
    content: utm.content,
    term: utm.term,
    referral_code: referralCode,
    referrer_domain: referrerDomain,
    landing_page: clean(window.location.pathname, 120) || "/",
    touched_at: Date.now()
  };

  const stored = readStored();
  const attribution = stored || { first: touch, last: touch, updated_at: Date.now() };
  if (!stored) {
    attribution.first = touch;
  }
  if (hasCampaign || referrerDomain) {
    attribution.last = touch;
  }
  attribution.updated_at = Date.now();
  writeStored(attribution);

  function push(event, extra) {
    window.dataLayer.push(Object.assign({
      event: event,
      page_name: allowedPageNames.get(window.location.pathname) || "other",
      page_path: clean(window.location.pathname, 120),
      attribution_first_source: clean(attribution.first.source, 80),
      attribution_first_medium: clean(attribution.first.medium, 80),
      attribution_first_campaign: clean(attribution.first.campaign, 100),
      attribution_last_source: clean(attribution.last.source, 80),
      attribution_last_medium: clean(attribution.last.medium, 80),
      attribution_last_campaign: clean(attribution.last.campaign, 100),
      attribution_first_referral_code: clean(attribution.first.referral_code, 80),
      attribution_last_referral_code: clean(attribution.last.referral_code, 80)
    }, extra || {}));
  }

  push("ut_page_view", {
    page_title: clean(document.title, 140)
  });

  if (hasCampaign || referrerDomain) {
    push("ut_acquisition_touch", {
      touch_type: stored ? "return_touch" : "first_touch",
      touch_source: touch.source,
      touch_medium: touch.medium,
      touch_campaign: touch.campaign,
      touch_content: touch.content,
      touch_term: touch.term,
      touch_referral_code: touch.referral_code,
      referrer_domain: touch.referrer_domain
    });
  }

  // Capture CTA intent, not completed downloads or purchases.
  document.addEventListener("click", function (event) {
    const target = event.target && event.target.closest ? event.target.closest("a, [data-plan]") : null;
    if (!target) return;

    if (target.matches(".js-download")) {
      push("ut_download_click", {
        download_location: clean(target.closest("section") && target.closest("section").id || "page", 60),
        download_target: "windows_installer"
      });
      return;
    }

    if (target.matches("[data-plan]")) {
      const plan = clean(target.getAttribute("data-plan"), 60).toLowerCase();
      const planKey = plan.includes("weekly") ? "weekly" :
        plan.includes("monthly") ? "monthly" :
        plan.includes("two-month") ? "two_month_offer" :
        plan.includes("lifetime") ? "lifetime" : "other";
      push("ut_pro_plan_interest", { plan_key: planKey, action_type: "plan_information_opened" });
      return;
    }

    const href = target.getAttribute("href") || "";
    if (href.toLowerCase().startsWith("mailto:")) {
      const subject = clean(new URL(href, window.location.href).searchParams.get("subject") || "", 80).toLowerCase();
      const contactType = subject.includes("technical") ? "support" :
        subject.includes("bug") ? "bug_report" :
        subject.includes("business") ? "business" :
        subject.includes("premium") ? "premium_question" : "general";
      push("ut_contact_intent", { contact_type: contactType });
    }
  }, true);

  window.UTWebsiteAnalytics = Object.freeze({
    track: function (eventName, fields) {
      const allowed = new Set(["ut_download_ready"]);
      if (!allowed.has(eventName)) return;
      push(eventName, fields || {});
    }
  });
})();
