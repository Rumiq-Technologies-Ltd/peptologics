import { z } from "zod";

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 60;

/** The text typed into the palette: trimmed, 2 to 60 characters. Checked again on the server. */
export const searchQuerySchema = z
  .string({ error: "Type at least 2 characters to search." })
  .trim()
  .min(SEARCH_MIN_LENGTH, "Type at least 2 characters to search.")
  .max(SEARCH_MAX_LENGTH, "Use 60 characters or fewer to search.");
