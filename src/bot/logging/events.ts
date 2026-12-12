/** Every event that can be logged. Adding one here adds it to the dashboard and to /logging. Also runs in the browser. */

export interface LogEvent {
  key: string
  label: string
  group: string
  /** Happens so often that it only gets logged when asked for. */
  noisy?: boolean
}

const group = (name: string, events: [key: string, label: string, noisy?: 'noisy'][]): LogEvent[] =>
  events.map(([key, label, noisy]) => ({ key, label, group: name, noisy: !!noisy }))

export const LOG_EVENTS: readonly LogEvent[] = [
  ...group('Messages', [
    ['message_delete', 'Message deleted'],
    ['message_edit', 'Message edited'],
    ['image_delete', 'Image deleted'],
    ['message_bulk_delete', 'Messages bulk deleted'],
    ['invite_posted', 'Invite link posted'],
    ['message_pin', 'Message pinned or unpinned'],
    ['reactions_clear', 'Reactions cleared'],
  ]),
  ...group('Moderation', [
    ['mod_command', 'Moderator command used'],
    ['member_ban', 'Member banned'],
    ['member_unban', 'Member unbanned'],
    ['member_kick', 'Member kicked'],
    ['member_timeout', 'Member timed out'],
    ['member_timeout_end', 'Timeout removed'],
    ['automod_action', 'AutoMod stopped a message'],
  ]),
  ...group('Members', [
    ['member_join', 'Member joined'],
    ['member_leave', 'Member left'],
    ['member_role_add', 'Role given to a member'],
    ['member_role_remove', 'Role taken from a member'],
    ['nickname_change', 'Nickname changed'],
    ['username_change', 'Username or display name changed', 'noisy'],
    ['avatar_change', 'Avatar changed', 'noisy'],
    ['member_boost', 'Member started boosting'],
    ['member_unboost', 'Member stopped boosting'],
    ['member_verified', 'Member passed the rules screening', 'noisy'],
    ['bot_add', 'Bot added'],
  ]),
  ...group('Roles', [
    ['role_create', 'Role created'],
    ['role_delete', 'Role deleted'],
    ['role_update', 'Role updated'],
  ]),
  ...group('Channels', [
    ['channel_create', 'Channel created'],
    ['channel_update', 'Channel updated'],
    ['channel_delete', 'Channel deleted'],
    ['thread_create', 'Thread created', 'noisy'],
    ['thread_update', 'Thread updated', 'noisy'],
    ['thread_delete', 'Thread deleted'],
    ['webhook_update', 'Webhooks changed'],
  ]),
  ...group('Emojis and sounds', [
    ['emoji_create', 'Emoji created'],
    ['emoji_update', 'Emoji renamed'],
    ['emoji_delete', 'Emoji deleted'],
    ['sticker_create', 'Sticker created'],
    ['sticker_update', 'Sticker updated'],
    ['sticker_delete', 'Sticker deleted'],
    ['sound_create', 'Soundboard sound created'],
    ['sound_update', 'Soundboard sound updated'],
    ['sound_delete', 'Soundboard sound deleted'],
  ]),
  ...group('Voice', [
    ['voice_join', 'Joined a voice channel'],
    ['voice_leave', 'Left a voice channel'],
    ['voice_move', 'Moved to another voice channel'],
    ['voice_mod', 'Server muted or deafened'],
    ['voice_stream', 'Started or stopped streaming or video', 'noisy'],
    ['stage_start', 'Stage started'],
    ['stage_end', 'Stage ended'],
  ]),
  ...group('Server', [
    ['server_update', 'Server settings changed'],
    ['invite_create', 'Invite created'],
    ['invite_delete', 'Invite deleted'],
    ['integrations_update', 'Integrations changed'],
    ['event_create', 'Scheduled event created'],
    ['event_update', 'Scheduled event updated'],
    ['event_delete', 'Scheduled event deleted'],
    ['automod_rule', 'AutoMod rule created, updated or deleted'],
  ]),
]

export const LOG_GROUPS = [...new Set(LOG_EVENTS.map((e) => e.group))]

export const findLogEvent = (key: string) => LOG_EVENTS.find((e) => e.key === key)

/** "on" logs to the default channel, "off" never logs, anything else is a channel ID. */
export type EventSetting = string

export const eventSetting = (event: LogEvent, events: Record<string, EventSetting>): EventSetting => events[event.key] ?? (event.noisy ? 'off' : 'on')
