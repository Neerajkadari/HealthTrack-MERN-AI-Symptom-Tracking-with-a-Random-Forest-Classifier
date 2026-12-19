export interface Symptom { id: string; patient_id: string; description: string; severity: number; duration: string | null; notes: string | null; created_at: string; safety_flags: Flag[] }
export interface Flag { code: string; label: string; message: string; matched_phrase?: string }
export interface Summary { total_entries: number; latest_entry_at: string | null; latest_severity: number | null; latest_description: string | null; entries_last_7_days: number; average_severity_last_7_days: number | null; average_severity_all: number | null; high_severity_entries: number; red_flag_entries: number; high_severity_threshold: number }
export interface TrendPoint { id: string; created_at: string; severity: number; description: string }
export interface FreqItem { symptom: string; count: number; average_severity: number; last_seen: string }
export interface Distribution { by_score: { severity: number; count: number }[]; bands: { band: string; count: number }[]; total: number }
export interface Pattern { symptom: string; count: number; first_seen: string; last_seen: string; average_severity: number; first_severity: number; latest_severity: number; severity_change: string }
export interface Insight { type: string; text: string }
export interface Assessment { id: string; patient_id: string; created_at: string; source: string; model_version: string; input_symptoms: string[]; predicted_condition: string; model_score: number; alternatives: { condition: string; score: number }[]; safety_flags: Flag[]; disclaimer: string }
export interface Page<T> { items: T[]; total: number; page: number; page_size: number; pages: number }
export interface Profile { patient_id: string; full_name: string; date_of_birth: string; age: number | null; gender: string | null; email: string; phone: string | null; created_at: string; is_active: boolean }
export interface Entry { id: string; patient_id: string; patient_name: string; description: string; severity: number; created_at: string; red_flags: string[] }
