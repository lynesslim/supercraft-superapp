import { readFile } from "fs/promises";
import path from "path";

const HOSTINGER_API_BASE = "https://developers.hostinger.com";

export interface WordPressAdminSpec {
  user: string;
  email: string;
  password: string;
}

export interface ProvisionedWordPressSite {
  domain: string;
  siteUrl: string;
  wpAdminUrl: string;
  adminUsername: string;
  adminPassword: string;
  adminEmail: string;
  themeInstalled: { slug: string; success: boolean; message: string };
  adminsCreated: Array<{ email: string; user: string; success: boolean; action: string }>;
  pluginResults: Array<{ slug: string; success: boolean; message: string }>;
}

function getConfiguredWordPressAdmins(): WordPressAdminSpec[] {
  const raw = process.env.HOSTINGER_WP_ADMINS?.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as WordPressAdminSpec[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (a) =>
        a &&
        typeof a.user === "string" &&
        typeof a.email === "string" &&
        typeof a.password === "string" &&
        a.user.trim() &&
        a.email.trim() &&
        a.password,
    );
  } catch {
    console.warn("[hostinger] Invalid HOSTINGER_WP_ADMINS JSON; falling back to generated admin.");
    return [];
  }
}

function getHostingerConfig() {
  const token = process.env.HOSTINGER_API_TOKEN?.trim();
  const orderId = process.env.HOSTINGER_ORDER_ID?.trim() || "47606625";
  if (!token) {
    throw new Error("Missing HOSTINGER_API_TOKEN environment variable.");
  }
  return { token, orderId };
}

