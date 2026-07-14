export type AdminUser = {
  email: string;
};

export type TelegramStatus = {
  bot_token_configured: boolean;
  webhook_secret_configured: boolean;
  owner_user_id_configured: boolean;
  profile_mode_enabled: boolean;
  profile_api_configured: boolean;
  profile_session_authorized: boolean;
};

export type MetricCard = {
  label: string;
  value: string;
  change: string;
};

export type Lead = {
  id: string;
  source_chat_title: string;
  source_chat_id?: string | null;
  source_message_id?: string | null;
  source_url?: string | null;
  source_type: "incoming" | "outreach";
  sender_name: string;
  sender_username?: string | null;
  message_text: string;
  matched_keyword: string;
  status: string;
  estimated_budget?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  detected_at: string;
};

export type Project = {
  id: string;
  client_name: string;
  title: string;
  status: string;
  deadline?: string | null;
  agreed_price: string;
  paid_amount: string;
  tracked_minutes: number;
};

export type Goal = {
  id: string;
  title: string;
  target_amount: string;
  saved_amount: string;
  currency: string;
};

export type Keyword = {
  id: string;
  phrase: string;
  group?: string | null;
  is_active: boolean;
};

export type OutreachSettings = {
  enabled: boolean;
  template: string;
  templates: Record<string, string>;
};

export type TelegramInboxMessage = {
  id: string;
  chat_id: string;
  chat_title: string;
  message_id?: string | null;
  sender_id?: string | null;
  sender_name: string;
  sender_username?: string | null;
  text: string;
  message_date: string;
  processed_as_lead: boolean;
};
