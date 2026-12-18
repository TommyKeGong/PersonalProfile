import type { ChatContext, ChatResponse, RecentSource } from '../../types/aiAssistant'

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

function excerpt(text: string | null | undefined, limit: number): string | undefined {
  const value = text?.trim().replace(/\s+/g, ' ').slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '')
  return value || undefined
}

// Corrections start without inherited context; standalone new questions are independently
// classified by the backend. These phrases control state and never generate a reply.
export function isExplicitTopicChange(question: string): boolean {
  return /^(?:(?:actually|instead|correction|new topic|different question|i meant|i mean|not that (?:paper|project)|let['’]s switch)\b|(?:其实|我指的(?:是)?|我的意思是|不是|不对|更正|换个话题|换个问题|换一(?:篇|个)))/iu.test(question.trim())
}

function isShortAcknowledgment(question: string): boolean {
  // Only recognized low-information turns may keep an earlier factual anchor.
  const normalized = question.trim().replace(/[.!?。！？]+$/u, '').toLowerCase()
  return /^(?:hi|hello|hey|thanks|thank you|ok|okay|got it|makes sense|明白(?:了)?|懂了|知道了|好的|好|谢谢(?:你)?|你好)$/u.test(normalized)
}

function carrySource(
  response: ChatResponse, question: string, requestContext?: ChatContext,
): RecentSource | undefined {
  if (!requestContext || isExplicitTopicChange(question) || (
    response.conversation_kind !== 'product_help' && !isShortAcknowledgment(question)
  )) return undefined

  if ('source_id' in requestContext) return {
    source_id: requestContext.source_id, chunk_id: requestContext.chunk_id, remaining: 2,
  }
  if ('previous_question' in requestContext && requestContext.recent_source?.remaining === 2) return {
    source_id: requestContext.recent_source.source_id,
    chunk_id: requestContext.recent_source.chunk_id,
    remaining: 1,
  }
}

/** A short dialogue excerpt and one recent source pointer do not become evidence. */
export function contextFromAnswer(
  response: ChatResponse, previousQuestion?: string, requestContext?: ChatContext,
): ChatContext | undefined {
  if (response.status === 'insufficient_evidence' && (
    response.clarification === 'paper_method' ||
    response.clarification === 'project_method' ||
    response.clarification === 'topic_method'
  )) return { pending: response.clarification }
  if (
    (response.status === 'conversation' || response.status === 'insufficient_evidence') &&
    (response.conversation_kind === 'product_help' ||
      response.conversation_kind === 'conversation' ||
      response.conversation_kind === 'clarification')
  ) {
    const prior = excerpt(previousQuestion, 180)
    if (prior) {
      const context: Extract<ChatContext, { previous_question: string }> = { previous_question: prior }
      // Only carry natural, ungrounded conversational responses; never facts, citations,
      // provider errors, no-match warnings, or an open-ended transcript.
      if (response.status === 'conversation' && response.citations.length === 0) {
        const reply = excerpt(response.answer, 240)
        if (reply) {
          context.previous_reply = reply
          const recent = carrySource(response, prior, requestContext)
          if (recent) context.recent_source = recent
          if (requestContext && 'previous_question' in requestContext) {
            context.earlier_question = excerpt(requestContext.previous_question, 180)
          }
        }
      }
      return context
    }
  }
  if (response.status !== 'answered' || response.citations.length === 0) return
  const first = response.citations[0]
  const key = (item: typeof first) => item.publication_id
    ? 'publication:' + item.publication_id
    : 'source:' + item.source_id
  if (!response.citations.every((item) => key(item) === key(first))) return
  if (
    !SAFE_ID.test(first.source_id) || first.source_id.length > 96 ||
    !SAFE_ID.test(first.chunk_id) || first.chunk_id.length > 128
  ) return
  return { source_id: first.source_id, chunk_id: first.chunk_id }
}
