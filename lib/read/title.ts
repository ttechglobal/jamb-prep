/**
 * Lesson titles often carry a long tail ("Protons, neutrons, electrons: atomic number, mass number and isotopes").
 * Lists show only the part before the colon; the lesson itself shows the full title.
 */
export function shortTitle(title: string): string {
  const cut = title.indexOf(":");
  return cut >= 3 ? title.slice(0, cut).trim() : title;
}
