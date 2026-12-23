/** What the forms system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export interface FormQuestion {
  label: string
  type: 'short' | 'long' | 'choice'
  required: boolean
  choices: string[]
}

export interface FormConfig {
  id: number
  name: string
  enabled: boolean
  style: 'modal' | 'course'
  questions: FormQuestion[]
  submissionChannelId: string
  application: boolean
  roleIds: string[]
  reviewerRoleIds: string[]
  pingReviewers: boolean
  requiredRoleIds: string[]
  cooldownDays: number
  acceptMessage: MessageSpec
  rejectMessage: MessageSpec
  channelId: string | null
  message: MessageSpec
  button: string
  messageId: string | null
}

export type SubmissionStatus = 'open' | 'accepted' | 'rejected' | 'done'

export interface SubmissionEntry {
  id: number
  formId: number
  form: string
  userId: string
  username: string
  avatarUrl: string | null
  answers: { question: string; answer: string }[]
  status: SubmissionStatus
  reason: string | null
  reviewerName: string | null
  /** ISO */
  createdAt: string
  /** The message about it in Discord. */
  url: string | null
}

export const FORM_LIMITS = { questions: 25, label: 300, choices: 25, choice: 100, short: 300, long: 1500 } as const
