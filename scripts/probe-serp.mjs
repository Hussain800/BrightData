// One-off: hit BD SERP directly and print the top-level keys so we can map them.
import "node:process";
import fs from "node:fs";

// Load .env.local manually (next loads it for the dev server only).
const envPath = ".env.local";
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const key = process.env.BRIGHTDATA_API_KEY;
const zone = process.env.BRIGHTDATA_SERP_ZONE;
if (!key || !zone) {
  console.error("missing BRIGHTDATA_API_KEY / BRIGHTDATA_SERP_ZONE");
  process.exit(2);
}

const res = await fetch("https://api.brightdata.com/request", {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ zone, url: "https://www.google.com/search?q=pizza&gl=us", format: "json" }),
});

console.log("HTTP", res.status);
const text = await res.text();
let json;
try { json = JSON.parse(text); } catch { console.log(text.slice(0, 1000)); process.exit(0); }
console.log("top keys:", Object.keys(json));
for (const k of Object.keys(json)) {
  const v = json[k];
  if (Array.isArray(v)) console.log(`  ${k}: [array len=${v.length}, sample keys=${v[0] ? Object.keys(v[0]).join(",") : "—"}]`);
  else if (v && typeof v === "object") console.log(`  ${k}: { keys=${Object.keys(v).join(",")} }`);
  else console.log(`  ${k}:`, typeof v === "string" ? v.slice(0, 80) : v);
}
// First organic-like entry
const candidate = json.organic || json.organic_results || json.results || json.items || json.serp || json.data;
if (Array.isArray(candidate) && candidate[0]) console.log("\nfirst entry sample:", JSON.stringify(candidate[0], null, 2).slice(0, 500));
