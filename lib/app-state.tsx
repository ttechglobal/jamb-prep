"use client";

import { claimMock, guestMockTicket } from "@/lib/quiz/month";
import type { AuthError, Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { clearUserCache } from "@/lib/cache";
import { data } from "@/lib/data";
import { clearBank } from "@/lib/offline/bank";
import { clearSaved, readSaved, storedMember, writeSaved } from "@/lib/offline/saved";
import { ROUNDS_SENT } from "@/lib/offline/upload";
import { emptyProgress } from "@/lib/game/rules";
import { releaseReminders } from "@/lib/pwa/push";
import { orgPath, savedOrg } from "@/lib/organisations/client";
import { savedInvite } from "@/lib/partners/client";
import { cleanReferralCode } from "@/lib/referral/client";
import { currentSession, supabase } from "@/lib/supabase/client";
import type { PlayerProgress, Profile } from "@/lib/types";

interface Account {
  email: string;
}

export type RegisterResult = "ready" | "confirm_email";

/** What is kept on the device so a student's app opens at once, with or without internet. */
interface Kept {
  account: Account;
  profile: Profile;
  progress: PlayerProgress;
}

interface AppState {
  hydrated: boolean;
  /** Null for guests, who are anonymous users until they register. */
  account: Account | null;
  profile: Profile | null;
  isGuest: boolean;
  progress: PlayerProgress;
  setProgress(progress: PlayerProgress): void;
  register(email: string, password: string, referralCode?: string | null, phone?: string | null): Promise<RegisterResult>;
  login(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  saveProfile(profile: Profile): Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

function friendlyAuthError(error: AuthError) {
  const code = error.code ?? "";
  if (code === "invalid_credentials") return "That phone number, email or password is incorrect.";
  if (code === "email_not_confirmed") return "Confirm your email first, using the link we sent you.";
  if (code === "email_exists" || code === "user_already_exists") return "That phone number or email already has an account. Sign in instead.";
  if (code === "weak_password") return "Choose a stronger password.";
  if (code.includes("rate_limit")) return "Too many attempts. Wait a few minutes and try again.";
  return "That didn't work. Check your connection and try again.";
}

const redirectTo = (path: string) => `${window.location.origin}${path}`;

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [progress, setProgress] = useState<PlayerProgress>(emptyProgress);
  // Token refreshes also fire auth events. Only a different user needs a reload.
  const loaded = useRef<string | null | undefined>(undefined);

  const load = useCallback(async (session: Session | null) => {
    // No session but a sign-in still stored means it could not be refreshed for lack of network. A real
    // sign-out, or a rejected sign-in, removes it. Keep the student where they are.
    if (!session && storedMember()) {
      loaded.current = undefined;
      return;
    }
    const key = session ? `${session.user.id}:${session.user.is_anonymous}` : null;
    if (loaded.current === key) return;
    loaded.current = key;

    const member = session && !session.user.is_anonymous ? session.user : null;
    setAccount(member ? { email: member.email ?? "" } : null);
    if (!session) {
      clearSaved();
      // A sign-in that ended on its own keeps rounds not yet sent, for when they sign in again.
      void clearBank();
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const [nextProgress, nextProfile] = await Promise.all([data.getProgress(), member ? data.getProfile() : null]);
        setProgress(nextProgress);
        setProfile(nextProfile);
        setHydrated(true);
        if (member && nextProfile) writeSaved("account", { account: { email: member.email ?? "" }, profile: nextProfile, progress: nextProgress } satisfies Kept);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    // Stay unhydrated rather than sending a returning student back through setup.
    loaded.current = undefined;
    // With the kept copy already on screen there is nothing to tell them: the offline line says it.
    if (!readSaved("account")) toast.error("Couldn't load your account. Check your connection and refresh.");
  }, []);

  useEffect(() => {
    let cancelled = false;
    // The kept copy goes on screen first; the server's answer replaces it when it arrives.
    const kept = readSaved<Kept>("account")?.value;
    if (kept) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the copy is kept in the browser
      setAccount(kept.account);
      setProfile(kept.profile);
      setProgress(kept.progress);
      setHydrated(true);
    }
    const reload = () =>
      void currentSession().then((session) => {
        if (cancelled) return;
        clearUserCache();
        loaded.current = undefined;
        void load(session);
      });
    window.addEventListener("online", reload);
    // Rounds played offline have reached the account, so XP and the streak are read again.
    window.addEventListener(ROUNDS_SENT, reload);
    currentSession().then((session) => {
      if (!cancelled) void load(session);
    });
    const { data: listener } = supabase().auth.onAuthStateChange((event, session) => {
      // Saved answers belong to whoever was signed in. A refreshed token is the same person, so it keeps them.
      if (event !== "TOKEN_REFRESHED" && event !== "INITIAL_SESSION") clearUserCache();
      // Supabase holds a lock during this callback, so its own calls must wait until it ends.
      setTimeout(() => void load(session), 0);
    });
    return () => {
      cancelled = true;
      window.removeEventListener("online", reload);
      window.removeEventListener(ROUNDS_SENT, reload);
      listener.subscription.unsubscribe();
    };
  }, [load]);

  const value = useMemo<AppState>(
    () => ({
      hydrated,
      account,
      profile,
      isGuest: account === null,
      progress,
      setProgress,

      async register(email, password, referralCode, phone) {
        const auth = supabase().auth;
        const session = await currentSession();
        // Someone joining an organisation comes back to its page, wherever the confirmation link is opened.
        const org = savedOrg();
        const options = { emailRedirectTo: redirectTo(org ? orgPath(org) : "/onboarding") };
        // A friend's invite goes into the account itself, so it still works when the confirmation link
        // is opened on another browser or in an email app, where this device's storage is out of reach.
        const invite = savedInvite();
        // A referral code goes in the same way. The database reads it from the account and records who brought
        // this student in, so it holds on the mobile app and any other device too.
        const referral = cleanReferralCode(referralCode);
        // The phone number, when given, rides along the same way, so the team can reach the student.
        const inviteData = invite || referral || phone ? { ...(invite ? { invite_code: invite } : {}), ...(referral ? { referral_code: referral } : {}), ...(phone ? { phone } : {}) } : undefined;

        // Upgrades the guest in place, so practice done before registering is kept.
        if (session?.user.is_anonymous) {
          const { data: updated, error } = await auth.updateUser({ email, password, data: inviteData }, options);
          if (error) throw new Error(friendlyAuthError(error), { cause: error.code });
          if (updated.user.is_anonymous || updated.user.new_email) return "confirm_email";
          const { data: refreshed } = await auth.refreshSession();
          await load(refreshed.session);
          return "ready";
        }

        const { data: created, error } = await auth.signUp({ email, password, options: { ...options, data: inviteData } });
        if (error) throw new Error(friendlyAuthError(error), { cause: error.code });
        if (!created.session) return "confirm_email";
        await load(created.session);
        return "ready";
      },

      async login(email, password) {
        // A guest who sat a mock takes it into the account they are signing in to.
        const before = await currentSession();
        const ticket = before?.user.is_anonymous ? await guestMockTicket() : null;
        const { data: signedIn, error } = await supabase().auth.signInWithPassword({ email, password });
        if (error) throw new Error(friendlyAuthError(error));
        if (ticket) await claimMock(ticket);
        await load(signedIn.session);
      },

      async signOut() {
        await releaseReminders();
        await supabase().auth.signOut({ scope: "local" });
        clearSaved();
        // Signing out was their choice, and they were told if rounds were still waiting.
        await clearBank(true);
        clearUserCache();
        await load(null);
        setProfile(null);
        setProgress(emptyProgress());
      },

      async saveProfile(next) {
        await data.saveProfile(next);
        // Premium can be on before setup is finished (a sponsored place), so the first save reads it back.
        const saved = profile ? null : await data.getProfile().catch(() => null);
        setProfile({ ...next, premiumUntil: next.premiumUntil ?? profile?.premiumUntil ?? saved?.premiumUntil ?? null, trialUntil: next.trialUntil ?? profile?.trialUntil ?? saved?.trialUntil ?? null, desiredCourse: next.desiredCourse ?? profile?.desiredCourse ?? saved?.desiredCourse ?? null });
      },
    }),
    [hydrated, account, profile, progress, load],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
