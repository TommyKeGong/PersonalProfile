export interface ChatCitation {
  source_id: string
  title: string
  url: string | null
  chunk_id: string
  original_pages?: string | null
  publication_id?: string | null
  publication_status?: string | null
  authors?: string[] | null
}

export type ClarificationGoal = 'paper_method' | 'project_method' | 'topic_method'

export type SourcePointer = { source_id: string; chunk_id: string }
export type RecentSource = SourcePointer & { remaining: 1 | 2 }

export type ChatContext =
  | SourcePointer
  | { pending: ClarificationGoal }
  | {
      previous_question: string
      previous_reply?: string
      earlier_question?: string
      recent_source?: RecentSource
    }

export interface ChatRequest {
  question: string
  context?: ChatContext
}

export interface ChatResponse {
  answer: string | null
  citations: ChatCitation[]
  status: 'answered' | 'insufficient_evidence' | 'provider_error' | string
  provider: string
  retrieved_count: number
  clarification?: ClarificationGoal | null
  conversation_kind?: 'product_help' | 'conversation' | 'clarification' | null
}

export interface AIAssistantConfig {
  apiBaseUrl?: string
  enabled: boolean
}
