-- Nur lokal (supabase db reset): Edge-Function-URL für den Cron im Vault hinterlegen.
select vault.create_secret('http://kong:8000/functions/v1', 'clippilot_functions_url', 'Basis-URL der Edge Functions (lokal)');
