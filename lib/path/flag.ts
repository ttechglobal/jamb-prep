/**
 * The study path is on for everyone. It used to ship dark and only showed when NEXT_PUBLIC_PATH was "on", which
 * is set on a developer machine but is easy to miss on the host, so the live app lost its path. It is now off only
 * if NEXT_PUBLIC_PATH is set to "off" at build time. Partners stay hidden until NEXT_PUBLIC_PARTNERS="on".
 */
export const PATH_ENABLED = process.env.NEXT_PUBLIC_PATH !== "off";
/** Where "home" is: the path when it is on, else the practice page. Logos, sign-in and the installed app open here. */
export const HOME_HREF = PATH_ENABLED ? "/path" : "/practice";
export const PARTNERS_VISIBLE = process.env.NEXT_PUBLIC_PARTNERS === "on";
