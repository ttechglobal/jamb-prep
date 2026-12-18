import { supabase } from "@/lib/supabase/client";

/** Asks the server to send the welcome email. Fire and forget: the server sends it once per student and ignores phone sign-ins. */
export function requestWelcomeEmail() {
  void supabase()
    .auth.getSession()
    .then(({ data }) => {
      const token = data.session?.access_token;
      if (token) void fetch("/api/email/welcome", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    });
}
