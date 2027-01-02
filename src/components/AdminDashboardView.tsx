import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AnswerOption,
  getQuestionsByGroup,
  QUESTION_GROUPS,
  QUESTIONS,
  TOTAL_QUESTIONS,
} from '../data/questions';
import { flattenContestQuestions, QUESTION_TYPE_LABELS } from '../lib/contests';
import {
  describeSubmissionSaveError,
  GradeUpdateInput,
  OnlineSubmissionInput,
} from '../lib/firestoreService';
import {
  buildDefaultSchoolFromSettings,
  buildEffectiveReportSettings,
  getAdminRoleLabel,
  submissionMatchesBranch,
  submissionMatchesSchool,
} from '../lib/orgUtils';
import {
  aggregateReportData,
  computeClassification,
  downloadTextFile,
  exportAppendixCsv,
  exportSummaryCsv,
  formatTimestampVi,
  getClassificationLabel,
  isFullyStudied,
} from '../lib/stats';
import { exportEvaluationFormDocx } from '../lib/wordExport';
import {
  AdminAccount,
  AdminSession,
  Contest,
  DEFAULT_SCHOOL_ID,
  EvaluationSubmission,
  PartyBranchConfig,
  PartySchoolUnit,
  ReflectionQuality,
  ReportSettings,
} from '../types';

import { AdminAccountsPanel } from './AdminAccountsPanel';
import { Analytics3DView } from './Analytics3DView';
import { ContestManagerPanel } from './ContestManagerPanel';
import { OrgManagementPanel } from './OrgManagementPanel';

type AdminTab = 'list' | 'contests' | 'org' | 'analytics' | 'stats' | 'settings' | 'security';

interface AdminDashboardViewProps {
  adminSession: AdminSession;
  submissions: EvaluationSubmission[];
  settings: ReportSettings;
  schools: PartySchoolUnit[];
  branches: PartyBranchConfig[];
  persistedSchoolIds: Set<string>;
  persistedBranchIds: Set<string>;
  adminAccounts: AdminAccount[];
  contests: Contest[];
  activeContestId: string;
  onSaveContest: (contest: Omit<Contest, 'createdAt' | 'updatedAt'>, isExisting: boolean) => Promise<void>;
  onDeleteContest: (contestId: string) => Promise<void>;
  onSetActiveContest: (contestId: string) => Promise<void>;
  onToggleContestOpen: (contest: Contest) => Promise<void>;
  onSaveSchool: (
    school: Omit<PartySchoolUnit, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<string>;
  onDeleteSchool: (schoolId: string) => Promise<void>;
  onSaveBranch: (
    branch: Omit<PartyBranchConfig, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => Promise<string>;
  onDeleteBranch: (branchId: string) => Promise<void>;
  onSaveAdminAccount: (
    account: Omit<AdminAccount, 'createdAt' | 'updatedAt' | 'passwordHash'> & {
      newPassword?: string;
      existingPasswordHash?: string;
    },
    isExisting: boolean
  ) => Promise<void>;
  onDeleteAdminAccount: (accountId: string) => Promise<void>;
  onChangeMasterPassword: (newPwd: string) => Promise<void>;
  onSaveGrade: (submissionId: string, grade: GradeUpdateInput) => Promise<void>;
  onReturnSubmission: (
    submissionId: string,
    reason: string,
    currentReturnCount?: number
  ) => Promise<void>;
  onCreatePaper: (input: OnlineSubmissionInput & { isExempt?: boolean }) => Promise<void>;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
  onSaveSettings: (settings: ReportSettings) => Promise<void>;
  onPrintSubmission: (submissionId: string) => void;
  onGoPrintReport: (schoolId?: string, branchId?: string) => void;
  onGoPrintRoster: (schoolId?: string, branchId?: string) => void;
}

export function AdminDashboardView({
  adminSession,
  submissions,
  settings,
  schools,
  branches,
  persistedSchoolIds,
  persistedBranchIds,
  adminAccounts,
  contests,
  activeContestId,
  onSaveContest,
  onDeleteContest,
  onSetActiveContest,
  onToggleContestOpen,
  onSaveSchool,
  onDeleteSchool,
  onSaveBranch,
  onDeleteBranch,
  onSaveAdminAccount,
  onDeleteAdminAccount,
  onChangeMasterPassword,
  onSaveGrade,
  onReturnSubmission,
  onCreatePaper,
  onDeleteSubmission,
  onSaveSettings,
  onPrintSubmission,
  onGoPrintReport,
  onGoPrintRoster,
}: AdminDashboardViewProps) {
  const isSuper = adminSession.role === 'super_admin';
  const isSchoolAdmin = adminSession.role === 'school_admin';
  const isBranchAdmin = adminSession.role === 'branch_admin';

  const fallbackSchool = useMemo(
    () => buildDefaultSchoolFromSettings(settings),
    [settings]
  );
  const allSchools = schools.length > 0 ? schools : [fallbackSchool];
  const allowedSchools = useMemo(
    () => (isSuper ? allSchools : allSchools.filter((s) => s.id === adminSession.schoolId)),
    [allSchools, isSuper, adminSession.schoolId]
  );

  const [tab, setTab] = useState<AdminTab>('list');
  const [searchText, setSearchText] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>(() =>
    !isSuper && adminSession.schoolId
      ? adminSession.schoolId
      : allowedSchools[0]?.id || DEFAULT_SCHOOL_ID
  );
  const [branchFilter, setBranchFilter] = useState<string>(() =>
    isBranchAdmin && adminSession.branchId ? adminSession.branchId : '__all__'
  );
  const [contestFilter, setContestFilter] = useState<string>('__all__');
  const [filterMode, setFilterMode] = useState<
    'all' | 'pending' | 'returned' | 'confirmed' | 'paper'
  >('all');
  const [selectedSub, setSelectedSub] = useState<EvaluationSubmission | null>(null);
  const [returningSub, setReturningSub] = useState<EvaluationSubmission | null>(null);
  const [paperOpen, setPaperOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Settings form state
  const [settingsDraft, setSettingsDraft] = useState<ReportSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [togglingExam, setTogglingExam] = useState(false);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!isSuper && adminSession.schoolId) {
      setSchoolFilter(adminSession.schoolId);
    } else if (
      allowedSchools.length > 0 &&
      !allowedSchools.some((s) => s.id === schoolFilter)
    ) {
      setSchoolFilter(allowedSchools[0].id);
    }
  }, [isSuper, adminSession.schoolId, allowedSchools, schoolFilter]);

  useEffect(() => {
    if (isBranchAdmin && adminSession.branchId) {
      setBranchFilter(adminSession.branchId);
    }
  }, [isBranchAdmin, adminSession.branchId]);

