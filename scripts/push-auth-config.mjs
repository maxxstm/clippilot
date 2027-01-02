// Setzt Auth-Einstellungen des gehosteten Supabase-Projekts über die Management API:
// Site-URL, erlaubte Weiterleitungen und die deutschen Mail-Vorlagen (mit 6-stelligem Code).
// Aufruf (CI): SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, APP_URL gesetzt → node scripts/push-auth-config.mjs
import { readFileSync } from 'node:fs';

const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: ref, APP_URL: appUrl } = process.env;
if (!token || !ref || !appUrl) {
  console.log('::warning::Auth-Konfiguration übersprungen (Token, Projekt oder APP_URL fehlt).');
  process.exit(0);
}
const origin = new URL(appUrl).origin;
const body = {
  site_url: origin,
  uri_allow_list: [`${origin}/**`, 'http://localhost:8081/**', 'clippilot://auth/callback'].join(','),
  mailer_subjects_magic_link: 'Dein Max-Media-AI-Login',
  mailer_templates_magic_link_content: readFileSync('supabase/templates/magic_link.html', 'utf8'),
  mailer_subjects_confirmation: 'Dein Max-Media-AI-Login',
  mailer_templates_confirmation_content: readFileSync('supabase/templates/confirmation.html', 'utf8'),
};
const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: 'PATCH',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
if (!res.ok) {
  console.error(`Auth-Konfiguration fehlgeschlagen: HTTP ${res.status} ${await res.text()}`);
  process.exit(1);
}
console.log(`Auth-Konfiguration gesetzt (Site-URL ${origin}).`);
