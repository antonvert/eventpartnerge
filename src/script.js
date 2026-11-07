
  // Send a clean page address; campaign labels are separate from contact/form query strings.
  function analyticsContext() {
    const context = {
      page_location: location.origin + location.pathname,
      page_referrer: '',
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    };
    try { const ref = new URL(document.referrer); context.page_referrer = ref.origin + ref.pathname; } catch (_) {}
    const query = new URLSearchParams(location.search);
    for (const [utm, field] of Object.entries({utm_source:'campaign_source', utm_medium:'campaign_medium', utm_campaign:'campaign_name', utm_content:'campaign_content', utm_term:'campaign_term'})) {
      const value = query.get(utm);
      if (value && /^[a-zA-Z0-9_. -]{1,100}$/.test(value) && !/\d{7}/.test(value)) context[field] = value;
    }
    if (query.get('codex_test') === 'seo_20261107') { context.debug_mode = true; context.test_run = 'seo_20261107'; }
    return context;
  }
  function analyticsPage() {
    return {site: location.hostname.replace(/^www\./, ''), language: document.documentElement.lang || 'en', page_path: location.pathname};
  }
const measurementId = document.querySelector('meta[name="ga4-measurement-id"]')?.content?.trim() || "";
const isProductionHost = ["eventpartner.ge", "www.eventpartner.ge"].includes(window.location.hostname);
const consentKey = "eventpartner_ge_analytics_consent_v1";
const dataLayer = (window.dataLayer = window.dataLayer || []);
window.gtag = window.gtag || function gtag(){ dataLayer.push(arguments); };
let analyticsEnabled = false;
  let analyticsLoaded = false;

const readConsent = () => {
  try { return window.localStorage.getItem(consentKey); } catch { return null; }
};

const writeConsent = (value) => {
  try { window.localStorage.setItem(consentKey, value); } catch { /* Analytics remains optional. */ }
};

const enableAnalytics = () => {
  if (!isProductionHost || !measurementId || analyticsEnabled) return;
  analyticsEnabled = true;
    window["ga-disable-" + measurementId] = false;
    window.gtag("consent", "update", { analytics_storage: "granted" });
    if (analyticsLoaded) return;
    analyticsLoaded = true;
  window.gtag("consent", "default", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied"
  });
  window.gtag("consent", "update", { analytics_storage: "granted" });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
  window.gtag("js", new Date());
  window.gtag("config", measurementId, { ...analyticsContext(), anonymize_ip: true });
};

const track = (event, params = {}) => {
  const safe = Object.fromEntries(
    Object.entries(params).filter(([, value]) => typeof value === "string" && value.length <= 100)
  );
  if (analyticsEnabled) window.gtag("event", event, { ...analyticsPage(), ...safe });
  else if (!isProductionHost) dataLayer.push({ event, ...safe });
};

const mountConsent = (settings = false) => {
    if (document.querySelector(".analytics-consent")) return;
  if (!isProductionHost || !measurementId) return;
  const stored = readConsent();
  if (stored === "granted") { enableAnalytics(); if (!settings) return; }
  if (stored === "denied" && !settings) return;
  const banner = document.createElement("aside");
  banner.className = "analytics-consent";
  banner.setAttribute("aria-label", "Analytics preferences");
  banner.innerHTML = '<div><strong>Optional analytics</strong><p>Anonymous usage data helps us improve the site. It is never combined with form details.</p></div><div class="analytics-consent__actions"><button type="button" data-analytics-consent="denied">No thanks</button><button type="button" data-analytics-consent="granted">Allow analytics</button></div>';
  banner.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-analytics-consent]")?.dataset.analyticsConsent;
    if (!choice) return;
    writeConsent(choice);
    if (choice === "granted") enableAnalytics();
      else {
        analyticsEnabled = false;
        window["ga-disable-" + measurementId] = true;
        window.gtag("consent", "update", { analytics_storage: "denied" });
        for (const part of document.cookie.split(';')) {
          const name = part.split('=')[0].trim();
          if (!/^_ga(?:_|$)/.test(name)) continue;
          for (const domain of ['', location.hostname, '.' + location.hostname]) document.cookie = name + '=; Max-Age=0; path=/' + (domain ? '; domain=' + domain : '');
        }
      }
    banner.remove();
  });
  document.body.append(banner);
};