  const showToast = (msg: string) => {
    setErrorNotice(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const showErrorToast = (msg: string) => {
    setNotice(null);
    setErrorNotice(msg);
    setTimeout(() => setErrorNotice(null), 5000);
  };

  const contestMap = useMemo(() => {
    const map = new Map<string, Contest>();
    for (const c of contests) map.set(c.id, c);
    return map;
  }, [contests]);

  const activeSchool = useMemo(
    () =>
      allowedSchools.find((s) => s.id === schoolFilter) ||
      allowedSchools[0] ||
      fallbackSchool,
    [allowedSchools, schoolFilter, fallbackSchool]
  );

  const schoolBranches = useMemo(
    () => branches.filter((b) => b.schoolId === activeSchool.id),
    [branches, activeSchool.id]
  );

  const allowedBranches = useMemo(
    () =>
      isBranchAdmin
        ? schoolBranches.filter((b) => b.id === adminSession.branchId)
        : schoolBranches,
    [schoolBranches, isBranchAdmin, adminSession.branchId]
  );

  const activeBranch = useMemo<PartyBranchConfig | null>(() => {
    if (isBranchAdmin) {
      return allowedBranches[0] || null;
    }
    if (branchFilter === '__all__') return null;
    return (
      schoolBranches.find(
        (b) =>
          b.id === branchFilter ||
          b.name.trim().toLowerCase() === branchFilter.trim().toLowerCase()
      ) || null
    );
  }, [isBranchAdmin, allowedBranches, branchFilter, schoolBranches]);

  const effectiveSettings = useMemo<ReportSettings>(
    () =>
      buildEffectiveReportSettings(
        settings,
        activeSchool,
        activeBranch,
        schoolBranches
      ),
    [settings, activeSchool, activeBranch, schoolBranches]
  );

  const schoolScopedSubmissions = useMemo(
    () => submissions.filter((s) => submissionMatchesSchool(s, activeSchool.id)),
    [submissions, activeSchool.id]
  );

  const branchScopedSubmissions = useMemo(() => {
    return schoolScopedSubmissions.filter((s) => {
      const okBranch = activeBranch
        ? submissionMatchesBranch(s, activeBranch, activeSchool.id)
        : true;
      const okContest =
        contestFilter === '__all__' ||
        (s.contestId || 'default_party_36') === contestFilter;
      return okBranch && okContest;
    });
  }, [schoolScopedSubmissions, activeBranch, activeSchool.id, contestFilter]);

  const scopedReport = useMemo(
    () => aggregateReportData(branchScopedSubmissions, effectiveSettings),
    [branchScopedSubmissions, effectiveSettings]
  );

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return branchScopedSubmissions
      .filter((s) => {
        if (filterMode === 'pending')
          return s.status !== 'returned' && (!s.isGraded || !s.isConfirmed);
        if (filterMode === 'returned') return s.status === 'returned';
        if (filterMode === 'confirmed') return s.isConfirmed && s.status === 'confirmed';
        if (filterMode === 'paper') return s.source === 'paper';
        return true;
      })
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          (s.positionUnit || '').toLowerCase().includes(q) ||
          (s.partyCell || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }, [branchScopedSubmissions, searchText, filterMode]);

  const isExamOpen = settings.isExamOpen !== false;
  const examDurationMinutes = Number(settings.examDurationMinutes) >= 5 ? Number(settings.examDurationMinutes) : 60;

  const handleToggleExamOpen = async () => {
    setTogglingExam(true);
    const nextOpen = !isExamOpen;
    try {
      await onSaveSettings({
        ...settings,
        isExamOpen: nextOpen,
        examDurationMinutes,
        adminPasswordHash: settings.adminPasswordHash || '',
      });
      setSettingsDraft((prev) => ({ ...prev, isExamOpen: nextOpen }));
      showToast(
        nextOpen
          ? 'Đã MỞ cổng làm bài thi trực tuyến. Đảng viên có thể vào làm bài.'
          : 'Đã KHÓA cổng làm bài thi trực tuyến. Trang làm bài hiện tạm ngừng tiếp nhận.'
      );
    } catch (err) {
      console.error('Toggle exam open failed:', err);
      showErrorToast('Không thể cập nhật trạng thái cổng thi. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setTogglingExam(false);
    }
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const normalizedDuration = Math.min(
        240,
        Math.max(5, Math.round(Number(settingsDraft.examDurationMinutes) || 60))
      );
      const normalizedWarnHours = Math.min(
        720,
        Math.max(1, Math.round(Number(settingsDraft.examDeadlineWarningHours) || 24))
      );
      await onSaveSettings({
        ...settingsDraft,
        examDurationMinutes: normalizedDuration,
        examDeadlineIso: (settingsDraft.examDeadlineIso || '').trim(),
        examDeadlineWarningHours: normalizedWarnHours,
        examDeadlineMessage: (settingsDraft.examDeadlineMessage || '').trim(),
        isExamOpen: settingsDraft.isExamOpen !== false,
        adminPasswordHash: settings.adminPasswordHash || '',
      });
      showToast('Đã lưu cấu hình đơn vị và báo cáo. Toàn bộ giao diện & mẫu in đã cập nhật.');
    } catch (err) {
      console.error('Save settings failed:', err);
      showErrorToast('Không thể lưu cấu hình đơn vị. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setSavingSettings(false);
    }
  };

  const evaluatedPct =
    scopedReport.eligibleMembers > 0
      ? Math.min(100, (scopedReport.evaluatedCount / scopedReport.eligibleMembers) * 100)
      : 0;
  const confirmedPct =
    scopedReport.evaluatedCount > 0
      ? Math.min(100, (scopedReport.confirmedCount / scopedReport.evaluatedCount) * 100)
      : 0;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Executive Header Card */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
        <div className="h-[3px] bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-[#8F1519]" />
        <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] mb-1">
              <span className="font-semibold text-[#8F1519]">
                {getAdminRoleLabel(adminSession.role)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#1C1917]">
                {activeBranch ? activeBranch.name : activeSchool.reportHeaderTitle || 'ĐẢNG ỦY'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeSchool.name}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#2C0B0D] tracking-[-0.01em]">
              {isBranchAdmin
                ? `Quản trị ${activeBranch?.name || 'Chi bộ'}: Chấm điểm & Báo cáo`
                : isSchoolAdmin
                  ? 'Quản trị Đảng bộ trường: Chấm điểm, Chi bộ & Báo cáo'
                  : 'Quản trị hệ thống: Đa trường, Đa Chi bộ & Điều hành đợt thi'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isSuper && allowedSchools.length > 1 && (
              <select
                value={activeSchool.id}
                onChange={(e) => {
                  setSchoolFilter(e.target.value);
                  setBranchFilter('__all__');
                }}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-lg bg-white text-[#1C1917] max-w-[230px]"
              >
                {allowedSchools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            {!isBranchAdmin && schoolBranches.length > 0 && (
              <select
                value={activeBranch?.id || '__all__'}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-lg bg-white text-[#1C1917]"
              >
                <option value="__all__">
                  Toàn Đảng bộ ({schoolScopedSubmissions.length})
                </option>
                {schoolBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setPaperOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D0C6] hover:bg-[#F5F2ED] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nhập phiếu giấy</span>
            </button>
            <button
              type="button"
              onClick={() => onGoPrintRoster(activeSchool.id, activeBranch?.id || '__all__')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#8F1519] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In DS xếp loại</span>
            </button>
            <button
              type="button"
              onClick={() => onGoPrintReport(activeSchool.id, activeBranch?.id || '__all__')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Báo cáo & Phụ lục</span>
            </button>
          </div>
        </div>

        {/* Exam Portal Open / Lock Control Bar (Super Admin only) */}
        {isSuper && (
        <div
          className={`px-5 sm:px-6 py-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isExamOpen
              ? 'bg-[#F0FDF4]/70 border-[#BBF7D0]'
              : 'bg-[#FEF2F2]/80 border-[#FECACA]'
          }`}
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                isExamOpen
                  ? 'bg-white border-[#BBF7D0] text-[#166534]'
                  : 'bg-white border-[#FECACA] text-[#8F1519]'
              }`}
            >
              {isExamOpen ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm">
                <span className="font-semibold text-[#1C1917]">Cổng làm bài thi trực tuyến:</span>
                <span className={`font-bold ${isExamOpen ? 'text-[#166534]' : 'text-[#8F1519]'}`}>
                  {isExamOpen ? 'Đang mở tiếp nhận' : 'Đã tạm khóa'}
                </span>
                <span aria-hidden="true" className="text-[#A8A29E] hidden sm:inline">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#44403C] tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Thời gian: {examDurationMinutes} phút / lượt</span>
                </span>
              </div>
              <div className="text-xs text-[#57534E] truncate mt-0.5">
                {isExamOpen
                  ? 'Đảng viên có thể truy cập làm bài và nộp phiếu đánh giá trực tuyến.'
                  : settings.examLockMessage || 'Trang làm bài đã tạm khóa khi kết thúc đợt thi.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSettingsDraft(settings);
                setTab('settings');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#44403C] bg-white border border-[#D6D0C6] hover:bg-[#FAF8F5] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Cấu hình thông báo</span>
            </button>
            <button
              type="button"
              disabled={togglingExam}
              onClick={handleToggleExamOpen}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                isExamOpen
                  ? 'bg-[#8F1519] hover:bg-[#6E0B0F] text-white'
                  : 'bg-[#166534] hover:bg-[#14532D] text-white'
              }`}
            >
              {isExamOpen ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>
                {togglingExam
                  ? 'Đang cập nhật...'
                  : isExamOpen
                    ? 'Khóa cổng thi'
                    : 'Mở lại cổng thi'}
              </span>
            </button>
          </div>
        </div>
        )}
      </section>

      {notice && (
        <div className="flex items-center gap-2 text-sm text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 rounded-lg">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="flex items-center gap-2 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 rounded-lg">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* 4-column executive KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#78716C] mb-1.5">
              Tổng số đảng viên
            </div>
            <div className="text-[28px] font-bold font-mono tabular-nums text-[#1C1917] leading-tight">
              {scopedReport.totalMembers}
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#F0ECE4] text-xs text-[#57534E] tabular-nums">
            Thuộc diện: <strong className="text-[#1C1917]">{scopedReport.eligibleMembers}</strong> ·
            Miễn: <strong className="text-[#1C1917]">{scopedReport.exemptMembers}</strong>
          </div>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#78716C]">
                Đã nộp phiếu
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-[#1C1917]">
                {evaluatedPct.toFixed(0)}%
              </span>
            </div>
            <div className="text-[28px] font-bold font-mono tabular-nums text-[#1C1917] leading-tight">
              {scopedReport.evaluatedCount}
            </div>
            <div className="mt-2 h-1 w-full bg-[#EFECE6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1C1917] transition-all duration-300"
                style={{ width: `${evaluatedPct}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 text-xs text-[#57534E] tabular-nums">
            Chưa nộp: {scopedReport.notEvaluatedCount}
            {scopedReport.returnedCount > 0 ? (
              <span className="text-[#B45309] font-semibold">
                {' '}
                · Trả lại: {scopedReport.returnedCount}
              </span>
            ) : null}
          </div>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#78716C]">
                Đã xác nhận
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-[#166534]">
                {confirmedPct.toFixed(0)}%
              </span>
            </div>
            <div className="text-[28px] font-bold font-mono tabular-nums text-[#166534] leading-tight">
              {scopedReport.confirmedCount}
            </div>
            <div className="mt-2 h-1 w-full bg-[#EFECE6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#166534] transition-all duration-300"
                style={{ width: `${confirmedPct}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 text-xs text-[#57534E] tabular-nums">
            Tốt: {scopedReport.ratedGood} · Đạt: {scopedReport.ratedPass} · CĐ:{' '}
            {scopedReport.ratedFail}
          </div>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#78716C] mb-1.5">
              Trắc nghiệm đúng (36 câu)
            </div>
            <div className="text-[28px] font-bold font-mono tabular-nums text-[#8F1519] leading-tight">
              {scopedReport.overallQuizPercent.toFixed(1)}%
            </div>
            <div className="mt-2 h-1 w-full bg-[#EFECE6] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#8F1519] transition-all duration-300"
                style={{ width: `${Math.min(100, scopedReport.overallQuizPercent)}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 text-xs text-[#57534E] tabular-nums">
            {scopedReport.totalQuizCorrect}/{scopedReport.totalQuizResponses} lượt trả lời
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EFECE6] border border-[#E5E0D8] rounded-xl w-fit overflow-x-auto max-w-full">
        {(
          isSuper
            ? [
                { id: 'list', label: 'Danh sách & Chấm điểm' },
                { id: 'org', label: 'Đảng bộ & Chi bộ' },
                { id: 'contests', label: `Cuộc thi & Đề thi (${contests.length})` },
                { id: 'analytics', label: 'Biểu đồ 3D / 4D', icon: true },
                { id: 'stats', label: 'Bảng thống kê 36 câu' },
                { id: 'settings', label: 'Cấu hình đợt thi & Hạn cuối' },
                { id: 'security', label: 'Tài khoản & Mật khẩu' },
              ]
            : isSchoolAdmin
              ? [
                  { id: 'list', label: 'Danh sách & Chấm điểm' },
                  { id: 'org', label: 'Đảng bộ & Chi bộ' },
                  { id: 'analytics', label: 'Biểu đồ 3D / 4D', icon: true },
                  { id: 'stats', label: 'Bảng thống kê 36 câu' },
                  { id: 'security', label: 'Tài khoản Bí thư & MK' },
                ]
              : [
                  { id: 'list', label: 'Danh sách & Chấm điểm' },
                  { id: 'org', label: 'Cấu hình Chi bộ' },
                  { id: 'analytics', label: 'Biểu đồ 3D / 4D', icon: true },
                  { id: 'stats', label: 'Bảng thống kê 36 câu' },
                  { id: 'security', label: 'Đổi mật khẩu' },
                ]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id as AdminTab);
              if (t.id === 'settings') setSettingsDraft(settings);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'bg-white text-[#1C1917] shadow-sm font-semibold'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {t.icon && <BarChart3 className="w-3.5 h-3.5 text-[#8F1519]" />}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {contests.length > 1 && tab === 'list' && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#57534E]">Lọc theo cuộc thi:</span>
          <select
            value={contestFilter}
            onChange={(e) => setContestFilter(e.target.value)}
            className="px-3 py-1.5 border border-[#D6D0C6] rounded-lg bg-white text-[#1C1917]"
          >
            <option value="__all__">Tất cả cuộc thi ({schoolScopedSubmissions.length})</option>
            {contests.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* TAB: MULTI-SCHOOL & BRANCH CONFIGURATION */}
      {tab === 'org' && (
        <OrgManagementPanel
          adminSession={adminSession}
          schools={allSchools}
          branches={branches}
          persistedSchoolIds={persistedSchoolIds}
          persistedBranchIds={persistedBranchIds}
          onSaveSchool={onSaveSchool}
          onDeleteSchool={onDeleteSchool}
          onSaveBranch={onSaveBranch}
          onDeleteBranch={onDeleteBranch}
          onNotify={showToast}
          onError={showErrorToast}
        />
      )}

      {/* TAB: MULTI-CONTEST MANAGER */}
      {tab === 'contests' && isSuper && (
        <ContestManagerPanel
          contests={contests}
          activeContestId={activeContestId}
          onSaveContest={onSaveContest}
          onDeleteContest={onDeleteContest}
          onSetActiveContest={onSetActiveContest}
          onToggleContestOpen={onToggleContestOpen}
        />
      )}

      {/* TAB: INTERACTIVE 3D / 4D ANALYTICS */}
      {tab === 'analytics' && (
        <Analytics3DView submissions={branchScopedSubmissions} settings={effectiveSettings} />
      )}

      {/* TAB 1: SUBMISSIONS & GRADING */}
      {tab === 'list' && (
        <div className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E0D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm theo họ tên, chức vụ, chi bộ..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `Tất cả (${branchScopedSubmissions.length})` },
                  { id: 'pending', label: 'Chờ chấm' },
                  {
                    id: 'returned',
                    label: `Trả lại bổ sung (${branchScopedSubmissions.filter((x) => x.status === 'returned').length})`,
                  },
                  { id: 'confirmed', label: 'Đã xác nhận' },
                  { id: 'paper', label: 'Phiếu giấy' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded border cursor-pointer whitespace-nowrap ${
                    filterMode === f.id
                      ? 'bg-[#1C1917] text-white border-[#1C1917]'
                      : 'bg-white text-[#57534E] border-[#E5E0D8] hover:bg-[#FAF8F5]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'danh_sach_dang_vien.csv',
                    exportSummaryCsv(branchScopedSubmissions)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded border border-[#E5E0D8] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất CSV</span>
              </button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#57534E]">
              Chưa có phiếu đánh giá nào phù hợp bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#FAF8F5] text-left text-xs text-[#57534E] border-b border-[#E5E0D8]">
                    <th className="py-3 px-4 font-medium">Họ và tên</th>
                    <th className="py-3 px-4 font-medium">Chi bộ / Chức vụ</th>
                    <th className="py-3 px-3 font-medium text-right">Trắc nghiệm</th>
                    <th className="py-3 px-3 font-medium text-right">Tổng điểm</th>
                    <th className="py-3 px-4 font-medium">Xếp loại</th>
                    <th className="py-3 px-4 font-medium">Trạng thái</th>
                    <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D8]">
                  {filtered.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FAF8F5]/70">
                      <td className="py-3 px-4 font-medium text-[#1C1917]">
                        <div>{s.fullName}</div>
                        <div className="text-[11px] font-normal text-[#78716C]">
                          {s.source === 'paper' ? 'Phiếu giấy' : 'Trực tuyến'}
                          {s.isExempt ? ' · Miễn đánh giá' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#57534E] max-w-[230px]">
                        <div className="text-xs font-medium text-[#1C1917]">{s.partyCell}</div>
                        <div className="text-[11px] truncate">{s.positionUnit || '—'}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {s.formTemplate === 'standard_exam' ||
                        s.formTemplate === 'survey_assessment'
                          ? `${s.autoScore ?? 0}/${s.maxAutoScore ?? (contestMap.get(s.contestId || '')?.maxScore ?? 100)}đ`
                          : `${s.correctCount}/${TOTAL_QUESTIONS}`}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                        {s.isGraded ? s.totalScore : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#1C1917]">
                        {s.isGraded ? getClassificationLabel(s.classification) : 'Chưa chấm'}
                      </td>
                      <td className="py-3 px-4 text-xs max-w-[200px]">
                        {s.status === 'returned' ? (
                          <div>
                            <span className="text-[#B45309] font-semibold">
                              Trả lại bổ sung
                              {(s.returnCount ?? 0) > 1 ? ` (Lần ${s.returnCount})` : ''}
                            </span>
                            {s.returnReason ? (
                              <div
                                className="text-[11px] text-[#92400E] truncate mt-0.5"
                                title={s.returnReason}
                              >
                                {s.returnReason}
                              </div>
                            ) : null}
                          </div>
                        ) : s.isConfirmed && s.status === 'confirmed' ? (
                          <span className="text-[#166534] font-medium">Đã xác nhận</span>
                        ) : s.isGraded ? (
                          <span className="text-[#92400E] font-medium">Đã chấm</span>
                        ) : (s.returnCount ?? 0) > 0 ? (
                          <span className="text-[#1D4ED8] font-medium">
                            Đã nộp lại · Chờ chấm
                          </span>
                        ) : (
                          <span className="text-[#57534E]">Chờ chấm</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSub(s)}
                          className="text-xs font-medium text-[#8F1519] hover:underline cursor-pointer"
                        >
                          Chấm điểm
                        </button>
                        <button
                          type="button"
                          onClick={() => setReturningSub(s)}
                          className="text-xs font-medium text-[#B45309] hover:underline cursor-pointer"
                        >
                          Trả lại
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void exportEvaluationFormDocx(s, effectiveSettings).catch(() =>
                              showErrorToast('Không thể tạo file Word. Vui lòng thử lại.')
                            );
                          }}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Xuất Word
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintSubmission(s.id)}
                          className="text-xs font-medium text-[#44403C] hover:underline cursor-pointer"
                        >
                          In phiếu
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 36-QUESTION STATS */}
      {tab === 'stats' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-semibold text-[#1C1917]">
              Thống kê chi tiết kết quả trả lời 36 câu hỏi trắc nghiệm
            </h2>
            <button
              type="button"
              onClick={() =>
                downloadTextFile('phu_luc_thong_ke_36_cau.csv', exportAppendixCsv(scopedReport))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D0C6] hover:bg-[#F5F2ED] rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất CSV phụ lục</span>
            </button>
          </div>

          {QUESTION_GROUPS.map((g) => {
            const rows = scopedReport.questionStats.filter((r) => r.groupId === g.id);
            const gSum = scopedReport.groupSummaries.find((x) => x.groupId === g.id)!;
            return (
              <div key={g.id} className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E5E0D8] flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]">
                  <div className="text-sm font-semibold text-[#1C1917]">{g.appendixTitle}</div>
                  <div className="text-xs text-[#57534E] font-mono tabular-nums">
                    Đúng: {gSum.correctResponses}/{gSum.totalResponses} lượt ({gSum.percentCorrect}%)
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-[#57534E] border-b border-[#E5E0D8]">
                        <th className="py-2.5 px-4 text-left font-medium">Câu hỏi</th>
                        <th className="py-2.5 px-3 text-center font-medium">Đáp án</th>
                        <th className="py-2.5 px-3 text-right font-medium">Chọn A</th>
                        <th className="py-2.5 px-3 text-right font-medium">Chọn B</th>
                        <th className="py-2.5 px-3 text-right font-medium">Chọn C</th>
                        <th className="py-2.5 px-3 text-right font-medium">Tổng trả lời</th>
                        <th className="py-2.5 px-4 text-right font-medium">Trả lời đúng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0D8]">
                      {rows.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 px-4 text-[#1C1917]">Câu {r.number}</td>
                          <td className="py-2.5 px-3 text-center font-mono font-semibold text-[#8F1519]">
                            {r.correct}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.countA}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.countB}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{r.countC}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {r.totalAnswered}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {r.correctCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: MULTI-UNIT & REPORT SETTINGS */}
      {tab === 'settings' && isSuper && (
        <form
          onSubmit={handleSaveSettingsSubmit}
          className="bg-white border border-[#E5E0D8] rounded-lg p-6 sm:p-8 space-y-6 max-w-4xl"
        >
          <div>
            <h2 className="text-lg font-bold text-[#1C1917]">
              Cấu hình đơn vị & Điều khiển đợt thi
            </h2>
            <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
              Thay đổi thông tin dưới đây sẽ cập nhật đồng bộ trên <strong>Header</strong>,{' '}
              <strong>Footer</strong>, trang thi, <strong>Phiếu đánh giá nhận thức</strong> và{' '}
              <strong>Báo cáo kèm Phụ lục (A4)</strong>.
            </p>
          </div>

          {/* Exam Portal & Countdown Settings */}
          <div className="rounded-xl border border-[#E5E0D8] bg-[#FAF8F5] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#8F1519]" />
              <h3 className="text-sm font-bold text-[#1C1917]">
                Điều khiển đợt thi & Thời gian làm bài
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-start gap-3 bg-white border border-[#D6D0C6] rounded-lg px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.isExamOpen !== false}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, isExamOpen: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#8F1519]"
                />
                <span className="text-xs leading-relaxed">
                  <strong className="block text-sm text-[#1C1917]">
                    Mở cổng làm bài thi trực tuyến
                  </strong>
                  Bỏ chọn để khóa trang làm bài khi kết thúc đợt tổ chức thi theo quy định.
                </span>
              </label>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Thời gian làm bài (phút, mặc định 60 phút)
                </label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={settingsDraft.examDurationMinutes ?? 60}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({
                      ...p,
                      examDurationMinutes: Number(e.target.value) || 60,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D6D0C6] rounded-md"
                />
                <div className="text-[11px] text-[#78716C] mt-1">
                  Cho phép cấu hình từ 5 đến 240 phút; hệ thống tự động đếm ngược trên trang thi.
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Thông báo hiển thị khi khóa cổng làm bài thi
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={settingsDraft.examLockMessage || ''}
                  onChange={(e) =>
                    setSettingsDraft((p) => ({ ...p, examLockMessage: e.target.value }))
                  }
                  placeholder="Ví dụ: Đợt làm bài đánh giá nhận thức đã kết thúc theo thông báo của Cấp ủy..."
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                />
              </div>

              <div className="sm:col-span-2 border-t border-[#E5E0D8] pt-4 mt-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Hạn cuối nộp bài thi (tùy chọn)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="datetime-local"
                      value={settingsDraft.examDeadlineIso || ''}
                      onChange={(e) =>
                        setSettingsDraft((p) => ({ ...p, examDeadlineIso: e.target.value }))
                      }
                      className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                    />
                    {settingsDraft.examDeadlineIso && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsDraft((p) => ({ ...p, examDeadlineIso: '' }))
                        }
                        className="px-2.5 py-2 text-xs font-medium text-[#991B1B] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md cursor-pointer shrink-0"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                  <div className="text-[11px] text-[#78716C] mt-1">
                    Khi thiết lập, trang chủ và trang thi sẽ tự động hiển thị cảnh báo hạn cuối cho người thi.
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Cảnh báo khẩn trước hạn cuối (giờ)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={settingsDraft.examDeadlineWarningHours ?? 24}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({
                        ...p,
                        examDeadlineWarningHours: Number(e.target.value) || 24,
                      }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-[#D6D0C6] rounded-md"
                  />
                  <div className="text-[11px] text-[#78716C] mt-1">
                    Từ 1 đến 720 giờ (mặc định 24 giờ trước hạn cuối sẽ đổi sang cảnh báo khẩn).
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Nội dung cảnh báo hạn cuối hiển thị trên trang thi
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={settingsDraft.examDeadlineMessage || ''}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, examDeadlineMessage: e.target.value }))
                    }
                    placeholder="Ví dụ: Đề nghị các đồng chí khẩn trương hoàn thành và nộp bài trước hạn cuối theo kế hoạch của Chi ủy."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Cấp ủy cấp trên trực tiếp (vd: ĐẢNG BỘ PHƯỜNG BUÔN HỒ)
              </label>
              <input
                type="text"
                value={settingsDraft.higherCommitteeName}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, higherCommitteeName: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Tên Đảng bộ / Đảng ủy cơ sở (vd: ĐẢNG BỘ TRƯỜNG TIỂU HỌC VÀ THCS NGUYỄN KHUYẾN)
              </label>
              <input
                type="text"
                value={settingsDraft.parentCommitteeName}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, parentCommitteeName: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Tên Chi bộ mặc định (vd: CHI BỘ 1)
              </label>
              <input
                type="text"
                value={settingsDraft.branchName}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, branchName: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Tỉnh / Thành phố (vd: tỉnh Đắk Lắk)
              </label>
              <input
                type="text"
                value={settingsDraft.provinceLocation}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, provinceLocation: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Danh sách các Chi bộ trực thuộc (phân cách bằng dấu phẩy — nếu dùng chung cho cả
                Đảng bộ)
              </label>
              <input
                type="text"
                placeholder="Ví dụ: Chi bộ 1, Chi bộ 2, Chi bộ 3, Chi bộ Văn phòng"
                value={settingsDraft.branchList}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, branchList: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
              <div className="text-[11px] text-[#78716C] mt-1">
                Khi khai báo nhiều chi bộ, người dự thi sẽ có ô chọn đúng chi bộ của mình; quản trị
                viên lọc và in báo cáo riêng từng chi bộ hoặc gộp toàn Đảng bộ.
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">Số báo cáo</label>
              <input
                type="text"
                value={settingsDraft.reportNumber}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, reportNumber: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Địa danh ký văn bản (vd: Buôn Hồ)
              </label>
              <input
                type="text"
                value={settingsDraft.reportPlace}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, reportPlace: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">Ngày</label>
                <input
                  type="text"
                  value={settingsDraft.reportDay}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, reportDay: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">Tháng</label>
                <input
                  type="text"
                  value={settingsDraft.reportMonth}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, reportMonth: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">Năm</label>
                <input
                  type="text"
                  value={settingsDraft.reportYear}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, reportYear: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Tên đợt học tập, quán triệt
              </label>
              <input
                type="text"
                value={settingsDraft.studyBatchLabel}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, studyBatchLabel: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Tổng số đảng viên của đơn vị (Mục A.1)
              </label>
              <input
                type="number"
                min={0}
                value={settingsDraft.totalMembers}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, totalMembers: Number(e.target.value) || 0 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Số được miễn học tập, đánh giá (Mục A.3)
              </label>
              <input
                type="number"
                min={0}
                value={settingsDraft.exemptMembers}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, exemptMembers: Number(e.target.value) || 0 }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Điểm tối đa trắc nghiệm (tối đa 40; phần còn lại là liên hệ)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={settingsDraft.quizMaxScore}
                onChange={(e) =>
                  setSettingsDraft((p) => ({
                    ...p,
                    quizMaxScore: Math.min(40, Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#D6D0C6] rounded-md"
              />
              <div className="text-[11px] text-[#78716C] mt-1">
                Trắc nghiệm {settingsDraft.quizMaxScore} + Liên hệ {40 - settingsDraft.quizMaxScore}{' '}
                = 40 điểm.
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Họ tên Bí thư ký tên
              </label>
              <input
                type="text"
                value={settingsDraft.secretaryName}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, secretaryName: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Tên đơn vị báo cáo (cuối Báo cáo)
              </label>
              <input
                type="text"
                value={settingsDraft.reportAuthorLabel}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, reportAuthorLabel: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Căn cứ Công văn (phần mở đầu Báo cáo)
              </label>
              <input
                type="text"
                value={settingsDraft.dispatchRef}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, dispatchRef: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Căn cứ văn bản 1 (in ở Phiếu đánh giá & Footer)
              </label>
              <textarea
                rows={2}
                value={settingsDraft.planRef1}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, planRef1: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Căn cứ văn bản 2 (in ở Phiếu đánh giá & Footer)
              </label>
              <textarea
                rows={2}
                value={settingsDraft.planRef2}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, planRef2: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Khái quát hình thức, đối tượng và kết quả tuyên truyền (Mục II.2)
              </label>
              <textarea
                rows={3}
                value={settingsDraft.propagandaSummary}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, propagandaSummary: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                III.1. Kết quả đạt được
              </label>
              <textarea
                rows={3}
                value={settingsDraft.achievements}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, achievements: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                III.2. Hạn chế, khó khăn, vướng mắc; nguyên nhân chưa hoàn thành
              </label>
              <textarea
                rows={3}
                value={settingsDraft.limitations}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, limitations: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                III.3. Kiến nghị, đề xuất (nếu có)
              </label>
              <textarea
                rows={2}
                value={settingsDraft.recommendations}
                onChange={(e) =>
                  setSettingsDraft((p) => ({ ...p, recommendations: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Nơi nhận (mỗi dòng 1 mục)
              </label>
              <textarea
                rows={2}
                value={settingsDraft.recipients}
                onChange={(e) => setSettingsDraft((p) => ({ ...p, recipients: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E0D8] flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Đang lưu...' : 'Lưu cấu hình đơn vị & báo cáo'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: ACCOUNTS & PASSWORD */}
      {tab === 'security' && (
        <AdminAccountsPanel
          adminSession={adminSession}
          accounts={adminAccounts}
          schools={allSchools}
          branches={branches}
          onSaveAccount={onSaveAdminAccount}
          onDeleteAccount={onDeleteAdminAccount}
          onChangeMasterPassword={onChangeMasterPassword}
          onNotify={showToast}
          onError={showErrorToast}
        />
      )}

      {/* GRADING MODAL */}
      {selectedSub && (
        <GradingModal
          submission={selectedSub}
          contest={contestMap.get(selectedSub.contestId || 'default_party_36') || contests[0]}
          settings={effectiveSettings}
          onClose={() => setSelectedSub(null)}
          onRequestReturn={() => {
            const target = selectedSub;
            setSelectedSub(null);
            setReturningSub(target);
          }}
          onSave={async (grade) => {
            await onSaveGrade(selectedSub.id, grade);
            setSelectedSub(null);
            showToast(`Đã lưu kết quả chấm điểm cho đồng chí ${selectedSub.fullName}.`);
          }}
          onDelete={async () => {
            await onDeleteSubmission(selectedSub.id);
            setSelectedSub(null);
            showToast('Đã xóa phiếu đánh giá.');
          }}
        />
      )}

      {/* RETURN / REJECT SUBMISSION MODAL */}
      {returningSub && (
        <ReturnSubmissionModal
          submission={returningSub}
          onClose={() => setReturningSub(null)}
          onConfirmReturn={async (reason) => {
            const name = returningSub.fullName;
            await onReturnSubmission(returningSub.id, reason, returningSub.returnCount ?? 0);
            setReturningSub(null);
            showToast(
              `Đã trả lại phiếu của đồng chí ${name} để bổ sung và nộp lại.`
            );
          }}
        />
      )}

      {/* PAPER ENTRY MODAL */}
      {paperOpen && (
        <PaperEntryModal
          school={activeSchool}
          branches={allowedBranches}
          defaultBranch={activeBranch || allowedBranches[0] || null}
          lockedBranch={isBranchAdmin}
          onClose={() => setPaperOpen(false)}
          onCreate={async (input) => {
            await onCreatePaper(input);
            setPaperOpen(false);
            showToast('Đã nhập phiếu giấy vào hệ thống.');
          }}
        />
      )}
    </div>
  );
}

/* ==================== GRADING MODAL ==================== */
function GradingModal({
  submission,
  contest,
  settings,
  onClose,
  onRequestReturn,
  onSave,
  onDelete,
}: {
  submission: EvaluationSubmission;
  contest?: Contest;
  settings: ReportSettings;
  onClose: () => void;
  onRequestReturn: () => void;
  onSave: (grade: GradeUpdateInput) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const isCustomContest =
    submission.formTemplate === 'standard_exam' ||
    submission.formTemplate === 'survey_assessment';
  const quizMax = settings.quizMaxScore ?? 30;
  const reflectionMax = Math.max(0, 40 - quizMax);
  const autoQuizScore = isCustomContest
    ? Math.min(40, Math.max(0, Number(submission.autoScore) || 0))
    : Number((((Number(submission.correctCount) || 0) / TOTAL_QUESTIONS) * quizMax).toFixed(1));
  const customQuestions = useMemo(
    () => (isCustomContest && contest ? flattenContestQuestions(contest.sections || []) : []),
    [isCustomContest, contest]
  );

  const [isExempt, setIsExempt] = useState(Boolean(submission.isExempt));
  const [studyFullyCompleted, setStudyFullyCompleted] = useState(
    typeof submission.studyFullyCompleted === 'boolean'
      ? submission.studyFullyCompleted
      : isFullyStudied(submission)
  );
  const [studyRemark, setStudyRemark] = useState(
    submission.studyRemark || settings.studyBatchLabel
  );
  const [scoreStudy, setScoreStudy] = useState(
    submission.isGraded ? submission.scoreStudy : isFullyStudied(submission) ? 50 : 0
  );
  const [scoreQuiz, setScoreQuiz] = useState(
    submission.isGraded && typeof submission.scoreQuiz === 'number'
      ? submission.scoreQuiz
      : autoQuizScore
  );
  const [scoreReflection, setScoreReflection] = useState(
    submission.isGraded && typeof submission.scoreReflection === 'number'
      ? submission.scoreReflection
      : submission.practiceReflection?.trim()
        ? reflectionMax
        : 0
  );
  const [reflectionQuality, setReflectionQuality] = useState<ReflectionQuality>(
    submission.reflectionQuality ||
      (submission.practiceReflection?.trim() ? 'relevant' : 'not_relevant')
  );
  const [reflectionRemark, setReflectionRemark] = useState(submission.reflectionRemark || '');
  const [hasPropaganda, setHasPropaganda] = useState(
    typeof submission.hasPropaganda === 'boolean'
      ? submission.hasPropaganda
      : Boolean(submission.propWithOrg || submission.propSelf)
  );
  const [propagandaEvidence, setPropagandaEvidence] = useState(
    submission.propagandaEvidence || submission.propMethod || ''
  );
  const [scorePropaganda, setScorePropaganda] = useState(
    submission.isGraded
      ? submission.scorePropaganda
      : submission.propWithOrg || submission.propSelf
        ? 10
        : 0
  );
  const [isConfirmed, setIsConfirmed] = useState(
    submission.isGraded ? submission.isConfirmed : isFullyStudied(submission)
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const scoreAwareness = Math.min(40, Math.max(0, Number((scoreQuiz + scoreReflection).toFixed(1))));
  const totalScore = Math.min(
    100,
    Math.max(0, Number((scoreStudy + scoreAwareness + scorePropaganda).toFixed(1)))
  );
  const classification = computeClassification(totalScore);

  const handleSave = async () => {
    setSaveError(null);
    setSaving(true);
    try {
      const confirmFlag = isConfirmed && studyFullyCompleted;
      await onSave({
        isExempt,
        studyFullyCompleted,
        studyRemark,
        scoreStudy,
        scoreQuiz,
        scoreReflection,
        scoreAwareness,
        reflectionQuality,
        reflectionRemark,
        hasPropaganda,
        propagandaEvidence,
        scorePropaganda,
        totalScore,
        classification,
        isConfirmed: confirmFlag,
        status: confirmFlag ? 'confirmed' : 'submitted',
        confirmDay: settings.reportDay || '...',
        confirmMonth: settings.reportMonth || '01',
        confirmYear: settings.reportYear || '2027',
      });
    } catch (err) {
      console.error('Save grade failed:', err);
      setSaveError(
        describeSubmissionSaveError(err).replace('bài làm', 'kết quả chấm điểm')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setSaveError(null);
    setDeleting(true);
    try {
      await onDelete();
    } catch (err) {
      console.error('Delete submission failed:', err);
      setSaveError('Không thể xóa phiếu khỏi hệ thống. Vui lòng thử lại.');
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg border border-[#E5E0D8] w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E5E0D8] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#1C1917]">
              Chấm điểm · {submission.fullName}
            </h3>
            <p className="text-xs text-[#57534E]">
              {submission.partyCell} ·{' '}
              {isCustomContest
                ? `Điểm tự động ${submission.autoScore ?? 0}/${submission.maxAutoScore ?? contest?.maxScore ?? 100}`
                : `Trắc nghiệm đúng ${submission.correctCount}/${TOTAL_QUESTIONS} câu (${(((Number(submission.correctCount) || 0) / TOTAL_QUESTIONS) * 100).toFixed(1)}%)`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#F5F2ED] cursor-pointer"
          >
            <X className="w-5 h-5 text-[#57534E]" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {submission.status === 'returned' && (
            <div className="bg-[#FFFBEB] border border-[#F59E0B] rounded-md p-3.5 text-xs text-[#78350F] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-[#92400E]">
                  Phiếu đang ở trạng thái Trả lại bổ sung
                  {(submission.returnCount ?? 0) > 1 ? ` (Lần ${submission.returnCount})` : ''}
                  {formatTimestampVi(submission.returnedAt)
                    ? ` · ${formatTimestampVi(submission.returnedAt)}`
                    : ''}
                </div>
                <div className="whitespace-pre-wrap">{submission.returnReason}</div>
              </div>
            </div>
          )}

          {submission.status !== 'returned' && (submission.returnCount ?? 0) > 0 && (
            <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-md p-3.5 text-xs text-[#1E40AF] space-y-1">
              <div className="font-semibold">
                Đảng viên đã bổ sung và nộp lại (sau {submission.returnCount} lần trả lại)
                {formatTimestampVi(submission.resubmittedAt)
                  ? ` · ${formatTimestampVi(submission.resubmittedAt)}`
                  : ''}
              </div>
              {submission.returnReason && (
                <div className="text-[#1E3A8A] whitespace-pre-wrap">
                  Yêu cầu trước đó: {submission.returnReason}
                </div>
              )}
            </div>
          )}

          {isCustomContest && customQuestions.length > 0 ? (
            <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-md p-4 space-y-2.5 text-xs">
              <div className="font-semibold text-[#1C1917]">
                Chi tiết câu trả lời ({contest?.title || submission.contestTitle || 'Cuộc thi'})
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {customQuestions.map((q) => (
                  <div key={q.id} className="border-t border-[#E5E0D8] pt-2">
                    <div className="font-medium text-[#1C1917]">
                      Câu {q.number} ({QUESTION_TYPE_LABELS[q.type]} · {q.points}đ): {q.prompt}
                    </div>
                    <div className="text-[#44403C] mt-0.5 whitespace-pre-wrap">
                      <strong>Trả lời:</strong>{' '}
                      {submission.customAnswers?.[q.id] || '(Chưa trả lời)'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-md p-4 space-y-2 text-xs">
              <div>
                <strong>Liên hệ, vận dụng của đảng viên:</strong>{' '}
                <span className="text-[#44403C] whitespace-pre-wrap">
                  {submission.practiceReflection || '(Chưa nhập nội dung)'}
                </span>
              </div>
              <div>
                <strong>Tuyên truyền:</strong>{' '}
                {submission.propWithOrg ? 'Cùng cấp ủy/đơn vị' : ''}
                {submission.propWithOrg && submission.propSelf ? '; ' : ''}
                {submission.propSelf ? 'Tự tuyên truyền' : ''}
                {!submission.propWithOrg && !submission.propSelf ? 'Chưa đánh dấu' : ''}
                {submission.propMethod ? ` — ${submission.propMethod}` : ''}
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[#57534E]">
            <input
              type="checkbox"
              checked={isExempt}
              onChange={(e) => setIsExempt(e.target.checked)}
              className="accent-[#8F1519]"
            />
            <span>Đảng viên thuộc diện miễn học tập, đánh giá</span>
          </label>

          <div className="space-y-2 border-t border-[#E5E0D8] pt-4">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[#1C1917]">
                1. Tham gia nghiên cứu, học tập (tối đa 50 điểm)
              </strong>
              <input
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={scoreStudy}
                onChange={(e) =>
                  setScoreStudy(Math.min(50, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-24 px-2.5 py-1 text-right font-mono tabular-nums border border-[#D6D0C6] rounded"
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={studyFullyCompleted}
                onChange={(e) => {
                  setStudyFullyCompleted(e.target.checked);
                  if (!e.target.checked) setIsConfirmed(false);
                }}
                className="accent-[#8F1519]"
              />
              <span>Đã học tập đầy đủ (không tính trùng)</span>
            </label>
            <input
              type="text"
              placeholder="Ghi chú đợt học tập / học bù..."
              value={studyRemark}
              onChange={(e) => setStudyRemark(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#D6D0C6] rounded"
            />
          </div>

          <div className="space-y-2 border-t border-[#E5E0D8] pt-4">
            <div className="flex items-center justify-between">
              <strong className="text-[#1C1917]">2. Kết quả nhận thức (tối đa 40 điểm)</strong>
              <span className="font-mono tabular-nums font-bold text-[#8F1519]">
                {scoreAwareness}/40
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[#57534E] mb-1">
                  Điểm trắc nghiệm (gợi ý: {autoQuizScore}/{quizMax})
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={0.1}
                  value={scoreQuiz}
                  onChange={(e) =>
                    setScoreQuiz(Math.min(40, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full px-2.5 py-1.5 font-mono tabular-nums border border-[#D6D0C6] rounded"
                />
              </div>
              <div>
                <label className="block text-[#57534E] mb-1">
                  Điểm liên hệ, vận dụng (tối đa {reflectionMax})
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step={0.5}
                  value={scoreReflection}
                  onChange={(e) =>
                    setScoreReflection(Math.min(40, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full px-2.5 py-1.5 font-mono tabular-nums border border-[#D6D0C6] rounded"
                />
              </div>
            </div>
            <div className="flex gap-4 text-xs pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={reflectionQuality === 'relevant'}
                  onChange={() => setReflectionQuality('relevant')}
                  className="accent-[#8F1519]"
                />
                <span>Liên hệ sát thực tiễn</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={reflectionQuality === 'not_relevant'}
                  onChange={() => setReflectionQuality('not_relevant')}
                  className="accent-[#8F1519]"
                />
                <span>Chưa sát / chưa thực hiện</span>
              </label>
            </div>
            <input
              type="text"
              placeholder="Nhận xét phần liên hệ, vận dụng..."
              value={reflectionRemark}
              onChange={(e) => setReflectionRemark(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#D6D0C6] rounded"
            />
          </div>

          <div className="space-y-2 border-t border-[#E5E0D8] pt-4">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[#1C1917]">3. Tham gia tuyên truyền (tối đa 10 điểm)</strong>
              <input
                type="number"
                min={0}
                max={10}
                step={0.5}
                value={scorePropaganda}
                onChange={(e) =>
                  setScorePropaganda(Math.min(10, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-24 px-2.5 py-1 text-right font-mono tabular-nums border border-[#D6D0C6] rounded"
              />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={hasPropaganda}
                onChange={(e) => {
                  setHasPropaganda(e.target.checked);
                  if (!e.target.checked) setScorePropaganda(0);
                }}
                className="accent-[#8F1519]"
              />
              <span>Đã tham gia tuyên truyền, có minh chứng</span>
            </label>
            <input
              type="text"
              placeholder="Ghi chú minh chứng tuyên truyền..."
              value={propagandaEvidence}
              onChange={(e) => setPropagandaEvidence(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#D6D0C6] rounded"
            />
          </div>

          <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#57534E]">Tổng điểm & Xếp loại</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#8F1519]">
                {totalScore}/100 · {getClassificationLabel(classification)}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#1C1917] cursor-pointer">
              <input
                type="checkbox"
                disabled={!studyFullyCompleted}
                checked={isConfirmed && studyFullyCompleted}
                onChange={(e) => setIsConfirmed(e.target.checked)}
                className="w-4 h-4 accent-[#166534]"
              />
              <span>Xác nhận hoàn thành & khóa phiếu</span>
            </label>
          </div>
          {saveError && (
            <div className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-md">
              {saveError}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E0D8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            {confirmingDelete ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#991B1B] font-medium">Xóa vĩnh viễn?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-2.5 py-1 bg-[#991B1B] text-white rounded cursor-pointer disabled:opacity-60"
                >
                  {deleting ? 'Đang xóa...' : 'Xác nhận'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="px-2.5 py-1 bg-[#F5F2ED] text-[#44403C] rounded cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#991B1B] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa phiếu</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRequestReturn}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Trả lại bổ sung</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-[#44403C] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-md cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving || deleting}
              onClick={handleSave}
              className="px-5 py-2 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu kết quả chấm'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== RETURN / REJECT MODAL ==================== */
const RETURN_REASON_PRESETS = [
  'Chưa điền đầy đủ thông tin chung (Phần 1).',
  'Thông tin hình thức tham gia học tập, quán triệt chưa chính xác.',
  'Nội dung liên hệ, vận dụng (Mục II) còn sơ sài, chưa sát chức trách nhiệm vụ.',
  'Chưa kê khai hình thức hoặc minh chứng tuyên truyền (Mục III).',
  'Kết quả trắc nghiệm chưa đạt yêu cầu, đề nghị nghiên cứu và làm lại.',
];

function ReturnSubmissionModal({
  submission,
  onClose,
  onConfirmReturn,
}: {
  submission: EvaluationSubmission;
  onClose: () => void;
  onConfirmReturn: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(
    submission.status === 'returned' ? submission.returnReason || '' : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const appendPreset = (preset: string) => {
    setError(null);
    setReason((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return preset;
      if (trimmed.includes(preset)) return prev;
      return `${trimmed}\n- ${preset}`;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (!cleaned) {
      setError('Vui lòng nhập lý do trả lại hoặc nội dung yêu cầu đảng viên bổ sung.');
      return;
    }
    setSaving(true);
    try {
      await onConfirmReturn(cleaned);
    } catch (err) {
      console.error('Return submission failed:', err);
      setError('Không thể trả lại phiếu lên hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg border border-[#E5E0D8] w-full max-w-xl max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-[#E5E0D8] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#1C1917]">
              Trả lại / Từ chối phiếu để bổ sung
            </h3>
            <p className="text-xs text-[#57534E] mt-0.5">
              {submission.fullName} · {submission.partyCell} · Trắc nghiệm{' '}
              {submission.correctCount}/{TOTAL_QUESTIONS}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#F5F2ED] cursor-pointer"
          >
            <X className="w-5 h-5 text-[#57534E]" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-sm">
          {(submission.isConfirmed || submission.isGraded) && (
            <div className="bg-[#FFFBEB] border border-[#F59E0B]/70 rounded-md px-3.5 py-2.5 text-xs text-[#92400E] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
              <span>
                Phiếu này hiện đã được chấm/xác nhận. Khi trả lại, hệ thống sẽ mở khóa chỉnh sửa,
                hủy trạng thái xác nhận và chuyển về danh sách <strong>Trả lại bổ sung</strong>.
              </span>
            </div>
          )}

          <div>
            <div className="text-xs font-medium text-[#57534E] mb-2">
              Chọn nhanh lý do phổ biến:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RETURN_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => appendPreset(preset)}
                  className="text-left text-[11px] px-2.5 py-1.5 rounded border border-[#E5E0D8] bg-[#FAF8F5] hover:bg-[#FEF3C7] hover:border-[#F59E0B] text-[#44403C] transition-colors cursor-pointer"
                >
                  + {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
              Lý do trả lại / Yêu cầu bổ sung <span className="text-[#8F1519]">*</span>
            </label>
            <textarea
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ghi rõ phần nào chưa đạt yêu cầu quy định để đảng viên bổ sung và nộp lại..."
              className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#B45309]/25 focus:border-[#B45309]"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-[#78716C]">
              <span>
                {submission.source === 'paper'
                  ? 'Phiếu giấy: quản trị viên có thể theo dõi và chấm lại sau khi bổ sung.'
                  : 'Đảng viên sẽ thấy lý do này tại mục “Phiếu của tôi” và được mở khóa nộp lại.'}
              </span>
              <span className="tabular-nums shrink-0 ml-2">{reason.length}/1000</span>
            </div>
          </div>

          {error && (
            <div className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E0D8] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-[#44403C] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-md cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-[#B45309] hover:bg-[#92400E] rounded-md cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{saving ? 'Đang xử lý...' : 'Xác nhận trả lại phiếu'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

/* ==================== PAPER ENTRY MODAL ==================== */
function PaperEntryModal({
  school,
  branches,
  defaultBranch,
  lockedBranch,
  onClose,
  onCreate,
}: {
  school: PartySchoolUnit;
  branches: PartyBranchConfig[];
  defaultBranch: PartyBranchConfig | null;
  lockedBranch: boolean;
  onClose: () => void;
  onCreate: (input: OnlineSubmissionInput & { isExempt?: boolean }) => Promise<void>;
}) {
  const [fullName, setFullName] = useState('');
  const [positionUnit, setPositionUnit] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState(
    defaultBranch?.id || branches[0]?.id || ''
  );
  const [customPartyCell, setCustomPartyCell] = useState(
    defaultBranch?.name || branches[0]?.name || 'Chi bộ 1'
  );
  const [studyProvincialConf, setStudyProvincialConf] = useState(true);
  const [studyLocalConf, setStudyLocalConf] = useState(false);
  const [studyMakeupOrOther, setStudyMakeupOrOther] = useState(false);
  const [answers, setAnswers] = useState<Record<string, AnswerOption | ''>>({});
  const [practiceReflection, setPracticeReflection] = useState('');
  const [propWithOrg, setPropWithOrg] = useState(false);
  const [propSelf, setPropSelf] = useState(false);
  const [propMethod, setPropMethod] = useState('');
  const [saving, setSaving] = useState(false);
  const [paperError, setPaperError] = useState<string | null>(null);

  const chosenBranchObj = branches.find((b) => b.id === selectedBranchId) || defaultBranch;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaperError(null);
    if (!fullName.trim()) {
      setPaperError('Vui lòng nhập họ và tên đảng viên.');
      return;
    }
    setSaving(true);
    try {
      await onCreate({
        fullName,
        positionUnit,
        partyCell: chosenBranchObj?.name || customPartyCell || 'Chi bộ 1',
        schoolId: school.id,
        schoolName: school.name,
        branchId: chosenBranchObj?.id || '',
        email: '',
        studyProvincialConf,
        studyProvincialLocation: '',
        studyLocalConf,
        studyLocalTime: '',
        studyLocalLocation: '',
        studyMakeupOrOther,
        studyMakeupTime: '',
        studyMakeupLocation: '',
        answers,
        practiceReflection,
        propWithOrg,
        propSelf,
        propMethod,
        propTimePlaceAudience: '',
      });
    } catch (err) {
      console.error('Create paper submission failed:', err);
      setPaperError('Không thể lưu phiếu giấy lên hệ thống. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-lg border border-[#E5E0D8] w-full max-w-3xl max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-[#E5E0D8] flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#1C1917]">Nhập nhanh phiếu giấy của đảng viên</h3>
            <p className="text-[11px] text-[#57534E]">{school.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-[#F5F2ED] cursor-pointer"
          >
            <X className="w-5 h-5 text-[#57534E]" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Họ và tên đảng viên *"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="px-3 py-2 border border-[#D6D0C6] rounded-md"
            />
            <input
              type="text"
              placeholder="Chức vụ, đơn vị công tác"
              value={positionUnit}
              onChange={(e) => setPositionUnit(e.target.value)}
              className="px-3 py-2 border border-[#D6D0C6] rounded-md"
            />
            {lockedBranch || branches.length === 0 ? (
              <input
                type="text"
                placeholder="Chi bộ"
                disabled={lockedBranch}
                value={chosenBranchObj?.name || customPartyCell}
                onChange={(e) => setCustomPartyCell(e.target.value)}
                className="px-3 py-2 border border-[#D6D0C6] rounded-md disabled:bg-[#F5F2ED]"
              />
            ) : (
              <select
                value={selectedBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value);
                  const found = branches.find((b) => b.id === e.target.value);
                  if (found) setCustomPartyCell(found.name);
                }}
                className="px-3 py-2 border border-[#D6D0C6] rounded-md bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={studyProvincialConf}
                onChange={(e) => setStudyProvincialConf(e.target.checked)}
                className="accent-[#8F1519]"
              />
              <span>Hội nghị ngày 24/12/2026</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={studyLocalConf}
                onChange={(e) => setStudyLocalConf(e.target.checked)}
                className="accent-[#8F1519]"
              />
              <span>Hội nghị cấp ủy cơ quan/địa phương</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={studyMakeupOrOther}
                onChange={(e) => setStudyMakeupOrOther(e.target.checked)}
                className="accent-[#8F1519]"
              />
              <span>Học bù / hình thức khác</span>
            </label>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-[#1C1917]">
              Khoanh nhanh đáp án 36 câu trắc nghiệm:
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {QUESTION_GROUPS.map((g) => (
                <div key={g.id} className="border border-[#E5E0D8] rounded p-3">
                  <div className="text-[11px] font-semibold text-[#57534E] mb-2">
                    Bảng {g.id}: {g.shortTitle}
                  </div>
                  <div className="space-y-1.5">
                    {getQuestionsByGroup(g.id).map((q) => (
                      <div key={q.id} className="flex items-center justify-between text-xs">
                        <span className="text-[#1C1917] tabular-nums">Câu {q.number}</span>
                        <div className="flex gap-1">
                          {(['A', 'B', 'C'] as AnswerOption[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                              className={`w-7 h-6 rounded border font-mono text-[11px] cursor-pointer ${
                                answers[q.id] === opt
                                  ? 'bg-[#8F1519] text-white border-[#8F1519]'
                                  : 'bg-white text-[#44403C] border-[#D6D0C6]'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            placeholder="Tóm tắt nội dung liên hệ, vận dụng (nếu có)"
            value={practiceReflection}
            onChange={(e) => setPracticeReflection(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-[#D6D0C6] rounded-md"
          />

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propWithOrg}
                onChange={(e) => setPropWithOrg(e.target.checked)}
                className="accent-[#8F1519]"
              />
              <span>Cùng cấp ủy tuyên truyền</span>
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={propSelf}
                onChange={(e) => setPropSelf(e.target.checked)}
                className="accent-[#8F1519]"
              />
              <span>Tự tuyên truyền</span>
            </label>
            <input
              type="text"
              placeholder="Hình thức tuyên truyền"
              value={propMethod}
              onChange={(e) => setPropMethod(e.target.value)}
              className="flex-1 min-w-[200px] px-2.5 py-1 border border-[#D6D0C6] rounded"
            />
          </div>
          <div className="text-[11px] text-[#78716C] tabular-nums">
            Đã nhập {QUESTIONS.filter((q) => answers[q.id]).length}/{TOTAL_QUESTIONS} câu hỏi.
          </div>
          {paperError && (
            <div className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-md">
              {paperError}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E5E0D8] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-[#44403C] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-md cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Lưu phiếu giấy'}
          </button>
        </div>
      </form>
    </div>
  );
}