function generateStrongPassword(length = 18): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractCookies(headers: Headers, existing: Map<string, string>) {
  const rawList =
    typeof (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === "function"
      ? (headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : [];

  for (const raw of rawList) {
    const firstPart = raw.split(";")[0];
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      existing.set(name, value);
    }
  }
}

function formatCookieHeader(cookies: Map<string, string>): string {
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function waitForWordPressReady(siteUrl: string, timeoutMs = 240_000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${siteUrl}/wp-login.php`, {
        method: "GET",
        redirect: "manual",
      });
      if (res.status >= 200 && res.status < 400) {
        const html = await res.text();
        if (html.includes("user_login") || html.includes("wp-submit")) {
          return;
        }
      }
    } catch {
      // DNS / SSL still propagating
    }
    await sleep(6000);
  }
  throw new Error(`Timed out waiting for WordPress at ${siteUrl} to become ready.`);
}

async function loginToWordPressAdmin(
  siteUrl: string,
  username: string,
  password: string,
): Promise<Map<string, string>> {
  const cookies = new Map<string, string>();
  cookies.set("wordpress_test_cookie", "WP%20Cookie%20check");

  const loginRes = await fetch(`${siteUrl}/wp-login.php`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: formatCookieHeader(cookies),
    },
    body: new URLSearchParams({
      log: username,
      pwd: password,
      "wp-submit": "Log In",
      redirect_to: `${siteUrl}/wp-admin/`,
      testcookie: "1",
    }),
  });

  extractCookies(loginRes.headers, cookies);

  const hasLoggedInCookie = Array.from(cookies.keys()).some((k) =>
    k.startsWith("wordpress_logged_in_"),
  );
  if (!hasLoggedInCookie) {
    throw new Error("Failed to log in to freshly provisioned WordPress admin.");
  }

  return cookies;
}

async function uploadAndActivateMasterPlugin(
  siteUrl: string,
  cookies: Map<string, string>,
): Promise<void> {
  const uploadPageRes = await fetch(`${siteUrl}/wp-admin/plugin-install.php?tab=upload`, {
    headers: { Cookie: formatCookieHeader(cookies) },
  });
  extractCookies(uploadPageRes.headers, cookies);
  const uploadHtml = await uploadPageRes.text();

  const nonceMatch = uploadHtml.match(/name="_wpnonce"\s+value="([^"]+)"/);
  if (!nonceMatch) {
    throw new Error("Unable to locate WordPress plugin upload nonce.");
  }

  const zipPath = path.join(process.cwd(), "public", "plugins", "supercraft-master-plugin.zip");
  const zipBuffer = await readFile(zipPath);

  const form = new FormData();
  form.append("_wpnonce", nonceMatch[1]);
  form.append("_wp_http_referer", "/wp-admin/plugin-install.php?tab=upload");
  form.append(
    "pluginzip",
    new Blob([zipBuffer], { type: "application/zip" }),
    "supercraft-master-plugin.zip",
  );
  form.append("install-plugin-submit", "Install Now");

  const installRes = await fetch(`${siteUrl}/wp-admin/update.php?action=upload-plugin`, {
    method: "POST",
    headers: { Cookie: formatCookieHeader(cookies) },
    body: form,
  });
  extractCookies(installRes.headers, cookies);
  const installHtml = await installRes.text();

  const activateMatch = installHtml.match(
    /href="([^"]*plugins\.php\?action=activate[^"]*)"/,
  );
  if (!activateMatch) {
    throw new Error("Master plugin uploaded, but activation link was not found in response.");
  }

  const activateUrl = activateMatch[1].replace(/&amp;/g, "&");
  const fullActivateUrl = activateUrl.startsWith("http")
    ? activateUrl
    : `${siteUrl}/wp-admin/${activateUrl.replace(/^\/+/, "")}`;

  const activateRes = await fetch(fullActivateUrl, {
    headers: { Cookie: formatCookieHeader(cookies) },
    redirect: "follow",
  });
  extractCookies(activateRes.headers, cookies);
  if (!activateRes.ok) {
    throw new Error(`Failed to activate Supercraft Master Plugin (HTTP ${activateRes.status}).`);
  }
}

async function activateThemeFromThemesPage(
  siteUrl: string,
  cookies: Map<string, string>,
  themeSlug: string,
): Promise<boolean> {
  const themesRes = await fetch(`${siteUrl}/wp-admin/themes.php`, {
    headers: { Cookie: formatCookieHeader(cookies) },
  });
  extractCookies(themesRes.headers, cookies);
  const themesHtml = await themesRes.text();

  const escapedSlug = themeSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const activateRegex = new RegExp(
    `href="([^"]*themes\\.php\\?action=activate[^"]*stylesheet=${escapedSlug}[^"]*)"`,
    "i",
  );
  const match = themesHtml.match(activateRegex);
  if (!match) return false;

  const activateUrl = match[1].replace(/&amp;/g, "&");
  const fullActivateUrl = activateUrl.startsWith("http")
    ? activateUrl
    : `${siteUrl}/wp-admin/${activateUrl.replace(/^\/+/, "")}`;

  const activateRes = await fetch(fullActivateUrl, {
    headers: { Cookie: formatCookieHeader(cookies) },
    redirect: "follow",
  });
  extractCookies(activateRes.headers, cookies);
  return activateRes.ok;
}