mountConsent();
  if (isProductionHost) {
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.className = 'analytics-settings';
    settings.textContent = document.documentElement.lang === 'ru' ? 'Настройки аналитики' : document.documentElement.lang === 'ka' ? 'ანალიტიკის პარამეტრები' : 'Analytics preferences';
    settings.addEventListener('click', () => mountConsent(true));
    (document.querySelector('footer') || document.body).appendChild(settings);
  }

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link) return;
  const href = link.getAttribute("href") || "";
  if (/^mailto:/i.test(href)) track("click_email", { page_path: window.location.pathname });
  else if (/^tel:/i.test(href)) track("click_phone", { page_path: window.location.pathname });
  else if (/^(?:https?:\/\/)?(?:t\.me|wa\.me|api\.whatsapp\.com)\//i.test(href)) {
    track("click_messenger", { page_path: window.location.pathname, messenger: /t\.me/i.test(href) ? "telegram" : "whatsapp" });
  }
});

const header = document.querySelector("[data-header]");
const menuButton = document.querySelector("[data-menu-button]");
const menu = document.querySelector("[data-mobile-menu]");

if (header) {
  const updateHeader = () => header.classList.toggle("site-header--scrolled", window.scrollY > 24);
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });
}

if (menuButton && menu) {
  const setMenu = (open) => {
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.querySelector("span").textContent = open ? menuButton.dataset.closeLabel || "Close" : menuButton.dataset.openLabel || "Menu";
    menu.hidden = !open;
    document.body.classList.toggle("menu-open", open);
  };
  menuButton.dataset.openLabel = menuButton.querySelector("span").textContent;
  menuButton.dataset.closeLabel = menuButton.dataset.openLabel === "Меню" ? "Закрыть" : menuButton.dataset.openLabel === "მენიუ" ? "დახურვა" : "Close";
  menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
  menu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMenu(false)));
  window.addEventListener("resize", () => { if (window.innerWidth > 880) setMenu(false); });
}

document.querySelectorAll("[data-lead-form]").forEach((form) => {
  const startedAt = form.querySelector("[data-started-at]");
  const status = form.querySelector("[data-form-status]");
  const submitButton = form.querySelector("[data-submit-button]");
  const originalLabel = submitButton?.textContent || "";

  const resetStartedAt = () => {
    if (startedAt) startedAt.value = String(Date.now());
  };
  resetStartedAt();
  let formStarted = false;
  let submitting = false;

  form.addEventListener("focusin", () => {
    if (formStarted) return;
    formStarted = true;
    track("form_start", { page: form.querySelector('[name="page"]')?.value || "unknown" });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!form.reportValidity()) return;

    if (status) {
      status.hidden = true;
      status.classList.remove("is-error");
    }
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = form.dataset.sending || originalLabel;
    }

    submitting = true;
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { "Accept": "application/json" }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.code || "request_failed");

      form.reset();
      formStarted = false;
      resetStartedAt();
      const page = form.querySelector('[name="page"]')?.value || "unknown";
      track("form_submit", { page });
      track("generate_lead", { page, lead_source: "contact_form" });
      if (status) {
        status.textContent = form.dataset.success;
        status.hidden = false;
        status.focus();
      }
    } catch {
      if (status) {
        status.textContent = form.dataset.error;
        status.classList.add("is-error");
        status.hidden = false;
        status.focus();
      }
    } finally {
      submitting = false;
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalLabel;
      }
    }
  });
});
