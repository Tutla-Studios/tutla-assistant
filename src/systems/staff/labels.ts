/** How staff events are described. Also used in the browser. */

/** What each kind of event is called in the log. */
export const EVENT_LABELS: Record<string, string> = {
  promote: 'Promoted',
  demote: 'Demoted',
  loa: 'Went on leave',
  loaEnd: 'Came back from leave',
  loaRequest: 'Asked for leave',
  award: 'Won an award',
  review: 'Was reviewed',
  onboarded: 'Finished onboarding',
  joined: 'Joined the staff',
  left: 'Left the staff',
  task: 'Did a task',
  settings: 'Changed the staff settings',
  roles: 'Changed the staff roles',
  banLimit: 'Hit the limit on bans',
  clockIn: 'Went on duty',
  clockOut: 'Went off duty',
  note: 'Got a note from an admin',
}

/** One line about an event, for the history on the dashboard. */
export function EVENT_TEXT(kind: string, data: Record<string, unknown>): string {
  const label = EVENT_LABELS[kind] ?? kind
  if (kind === 'promote' || kind === 'demote') return `${label}: ${String(data.fromName || 'nothing')} → ${String(data.toName || 'nothing')} (${String(data.points ?? 0)} points)`
  if (kind === 'review') return `${label}: ${'★'.repeat(Number(data.rating) || 0)} (${String(data.source ?? '')})`
  if (kind === 'award') return `${label} with ${String(data.points ?? 0)} points`
  if (kind === 'loa') return `${label}${data.days ? ` for ${String(data.days)} days` : ''}`
  return label
}
