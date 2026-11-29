import React from 'react'
import ChatMessages from './ChatMessages'
import ChatInputArea from './ChatInputArea'

export default function ChatTab({
  messages,
  loading,
  error,
  input,
  hasNode,
  contextMeta = null,
  onInputChange,
  onSend,
  onQuickSend,
  onRetry
}) {
  return (
    <>
      <ChatMessages
        messages={messages}
        loading={loading}
        error={error}
        hasNode={hasNode}
        onQuickSend={onQuickSend}
        onRetry={onRetry}
      />
      <ChatInputArea
        input={input}
        loading={loading}
        contextMeta={contextMeta}
        onInputChange={onInputChange}
        onSend={onSend}
      />
    </>
  )
}
