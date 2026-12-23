'use client'

import { Button, Input } from '@tutla/design'
import { useState } from 'react'
import { embedMessage } from '@/lib/messages/message-spec'
import { Items } from '@/website/dashboard/items'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, row, stack, Status, useAction } from '@/website/dashboard/ui'
import { postEmbed, removeEmbed, updateEmbed } from './actions'

function EmbedForm({ item, close, serverId, channels, values }: FeatureProps & { item: FeatureProps['embeds'][number] | null; close: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [message, setMessage] = useState(item?.message ?? embedMessage({ title: 'New embed', description: 'Write something here.' }))
  const [channel, setChannel] = useState('')
  const saving = useAction()
  const sending = useAction()
  const pending = saving.pending || sending.pending
  const renamed = !!item && name.trim() !== item.name
  return (
    <div style={stack}>
      <MessageEditor
        context="embed"
        values={values}
        value={message}
        disabled={pending}
        onChange={(m) => {
          saving.clear()
          sending.clear()
          setMessage(m)
        }}
      />
      <div style={columns(280)}>
        <div style={stack}>
          <Pick label="Send to" value={channel} options={channels} disabled={pending} none="Choose a channel" onChange={setChannel} />
          <div style={row}>
            <Button size="sm" disabled={pending || !channel} onClick={() => sending.run(() => postEmbed(serverId, channel, message))}>{sending.pending ? 'Sending…' : 'Send'}</Button>
            <Status
              result={sending.result}
              done={<>Sent{sending.result?.ok && sending.result.url && <>. <a href={sending.result.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>Open it</a></>}</>}
            />
          </div>
        </div>
        <div style={stack}>
          <Input label="Name" hint={renamed ? 'With another name, it is saved as a copy.' : 'To find it again.'} value={name} maxLength={60} disabled={pending} onChange={(e) => setName(e.target.value)} />
          <div style={row}>
            <Button size="sm" disabled={pending || !name.trim()} onClick={() => saving.run(() => updateEmbed(serverId, name, message), item ? undefined : close)}>{saving.pending ? 'Saving…' : 'Save'}</Button>
            {!item && <Button size="sm" variant="ghost" disabled={pending} onClick={close}>Cancel</Button>}
            <Status result={saving.result} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function Embeds(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Make a message with an embed, and send it as Tutla Assistant. Saved ones can also be sent in Discord with <code>/embed send</code>.</Intro>
      <Items
        items={props.embeds}
        name={(e) => e.name}
        describe={(e) => (e.message.embed?.title || e.message.content || e.message.embed?.description || '').slice(0, 100)}
        form={(item, close) => <EmbedForm {...props} item={item} close={close} />}
        add="New embed"
        empty="There are no saved embeds yet."
        remove={(id) => removeEmbed(props.serverId, id)}
      />
    </div>
  )
}