async function installAndActivateTheme(
  siteUrl: string,
  cookies: Map<string, string>,
  themeSlug: string,
): Promise<{ slug: string; success: boolean; message: string }> {
  try {
    // If already installed, just activate it
    if (await activateThemeFromThemesPage(siteUrl, cookies, themeSlug)) {
      return { slug: themeSlug, success: true, message: "Activated existing theme." };
    }

    const themeInstallRes = await fetch(`${siteUrl}/wp-admin/theme-install.php`, {
      headers: { Cookie: formatCookieHeader(cookies) },
    });
    extractCookies(themeInstallRes.headers, cookies);
    const installPageHtml = await themeInstallRes.text();

    const nonceMatch =
      installPageHtml.match(/"ajax_nonce"\s*:\s*"([^"]+)"/) ??
      installPageHtml.match(/_wpUpdatesSettings\s*=\s*\{[^}]*"ajax_nonce"\s*:\s*"([^"]+)"/);

    if (!nonceMatch?.[1]) {
      return { slug: themeSlug, success: false, message: "Unable to locate WordPress theme install nonce." };
    }

    const installRes = await fetch(`${siteUrl}/wp-admin/admin-ajax.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: formatCookieHeader(cookies),
      },
      body: new URLSearchParams({
        action: "install-theme",
        slug: themeSlug,
        _ajax_nonce: nonceMatch[1],
      }),
    });
    extractCookies(installRes.headers, cookies);

    const installData = (await installRes.json().catch(() => null)) as {
      success?: boolean;
      data?: { activateUrl?: string; errorMessage?: string };
    } | null;

    if (installData?.data?.activateUrl) {
      const activateUrl = installData.data.activateUrl.replace(/&amp;/g, "&");
      const fullActivateUrl = activateUrl.startsWith("http")
        ? activateUrl
        : `${siteUrl}/wp-admin/${activateUrl.replace(/^\/+/, "")}`;
      const activateRes = await fetch(fullActivateUrl, {
        headers: { Cookie: formatCookieHeader(cookies) },
        redirect: "follow",
      });
      extractCookies(activateRes.headers, cookies);
      if (activateRes.ok) {
        return { slug: themeSlug, success: true, message: "Installed and activated." };
      }
    }

    // Fallback: locate activation link on /wp-admin/themes.php
    if (await activateThemeFromThemesPage(siteUrl, cookies, themeSlug)) {
      return { slug: themeSlug, success: true, message: "Installed and activated." };
    }

    return {
      slug: themeSlug,
      success: false,
      message: installData?.data?.errorMessage ?? `Theme install/activation failed (HTTP ${installRes.status}).`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Theme install failed.";
    console.warn(`[hostinger] Theme ${themeSlug} install warning:`, message);
    return { slug: themeSlug, success: false, message };
  }
}

const DEFAULT_PLUGIN_SLUGS = [
  "elementor",
  "all-in-one-seo-pack",
  "skyboot-custom-icons-for-elementor",
  "cimo-image-optimizer",
  "instant-images",
  "marquee-addons-for-elementor",
  "post-duplicator",
  "supercraft-animation-plugin",
  "supercraft-seo",
  "supercomponent-studio",
  "supercraft-sitebuilder",
  "supercraft-agent",
  "proelements",
];

async function callProvisionRest(
  siteUrl: string,
  cookies: Map<string, string>,
  restNonce: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${siteUrl}/wp-json/scmp/v1/provision`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: formatCookieHeader(cookies),
      "X-WP-Nonce": restNonce,
    },
    body: JSON.stringify(payload),
  });

  const rawText = await res.text();
  let data: {
    success?: boolean;
    message?: string;
    admins?: Array<{ email: string; user: string; success: boolean; action: string }>;
    results?: Array<{ slug: string; success: boolean; message: string }>;
  };

  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error(`Unexpected non-JSON response (HTTP ${res.status}): ${rawText.slice(0, 180)}`);
  }

  if (!res.ok || !data.success) {
    throw new Error(data.message ?? `Master plugin provision failed (HTTP ${res.status}).`);
  }

  return data;
}

