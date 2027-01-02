import { Timestamp } from 'firebase/firestore';
import { AnswerOption } from './data/questions';

export type Classification = '' | 'tot' | 'dat' | 'chua_dat';
export type ReflectionQuality = '' | 'relevant' | 'not_relevant';
export type SubmissionSource = 'online' | 'paper';
export type SubmissionStatus = 'submitted' | 'confirmed' | 'returned';

export interface EvaluationSubmission {
  id: string;
  ownerId: string;
  source: SubmissionSource;

  // PHẦN 1: Thông tin chung
  fullName: string;
  positionUnit: string;
  partyCell: string;
  email?: string;
  studyProvincialConf: boolean;
  studyProvincialLocation?: string;
  studyLocalConf: boolean;
  studyLocalTime?: string;
  studyLocalLocation?: string;
  studyMakeupOrOther: boolean;
  studyMakeupTime?: string;
  studyMakeupLocation?: string;
  isExempt?: boolean;

  // PHẦN 2: Trắc nghiệm, Liên hệ & Tuyên truyền
  answers: Record<string, AnswerOption | ''>;
  correctCount: number;
  answeredCount: number;
  practiceReflection: string;
  propWithOrg: boolean;
  propSelf: boolean;
  propMethod: string;
  propTimePlaceAudience: string;

  // PHẦN 3: Chấm điểm, nhận xét, xác nhận của Cấp ủy
  status: SubmissionStatus;
  isGraded: boolean;
  studyFullyCompleted?: boolean;
  studyRemark?: string;
  scoreStudy: number; // max 50
  scoreQuiz?: number; // part of awareness (40)
  scoreReflection?: number; // part of awareness (40)
  scoreAwareness: number; // max 40
  reflectionQuality?: ReflectionQuality;
  reflectionRemark?: string;
  hasPropaganda?: boolean;
  propagandaEvidence?: string;
  scorePropaganda: number; // max 10
  totalScore: number; // max 100
  classification: Classification;
  isConfirmed: boolean;
  confirmDay?: string;
  confirmMonth?: string;
  confirmYear?: string;

  // Trả lại / Yêu cầu bổ sung và nộp lại
  returnReason?: string;
  returnedAt?: Timestamp | null;
  resubmittedAt?: Timestamp | null;
  returnCount?: number;

  // Hỗ trợ đa cuộc thi & nhiều dạng câu hỏi / biểu mẫu
  contestId?: string;
  contestTitle?: string;
  formTemplate?: FormTemplateType;
  startedAtMs?: number;
  submittedAtMs?: number;
  customAnswers?: Record<string, string>;
  autoScore?: number;
  maxAutoScore?: number;

