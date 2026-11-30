/** Shapes the admin panels share between the server actions and the screens. */
export interface UserPanel {
  user: {
    id: string;
    name: string | null;
    email: string | null;
    joined: string;
    last_sign_in: string | null;
    target: number | null;
    xp: number;
    streak: number;
    sessions: number;
    questions: number;
    subjects: Record<string, { answered: number; correct: number }>;
    reminders: boolean;
  };
  recent: { mode: string; status: string; started_at: string; total: number; answered: number | null; accuracy: number | null; utme_score: number | null }[];
  premium_until: string | null;
  payments: { amount_kobo: number; paid_at: string }[];
}

export interface AmbassadorPanel {
  people: { id: string; name: string | null; email: string | null; joined: string; paid_kobo: number }[];
  payouts: { id: string; amount_kobo: number; status: "requested" | "paid"; requested_at: string; paid_at: string | null; note: string | null }[];
}

export type PanelResult<T> = { data: T; error?: undefined } | { data?: undefined; error: string };
