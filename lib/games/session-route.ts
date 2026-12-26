/**
 * A game being played, as opposed to a list of games. While a game is on, the header and the bottom bar
 * go away so nothing pulls the student out of it. The lists (/games, /games/maths, a topic's levels) keep them.
 */
const SESSION = [/^\/games\/concord\/[^/]+/, /^\/games\/play\/[^/]+\/[^/]+/, /^\/games\/maths\/[^/]+\/[^/]+/, /^\/games\/exl\/[^/]+/];

export const isGameSession = (pathname: string) => SESSION.some((re) => re.test(pathname));

/**
 * Reading a lesson. Like a game, it takes the whole screen: no sidebar, no header, no bottom bar. The Read hub and a
 * subject's topic list (/read/subject/...) keep them.
 */
export const isReadingSession = (pathname: string) => /^\/read\/(?!subject(\/|$))[^/]+/.test(pathname);

/** The moments that stand alone: the new plan, a finished week, and the Premium page. */
const isMoment = (pathname: string) => /^\/(plan\/(ready|done)|upgrade)$/.test(pathname);

/** Any page that takes over the screen. */
/** The monthly mock inside the app: no bars on a phone, so the mock has the whole screen. */
export const isMockPage = (pathname: string) => /^\/community\/mock/i.test(pathname);

export const isFocusedPage = (pathname: string) => isGameSession(pathname) || isReadingSession(pathname) || isMoment(pathname);