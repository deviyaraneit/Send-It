export interface Booth {
  id: string;
  name: string;
  created_at: string;
}

export interface Member {
  id: string;
  booth_id: string;
  name: string;
  phone: string;
  token: string;
  active: boolean;
  created_at: string;
}

export interface Recipient {
  id: string;
  member_id: string;
  name: string;
  phone: string;
  opted_out: boolean;
  created_at: string;
}

export interface Campaign {
  id: string;
  date: string;
  caption: string;
  title: string | null;
  description: string | null;
  image_path: string;
  image_slug: string;
  image_width: number;
  image_height: number;
  image_mime: string;
  video_url: string | null;
  created_at: string;
}

export interface AppSettings {
  app_name: string;
  public_name: string;
  behind_threshold: number;
  message_template: string;
  stop_line: string;
}

export interface CampaignMemberStat {
  member_id: string;
  member_name: string;
  member_phone: string;
  member_active: boolean;
  booth_id: string;
  booth_name: string;
  total_recipients: number;
  sent_count: number;
  last_sent_at: string | null;
}

export interface DailyReportRow {
  campaign_id: string;
  date: string;
  caption: string;
  image_slug: string;
  total_active_recipients: number;
  total_sent: number;
  members_sent_at_least_once: number;
  members_completed: number;
  active_members_count: number;
  send_events_count: number;
  undo_events_count: number;
}

export interface MemberDirectoryRow {
  member_id: string;
  member_name: string;
  member_phone: string;
  member_email: string | null;
  token: string;
  active: boolean;
  booth_id: string;
  booth_name: string;
  active_recipients: number;
  opted_out_recipients: number;
  created_at: string;
}
