export type UserRole = 'worker' | 'client' | 'admin' | 'owner';
export type AccountStatus = 'active' | 'suspended';
export type Language = 'en' | 'bn';
export type ThemeMode = 'light' | 'dark';

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  full_name: string;
  role: UserRole;
  status: AccountStatus;
  email_verified: number;
  phone_verified: number;
  avatar_url: string;
  bio: string;
  skills_json: string;
  referral_code: string;
  referred_by: string;
  rating_avg: number;
  rating_count: number;
  completed_tasks_count: number;
  language: Language;
  theme: ThemeMode;
  created_at: string;
  updated_at: string;
}

export type TaskStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Published'
  | 'Active'
  | 'Paused'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export interface TaskItem {
  id: string;
  client_id: string;
  client_name?: string;
  client_rating?: number;
  client_rating_count?: number;
  title: string;
  description: string;
  category: string;
  instructions: string;
  required_proof: string;
  payment_per_worker: number;
  total_slots: number;
  remaining_slots: number;
  reserved_budget: number;
  deadline: string;
  status: TaskStatus;
  applicant_count?: number;
  pending_apps?: number;
  pending_reviews?: number;
  created_at: string;
  updated_at: string;
}

export interface TaskApplication {
  id: string;
  task_id: string;
  worker_id: string;
  cover_note: string;
  status: 'Pending' | 'Accepted' | 'Rejected';
  created_at: string;
  updated_at: string;
  task_title?: string;
  category?: string;
  payment_per_worker?: number;
  deadline?: string;
  task_status?: TaskStatus;
  instructions?: string;
  required_proof?: string;
  client_id?: string;
  client_name?: string;
  worker_name?: string;
  worker_rating?: number;
  worker_completed_tasks?: number;
  worker_bio?: string;
  submission_id?: string | null;
  submission_status?: 'Submitted' | 'Approved' | 'Rejected' | null;
  proof_text?: string | null;
  reviewer_note?: string | null;
  submitted_at?: string | null;
}

export interface TaskSubmission {
  id: string;
  task_id: string;
  application_id: string;
  worker_id: string;
  proof_text: string;
  attachment_urls_json: string;
  status: 'Submitted' | 'Approved' | 'Rejected';
  reviewer_note: string;
  created_at: string;
  reviewed_at: string;
  task_title?: string;
  payment_per_worker?: number;
  client_id?: string;
  worker_name?: string;
  worker_rating?: number;
}

export interface WalletRecord {
  user_id: string;
  role_scope: UserRole;
  available_balance: number;
  pending_balance: number;
  reserved_budget: number;
  total_earnings: number;
  total_added_funds: number;
  total_spending: number;
  withdrawn_amount: number;
  updated_at: string;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  wallet_scope: string;
  type: string;
  amount: number;
  direction: 'credit' | 'debit' | 'reserve';
  reference_id: string;
  description: string;
  is_demo: number;
  status: string;
  created_at: string;
}

export interface WithdrawalRecord {
  id: string;
  worker_id: string;
  worker_name?: string;
  worker_email?: string;
  amount: number;
  payout_method: 'UPI' | 'Bank Transfer';
  payout_details_masked: string;
  payout_details_json?: string;
  status: 'Pending' | 'Under Review' | 'Approved' | 'Processing' | 'Paid' | 'Rejected';
  payment_reference: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformSettings {
  id?: number;
  commission_rate: number;
  min_withdrawal: number;
  registration_fee: number;
  referral_reward: number;
  real_payment_gateway_enabled: number;
  demo_wallet_enabled: number;
  require_task_approval: number;
  site_tagline: string;
  announcement_banner: string;
  updated_at?: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  is_active: number;
  sort_order: number;
  active_task_count?: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active?: number;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  content: string;
  audience: 'all' | 'worker' | 'client';
  is_active: number;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  is_read: number;
  link: string;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  user_role?: string;
  subject: string;
  category: string;
  description: string;
  attachments_json: string;
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed';
  created_at: string;
  updated_at: string;
}

export interface TicketReply {
  id: string;
  ticket_id: string;
  sender_id: string;
  sender_name?: string;
  sender_role: string;
  message: string;
  created_at: string;
}

export interface ReferralRecord {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  referred_name: string;
  referred_role: string;
  referral_code: string;
  reward_amount: number;
  status: 'Pending' | 'Completed' | 'Rejected';
  created_at: string;
  joined_at?: string;
}

export interface ReviewRecord {
  id: string;
  task_id: string;
  task_title?: string;
  reviewer_id: string;
  reviewer_name?: string;
  reviewee_id: string;
  reviewee_name?: string;
  reviewer_role: string;
  rating: number;
  comment: string;
  verified_transaction_id: string;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_id: string;
  actor_name?: string;
  actor_email?: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string;
  ip_address: string;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  user_id: string;
  provider: string;
  amount: number;
  commission_amount: number;
  net_amount: number;
  status: string;
  external_order_id: string;
  external_payment_id: string;
  webhook_verified: number;
  is_demo: number;
  created_at: string;
}
