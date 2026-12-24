/**
 * Apps in the menu of a message or member ("Apps" → "Report message"). Discord allows five of each,
 * apart from the 100 slash commands.
 */
import {
  ActionRowBuilder, ApplicationCommandType, ApplicationIntegrationType, ContextMenuCommandBuilder, InteractionContextType, ModalBuilder,
  TextInputBuilder, TextInputStyle, type ContextMenuCommandInteraction, type ModalActionRowComponentBuilder,
} from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { modSetup } from '@/systems/moderation/cases'

export interface ContextMenu {
  data: ContextMenuCommandBuilder
  execute(interaction: ContextMenuCommandInteraction): Promise<void>
}

const menu = (name: string, type: ApplicationCommandType.Message | ApplicationCommandType.User) =>
  new ContextMenuCommandBuilder().setName(name).setType(type).setContexts(InteractionContextType.Guild).setIntegrationTypes(ApplicationIntegrationType.GuildInstall)

/** Ask why in a form. The answer is handled by the moderation system, under "mod:reportform". */
async function askWhy(i: ContextMenuCommandInteraction, userId: string, messageId: string) {
  if (!i.inCachedGuild()) throw new CommandError('This only works in a server.')
  const { settings } = await modSetup(i.guildId)
  if (!settings.enabled || !settings.reports.enabled) throw new CommandError('Reports are off in this server.')
  const why = new TextInputBuilder().setCustomId('reason').setLabel('What did they do?').setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true)
  await i.showModal(
    new ModalBuilder().setCustomId(`mod:reportform:${userId}:${messageId}`).setTitle('Report to the staff').addComponents(new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(why)),
  )
}

export const contextMenus: ContextMenu[] = [
  {
    data: menu('Report message', ApplicationCommandType.Message),
    execute: async (i) => {
      if (!i.isMessageContextMenuCommand()) return
      await askWhy(i, i.targetMessage.author.id, i.targetMessage.id)
    },
  },
  {
    data: menu('Report member', ApplicationCommandType.User),
    execute: async (i) => {
      if (!i.isUserContextMenuCommand()) return
      await askWhy(i, i.targetUser.id, '0')
    },
  },
]
