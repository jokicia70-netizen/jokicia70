import { createClient } from "@supabase/supabase-js";

// Check localStorage or URL query parameters for runtime configuration settings
let localUrl = null;
let localKey = null;

if (typeof window !== "undefined") {
  try {
    const params = new URLSearchParams(window.location.search);
    localUrl = params.get("sbUrl") || window.localStorage.getItem("SETTINGS_SUPABASE_URL");
    localKey = params.get("sbKey") || window.localStorage.getItem("SETTINGS_SUPABASE_ANON_KEY");
  } catch (e) {
    console.warn("Cookies/LocalStorage not accessible in this context", e);
  }
}

const rawUrl = localUrl || (import.meta as any).env.VITE_SUPABASE_URL;
const rawKey = localKey || (import.meta as any).env.VITE_SUPABASE_ANON_KEY;

// Clean values, strip trailing slashes or subpaths like /rest/v1
function cleanSupabaseUrl(url: string): string {
  if (!url) return "";
  let clean = url.trim();
  // Remove trailing slashes
  clean = clean.replace(/\/+$/, "");
  // Remove /rest/v1 or rest/v1 if present
  clean = clean.replace(/\/rest\/v1\/?$/, "");
  // Again, strip trailing slashes just in case
  clean = clean.replace(/\/+$/, "");
  return clean;
}

const rawUrlCleaned = cleanSupabaseUrl(typeof rawUrl === "string" ? rawUrl : "");
const SUPABASE_URL = rawUrlCleaned;
const SUPABASE_KEY = typeof rawKey === "string" ? rawKey.trim() : "";

const isUrlValid = SUPABASE_URL.startsWith("http://") || SUPABASE_URL.startsWith("https://");

if (!isUrlValid || !SUPABASE_KEY) {
  console.warn(
    "Supabase credentials are not configured or invalid. " +
    "Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY with valid values."
  );
}

// Fallback to placeholder if not valid to prevent initialization crashes
const finalUrl = isUrlValid ? SUPABASE_URL : "https://placeholder-project.supabase.co";
const finalKey = SUPABASE_KEY || "placeholder-key";

export const sb = createClient(finalUrl, finalKey);


