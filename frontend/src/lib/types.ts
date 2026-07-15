export type AdminUser = {
  email: string;
};

export type TelegramStatus = {
  bot_token_configured: boolean;
  webhook_secret_configured: boolean;
  owner_user_id_configured: boolean;
  bot_username?: string;
  profile_mode_enabled: boolean;
  profile_api_configured: boolean;
  profile_session_authorized: boolean;
  config_source?: string;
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
  reminder_at?: string | null;
};

export type Project = {
  id: string;
  client_name: string;
  title: string;
  status: string;
  deadline?: string | null;
  keyword_group?: string | null;
  agreed_price: string;
  paid_amount: string;
  paid_upfront: string;
  payment_type: string;
  tracked_minutes: number;
  delivery_date?: string | null;
  client_feedback?: string | null;
  client_rating?: number | null;
};

export type ProjectAnalytics = {
  total: number;
  active: number;
  completed: number;
  backlog: number;
  completed_revenue: number;
  active_revenue: number;
  expected_revenue: number;
  group_breakdown: { group: string; count: number; revenue: number }[];
  deadline_risk: { project_id: string; title: string; client: string; days_left: number; payment_pct: number; status: string }[];
  avg_delivery_days: number;
  avg_client_rating: number;
  completion_rate: number;
  revenue_per_project: number;
};

export type GoalAllocation = {
  id: string;
  goal_id: string;
  keyword_group: string | null;
  percentage: string;
};

export type Goal = {
  id: string;
  title: string;
  description?: string | null;
  target_amount: string;
  saved_amount: string;
  currency: string;
  deadline?: string | null;
  allocations: GoalAllocation[];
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

export type MonthlySummary = {
  month: string;
  income: number;
  expense: number;
};

export type AllocationResult = {
  goal_title: string;
  keyword_group: string;
  project: string;
  project_paid: number;
  percentage: number;
  amount: number;
};

export type ApplyAllocationsResponse = {
  total_allocated: number;
  goals_updated: number;
  allocations: AllocationResult[];
};

export type ScheduleItem = {
  id: string;
  title: string;
  description?: string | null;
  date: string;
  time?: string | null;
  status: string;
  project_id?: string | null;
  is_all_day: boolean;
  is_recurring: boolean;
  repeat_type?: string | null;
  repeat_interval: number;
  repeat_end_date?: string | null;
  repeat_days_of_week?: string | null;
  parent_id?: string | null;
  created_at?: string;
};

export type PaymentBreakdown = {
  projects: {
    project_id: string;
    project_title: string;
    client_name: string;
    status: string;
    paid_amount: number;
    agreed_price: number;
    remaining: number;
    payment_pct: number;
    tracked_hours: number;
    keyword_group?: string | null;
    payment_type: string;
    paid_upfront: number;
    client_payment_pct: number;
  }[];
  monthly: { month: string; income: number; expense: number }[];
  group_totals: {
    group: string;
    project_count: number;
    total_agreed: number;
    total_paid: number;
    total_remaining: number;
    paid_pct: number;
  }[];
  total_paid: number;
  total_remaining: number;
  total_agreed: number;
  total_projects: number;
  total_debt: number;
  overall_pct: number;
  paid_project_count: number;
  debt_project_count: number;
  fully_paid_count: number;
};

export type PortfolioItem = {
  id: string;
  title: string;
  description: string;
  client_name: string;
  keyword_group?: string | null;
  agreed_price: number;
  paid_amount: number;
  payment_type: string;
  paid_upfront: number;
  remaining: number;
  payment_pct: number;
  days_taken?: number | null;
  hours_tracked: number;
  delivery_date?: string | null;
  client_feedback?: string | null;
  client_rating?: number | null;
  completed_at?: string | null;
};

export type AdFilterWord = {
  id: string;
  phrase: string;
  is_active: boolean;
};

export type ProfileConnection = {
  connected: boolean;
  api_id_configured: boolean;
  api_hash_configured: boolean;
  phone_configured: boolean;
  session_authorized: boolean;
  session_2fa_required?: boolean;
  phone?: string | null;
  tg_user_id?: string | null;
  last_activity?: string | null;
  monitored_groups_count?: number;
  last_error?: string | null;
  last_error_at?: string | null;
};

export type NotificationItem = {
  id: string;
  type: "goal_achieved" | "lead_new" | "deadline_risk";
  title: string;
  description: string;
  time: string;
  icon: any;
  color: string;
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
  filtered_as_ad?: boolean;
};

export type MonitoredChat = {
  id: string;
  chat_id: string;
  title: string;
  is_active: boolean;
  lead_count: number;
  last_activity: string | null;
};

export type LeadStats = {
  total_leads: number;
  total_messages: number;
  lead_conversion_rate: number;
  by_chat: {
    chat_title: string;
    chat_id: string;
    total_leads: number;
    new_leads: number;
    active_leads: number;
  }[];
  by_keyword: {
    keyword: string;
    count: number;
  }[];
};
