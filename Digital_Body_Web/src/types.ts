export interface Memory {
  id: number
  content: string
  source: 'manual' | 'chat'
  topics?: string[]
  created_at: string
  updated_at: string
}

export const moods = {
  happy: '开心', neutral: '平静', angry: '生气', sad: '难过', surprised: '惊喜', relaxed: '放松',
}
export type Mood = { label: keyof typeof moods, score: number }
export const modes = { offline: '离线记忆', local: '本地模型', cloud: '云端模型' }
export type Mode = keyof typeof modes
export interface Profile {
  guest: boolean
  username: string
  ai_name: string
  ai_persona: string
  mood: Mood
  mode: Mode
  modes: Mode[]
  asr: boolean
  tts: boolean
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  sources?: Memory[]
  created_at?: string
  proactive?: boolean
}

export type Reply =
  | { type: 'asr_result', text: string }
  | { type: 'text_delta', text: string }
  | { type: 'audio_stream', audio: string }
  | { type: 'text', text: string, sources?: Memory[], mood: Mood, mode: Mode, proactive?: boolean }

export type AuthData = { username: string, password: string, ai_name?: string, ai_persona?: string }
export type ProfileData = Pick<Profile, 'ai_name' | 'ai_persona' | 'mode'>
export type SendMessage = (type: 'chat' | 'audio', content: string) => void
export type MemoAction = 'edit_memory' | 'delete_memory' | 'add_memory'
export type MemoData = { id?: number, content?: string }
