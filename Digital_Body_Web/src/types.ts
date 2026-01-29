export interface ChatMessage {
  role: 'user' | 'server';
  content: string;
  type?: 'text' | 'audio';
  audioUrl?: string;
}