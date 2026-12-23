/**
 * Thrown for expected, user-facing failures (bad input, missing config, upstream API down).
 * interactionCreate shows the message to the user instead of the generic error.
 */
export class CommandError extends Error {}
