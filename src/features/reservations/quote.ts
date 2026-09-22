import type { StayCalc } from "./pricing";

export type QuoteSelection = { checkIn: string; checkOut: string; guests: number };
export type RevisedQuote = QuoteSelection & { stay: StayCalc };

/** A revision belongs to one selection, never to the whole form session. */
export function applicableRevision(revision: RevisedQuote | undefined, selection: QuoteSelection) {
  return revision && revision.checkIn === selection.checkIn &&
    revision.checkOut === selection.checkOut && revision.guests === selection.guests
    ? revision : undefined;
}
