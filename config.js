// Public settings for optional accounts. Both values are public by design (the anon key is protected
// by row level security), so it is fine to commit them. NEVER put a service key in this file.
// If either value is empty, all account features are hidden and the site works as a guest-only site.
window.CN_CONFIG = { SUPABASE_URL: "", SUPABASE_ANON_KEY: "" };
