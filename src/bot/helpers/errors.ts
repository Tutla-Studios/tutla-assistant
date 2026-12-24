/**
 * Thrown for expected, user-facing failures (bad input, missing config, upstream API down).
 * interactionCreate shows the message to the user instead of the generic error.
 */
export class CommandError extends Error {}

/** A text command used the wrong way. Servers can turn these answers off. */
export class UsageError extends CommandError {}
/** The member may not use the command. Servers can turn these answers off. */
export class PermissionError extends CommandError {}
/** The command is off here, by a command rule. Servers can turn these answers off. */
export class DisabledError extends CommandError {}
