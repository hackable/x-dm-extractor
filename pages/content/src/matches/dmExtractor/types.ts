export interface ExtractedMessage {
  messageId: string;
  threadId: string;
  messageText: string;
  timestamp: string;
  messageType: 'sent' | 'received';
}

export interface ExtractedDM {
  threadId: string;
  threadUrl: string;
  conversationStarter?: {
    name: string;
    handle: string;
    profileUrl: string;
  };
  messages: ExtractedMessage[];
  totalMessages: number;
  timestamp: string;
  linkedinUrl?: string;
  confidence?: number;
  source: 'x_dm';
  ingestedAt: string;
}

export interface MessageSender {
  name: string;
  handle: string;
  profileUrl?: string;
}

export interface ExtractionStatus {
  isExtracting: boolean;
  threadCount: number;
  lastSync?: string;
  errors?: string[];
}

export interface EnrichmentResult {
  linkedinUrl?: string;
  confidence: number;
  searchQuery: string;
  alternativeUrls?: string[];
}
