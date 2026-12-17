// newsletters.date is text in two formats ("2025-11-16" and "December 14, 2026"), so the database
// can't sort it by time and a bare ISO date would show as the day before in US time zones.
export const parseNewsletterDate = (date: string) =>
  new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date);

export const newestFirst = (a: { id: number; date: string }, b: { id: number; date: string }) =>
  parseNewsletterDate(b.date).getTime() - parseNewsletterDate(a.date).getTime() || b.id - a.id;
