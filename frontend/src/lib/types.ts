export type MetricCard = {
  label: string;
  value: string;
  change: string;
};

export type Lead = {
  id: string;
  source_chat_title: string;
  sender_name: string;
  sender_username?: string | null;
  message_text: string;
  matched_keyword: string;
  status: string;
  estimated_budget?: string | null;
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

