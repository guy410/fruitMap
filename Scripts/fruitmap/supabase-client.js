import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://zjosbenftvlirjtteeat.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_7Ck-Cx5rzEvLQgofwcXpTw_uMgHFeje";

const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  // We need auth to persist across pages (e.g. MapDemo.html -> AddFruit.html).
  auth: { persistSession: true },
});

window.FruitMapSupabase = {
  url: SUPABASE_URL,
  anonKey: SUPABASE_ANON_KEY,
  client,
};
