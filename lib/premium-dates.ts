const end = new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });

/** When the free days end, in Lagos: "Monday 4 January at 3:10 pm". */
export const freeDaysEnd = (until: string) => end.format(new Date(until));