  // Hỗ trợ đa trường (Đảng bộ) & đa chi bộ
  schoolId?: string;
  schoolName?: string;
  branchId?: string;

  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type FormTemplateType = 'party_awareness_36' | 'standard_exam' | 'survey_assessment';

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_answer'
  | 'essay';

export interface ContestOption {
  key: string; // e.g., 'A', 'B', 'C', 'D' or 'TRUE', 'FALSE'
  text: string;
}

export interface ContestQuestion {
  id: string;
  number: number;
  type: QuestionType;
  prompt: string;
  subPart?: string;
  options: ContestOption[];
  /** For single_choice/true_false: 'A' | 'TRUE'; for multiple_choice: 'A,C'; for short_answer: expected text; for essay: '' */
  correctAnswer: string;
  points: number;
  required?: boolean;
}

export interface ContestSection {
  id: string;
  title: string;
  description?: string;
  questions: ContestQuestion[];
}

export interface Contest {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  launchSummary: string;
  rulesText: string;
  documentRefs: string;
  startDateLabel: string;
  endDateLabel: string;
  formTemplate: FormTemplateType;
  durationMinutes: number;
  isOpen: boolean;
  isArchived: boolean;
  lockMessage: string;
  maxScore: number;
  passScore: number;
  goodScore: number;
  totalQuestions: number;
  sections: ContestSection[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_CONTEST_ID = 'default_party_36';
export const DEFAULT_SCHOOL_ID = 'default_school';

export type AdminRole = 'super_admin' | 'school_admin' | 'branch_admin';

export interface PartySchoolUnit {
  id: string;
  code: string;
  name: string; // e.g., ĐẢNG BỘ TRƯỜNG TIỂU HỌC VÀ THCS NGUYỄN KHUYẾN
  higherCommitteeName: string; // e.g., ĐẢNG BỘ PHƯỜNG BUÔN HỒ
  reportHeaderTitle: string; // e.g., BAN CHẤP HÀNH ĐẢNG BỘ or ĐẢNG ỦY
  provinceLocation: string;
  reportPlace: string;
  reportNumber: string;
  reportDay: string;
  reportMonth: string;
  reportYear: string;
  dispatchRef: string;
  planRef1: string;
  planRef2: string;
  studyBatchLabel: string;
  totalMembers: number;
  exemptMembers: number;
  secretaryName: string;
  reportAuthorLabel: string;
  recipients: string;
  propagandaSummary: string;
  achievements: string;
  limitations: string;
  recommendations: string;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PartyBranchConfig {
  id: string;
  schoolId: string;
  name: string; // e.g., Chi bộ 1
  reportNumber: string;
  reportDay: string;
  reportMonth: string;
  reportYear: string;
  totalMembers: number;
  exemptMembers: number;
  secretaryName: string;
  reportAuthorLabel: string;
  recipients: string;
  propagandaSummary: string;
  achievements: string;
  limitations: string;
  recommendations: string;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminAccount {
  id: string;
  username: string;
  displayName: string;
  role: Exclude<AdminRole, 'super_admin'>;
  schoolId: string;
  branchId: string; // '' for school_admin
  passwordHash: string;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminSession {
  accountId: string;
  username: string;
  displayName: string;
  role: AdminRole;
  schoolId: string; // '' for super_admin
  branchId: string; // '' for super_admin and school_admin
  isMaster?: boolean;
}

export interface ReportSettings {
  // Multi-unit hierarchy configuration
  higherCommitteeName: string; // e.g., ĐẢNG BỘ PHƯỜNG BUÔN HỒ
  parentCommitteeName: string; // e.g., ĐẢNG BỘ TRƯỜNG TIỂU HỌC VÀ THCS NGUYỄN KHUYẾN
  branchName: string; // e.g., CHI BỘ 1
  branchList: string; // Comma-separated list e.g., "Chi bộ 1, Chi bộ 2, Chi bộ 3"
  provinceLocation: string; // e.g., tỉnh Đắk Lắk

  // Report meta
  reportNumber: string;
  reportPlace: string;
  reportDay: string;
  reportMonth: string;
  reportYear: string;

  // Directive references
  dispatchRef: string;
  planRef1: string;
  planRef2: string;
  studyBatchLabel: string;

  // Member counts & rubric
  totalMembers: number;
  exemptMembers: number;
  quizMaxScore: number; // 0..40, default 30 (reflection max = 40 - quizMaxScore)

  // Narrative sections
  propagandaSummary: string;
  achievements: string;
  limitations: string;
  recommendations: string;
  reportAuthorLabel: string;
  recipients: string;
  secretaryName: string;

  // Security (salted SHA-256 hash of admin password)
  adminPasswordHash?: string;

  // Exam portal control
  isExamOpen?: boolean;
  examLockMessage?: string;
  examDurationMinutes?: number;
  examDeadlineIso?: string;
  examDeadlineWarningHours?: number;
  examDeadlineMessage?: string;
  activeContestId?: string;

  updatedAt?: Timestamp | null;
}

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  higherCommitteeName: 'ĐẢNG BỘ PHƯỜNG BUÔN HỒ',
  parentCommitteeName: 'ĐẢNG BỘ TRƯỜNG TIỂU HỌC VÀ THCS NGUYỄN KHUYẾN',
  branchName: 'CHI BỘ 1',
  branchList: 'Chi bộ 1',
  provinceLocation: 'tỉnh Đắk Lắk',
  reportNumber: '......-BC/CB1',
  reportPlace: 'Buôn Hồ',
  reportDay: '...',
  reportMonth: '01',
  reportYear: '2027',
  dispatchRef:
    'Công văn số 733-CV/ĐU, ngày 30/12/2026 của Ban Thường vụ Đảng ủy phường Buôn Hồ',
  planRef1:
    'Quy định số 353-QĐ/TU, ngày 18/11/2026 của Ban Thường vụ Tỉnh ủy “về đánh giá chất lượng, hiệu quả công tác nghiên cứu, học tập, quán triệt và tuyên truyền các văn bản của Đảng”',
  planRef2:
    'Kế hoạch số 172-KH/TU, ngày 22/12/2026 của Ban Thường vụ Tỉnh ủy về “tổ chức Hội nghị nghiên cứu, học tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy”',
  studyBatchLabel: 'Đợt học tập, quán triệt ngày 24/12/2026',
  totalMembers: 0,
  exemptMembers: 0,
  quizMaxScore: 30,
  propagandaSummary: '',
  achievements: '',
  limitations: '',
  recommendations: '',
  reportAuthorLabel: 'Chi bộ 1 – Đảng bộ Trường Tiểu học và THCS Nguyễn Khuyến',
  recipients: '- Ban Xây dựng Đảng;\n- Lưu Chi bộ.',
  secretaryName: '',
  adminPasswordHash: '',
  isExamOpen: true,
  examLockMessage:
    'Đợt tổ chức nghiên cứu, học tập và kiểm tra nhận thức hiện đã kết thúc theo quy định. Đề nghị các đồng chí liên hệ Cấp ủy để được hướng dẫn.',
  examDurationMinutes: 60,
  examDeadlineIso: '',
  examDeadlineWarningHours: 24,
  examDeadlineMessage: '',
  activeContestId: DEFAULT_CONTEST_ID,
};

export function parseBranchList(settings: ReportSettings): string[] {
  const raw = (settings.branchList || '')
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length > 0) return raw;
  return [settings.branchName || 'Chi bộ 1'];
}

export function formatBranchTitle(branchName: string): string {
  const trimmed = (branchName || '').trim();
  if (!trimmed) return 'Chi bộ 1';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase().replace(/\bthcs\b/gi, 'THCS').replace(/\bth\b/gi, 'TH');
}
