export type PlatformStats = {
  total_users: number;
  active_today: number;
  total_conversations: number;
  total_messages: number;
  bot_connected: number;
  weekly_stats: {
    date: string;
    active_users: number;
    new_users: number;
    new_messages: number;
    new_conversations: number;
  }[];
};

export type PlatformUser = {
  id: string;
  telegram_id: string;
  username: string | null;
  full_name: string;
  is_active: boolean;
  bot_connected: boolean;
  last_active_at: string | null;
  registered_at: string | null;
};

export type BotMemoryEntry = {
  id: string;
  user_telegram_id: string;
  user_name: string;
  user_username: string | null;
  chat_title: string;
  message_text: string;
  bot_reply_text: string | null;
  message_date: string;
  is_outgoing: boolean;
  analyzed: boolean;
  extracted_keywords: string | null;
  sentiment: string | null;
  category: string | null;
  intent: string | null;
  language: string | null;
};

export type BotConversation = {
  id: string;
  user_telegram_id: string;
  user_name: string;
  user_username: string | null;
  chat_title: string;
  message_count: number;
  started_at: string;
  last_message_at: string;
  is_completed: boolean;
  summary: string | null;
  outcome: string | null;
  topics: string | null;
  lead_status: string | null;
};

export type SimilarResult = {
  similarity: number;
  user_name: string;
  message_text: string;
  bot_reply: string | null;
  category: string | null;
  intent: string | null;
  message_date: string;
};

export type MemoryCategories = {
  categories: { category: string; count: number; percentage: number }[];
  total: number;
};

export type DailyStatsRecord = {
  date: string;
  total_users: number;
  active_users: number;
  new_users: number;
  total_conversations: number;
  new_conversations: number;
  total_messages: number;
  new_messages: number;
  bot_connected_count: number;
};
