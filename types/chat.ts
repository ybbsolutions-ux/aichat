// types/chat.ts
export type MessageRole = "user" | "assistant";

export type Attachment = {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
};

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: Date;
  attachments?: Attachment[];
}