async function provisionPluginsViaMasterRest(
  siteUrl: string,
  cookies: Map<string, string>,
  embedPublicKey: string,
  includeWooCommerce: boolean,
  admins: WordPressAdminSpec[],
): Promise<{
  admins: Array<{ email: string; user: string; success: boolean; action: string }>;
  results: Array<{ slug: string; success: boolean; message: string }>;
}> {
  const nonceRes = await fetch(`${siteUrl}/wp-admin/admin-ajax.php?action=rest-nonce`, {
    headers: { Cookie: formatCookieHeader(cookies) },
  });
  const restNonce = (await nonceRes.text()).trim();
  if (!nonceRes.ok || !restNonce || restNonce === "0" || restNonce === "-1") {
    throw new Error("Unable to acquire WordPress REST nonce for master plugin provisioning.");
  }

  // Step 1: Validate license + create admins in one fast call
  const initData = await callProvisionRest(siteUrl, cookies, restNonce, {
    license_key: embedPublicKey,
    admins,
    skip_plugins: true,
  });

  // Step 2: Install & activate each plugin individually to avoid gateway timeouts
  const slugs = includeWooCommerce
    ? [...DEFAULT_PLUGIN_SLUGS, "woocommerce"]
    : [...DEFAULT_PLUGIN_SLUGS];

  const results: Array<{ slug: string; success: boolean; message: string }> = [];
  for (const slug of slugs) {
    try {
      const stepData = await callProvisionRest(siteUrl, cookies, restNonce, {
        skip_license_check: true,
        plugins: [slug],
      });
      if (stepData.results?.length) {
        results.push(...stepData.results);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Plugin install failed";
      console.warn(`[hostinger] Plugin ${slug} install warning:`, msg);
      results.push({ slug, success: false, message: msg });
    }
  }

  return {
    admins: initData.admins ?? [],
    results,
  };
}

/**
 * Creates a temporary Hostinger WordPress website, installs Supercraft Master Plugin,
 * activates it with `embedPublicKey`, creates configured admins, and installs all associated plugins.
 */
export async function provisionHostingerWordPressSite(options: {
  siteTitle: string;
  embedPublicKey: string;
  includeWooCommerce: boolean;
  adminEmail?: string;
}): Promise<ProvisionedWordPressSite> {
  const { token, orderId } = getHostingerConfig();
  const configuredAdmins = getConfiguredWordPressAdmins();
  const primaryAdmin = configuredAdmins[0];
  const adminUsername = primaryAdmin?.user || "supercraft_admin";
  const adminPassword = primaryAdmin?.password || generateStrongPassword();
  const adminEmail = primaryAdmin?.email || options.adminEmail || "dev.supercraft@gmail.com";

  const createRes = await fetch(`${HOSTINGER_API_BASE}/api/hosting/v1/orders/${orderId}/onboardings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: "wordpress",
      wordpress: {
        language: "en_US",
        is_ai_builder: false,
        admin: {
          user: adminUsername,
          password: adminPassword,
          email: adminEmail,
        },
      },
    }),
  });

  const createData = (await createRes.json()) as {
    domain?: string;
    message?: string;
    error?: string;
  };

  if (!createRes.ok || !createData.domain) {
    throw new Error(createData.message ?? createData.error ?? "Hostinger onboarding request failed.");
  }

  const domain = createData.domain;
  const siteUrl = `https://${domain}`;

  // Wait for Hostinger to finish WordPress setup & DNS/SSL
  await waitForWordPressReady(siteUrl);

  // Log into wp-admin, upload + activate supercraft-master-plugin.zip
  const cookies = await loginToWordPressAdmin(siteUrl, adminUsername, adminPassword);
  await uploadAndActivateMasterPlugin(siteUrl, cookies);

  // Install & activate Hello Commerce (WooCommerce) or Hello Elementor (standard)
  const themeSlug = options.includeWooCommerce ? "hello-commerce" : "hello-elementor";
  const themeInstalled = await installAndActivateTheme(siteUrl, cookies, themeSlug);

  // Activate license with embed_public_key, create admins, and install all associated plugins
  const provisionResult = await provisionPluginsViaMasterRest(
    siteUrl,
    cookies,
    options.embedPublicKey,
    options.includeWooCommerce,
    configuredAdmins,
  );

  return {
    domain,
    siteUrl,
    wpAdminUrl: `${siteUrl}/wp-admin`,
    adminUsername,
    adminPassword,
    adminEmail,
    themeInstalled,
    adminsCreated: provisionResult.admins,
    pluginResults: provisionResult.results,
  };
}
