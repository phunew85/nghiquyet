/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AdminPasswordModal } from './components/AdminPasswordModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamView } from './components/ExamView';
import { Footer } from './components/Footer';
import { ExamRegistrationInfo, HomeView } from './components/HomeView';
import { MySubmissionView } from './components/MySubmissionView';
import { PrintCenterView, PrintDocType } from './components/PrintCenterView';
import { AppView, TopBar } from './components/TopBar';
import { buildDefaultPartyContest } from './lib/contests';
import { hashAdminPassword } from './lib/crypto';
import {
  createPaperSubmission,
  deleteAdminAccount,
  deleteBranch,
  deleteContest,
  deleteSchool,
  fetchAllAdminAccounts,
  fetchAllBranches,
  fetchAllContests,
  fetchAllSchools,
  fetchAllSubmissionsAdmin,
  fetchReportSettings,
  fetchSubmissionById,
  findExistingSubmissionByName,
  GradeUpdateInput,
  normalizeVietnameseName,
  OnlineSubmissionInput,
  removeSubmission,
  returnSubmission,
  saveAdminAccount,
  saveBranch,
  saveContest,
  SavedPublicSubmission,
  savePublicSubmission,
  saveReportSettings,
  saveSchool,
  saveSubmissionGrade,
  subscribeSubmissionById,
} from './lib/firestoreService';
import {
  buildDefaultBranchesFromSettings,
  buildDefaultSchoolFromSettings,
} from './lib/orgUtils';
import {
  AdminAccount,
  AdminSession,
  Contest,
  DEFAULT_CONTEST_ID,
  DEFAULT_REPORT_SETTINGS,
  DEFAULT_SCHOOL_ID,
  EvaluationSubmission,
  PartyBranchConfig,
  PartySchoolUnit,
  ReportSettings,
} from './types';

const MY_SUB_ID_KEY = 'cb1_nk_my_submission_id_v1';
const EXAM_SESSION_KEY = 'cb1_nk_exam_session_v1';

interface ExamSessionState {
  contestId: string;
  registration: ExamRegistrationInfo;
  startedAtMs: number;
}

const emptyRegistration = (
  defaultBranch = 'Chi bộ 1',
  defaultSchoolId = DEFAULT_SCHOOL_ID,
  defaultSchoolName = '',
  defaultBranchId = ''
): ExamRegistrationInfo => ({
  fullName: '',
  positionUnit: '',
  partyCell: defaultBranch,
  schoolId: defaultSchoolId,
  schoolName: defaultSchoolName,
  branchId: defaultBranchId,
  email: '',
  studyProvincialConf: true,
  studyProvincialLocation: '',
  studyLocalConf: false,
  studyLocalTime: '',
  studyLocalLocation: '',
  studyMakeupOrOther: false,
  studyMakeupTime: '',
  studyMakeupLocation: '',
});

function MainApp() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [settings, setSettings] = useState<ReportSettings>(DEFAULT_REPORT_SETTINGS);
  const [customContests, setCustomContests] = useState<Contest[]>([]);
  const [selectedContestId, setSelectedContestId] = useState<string>(DEFAULT_CONTEST_ID);
  const [lookupKeyword, setLookupKeyword] = useState('');

  // Exam session: ONLY created when user fills full info and clicks "Bắt đầu vào thi" on HomeView!
  const [examSession, setExamSession] = useState<ExamSessionState | null>(() => {
    try {
      const raw = localStorage.getItem(EXAM_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ExamSessionState;
      if (parsed && parsed.registration?.fullName && typeof parsed.startedAtMs === 'number') {
        const ageMs = Date.now() - parsed.startedAtMs;
        // Discard stale sessions older than 24h or with invalid future timestamps
        if (!Number.isFinite(parsed.startedAtMs) || ageMs > 24 * 60 * 60 * 1000 || ageMs < -5 * 60 * 1000) {
          localStorage.removeItem(EXAM_SESSION_KEY);
          return null;
        }
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  });

  // Member's own submission (tracked locally by submission ID — no login required)
  const [mySubId, setMySubId] = useState<string>(() => {
    try {
      return localStorage.getItem(MY_SUB_ID_KEY) || '';
    } catch {
      return '';
    }
  });
  const [mySubmission, setMySubmission] = useState<EvaluationSubmission | null>(null);
  const [myLoading, setMyLoading] = useState(false);
  const skipNextMyRefreshIdRef = useRef<string | null>(null);

  // Multi-school & branch state
  const [rawSchools, setRawSchools] = useState<PartySchoolUnit[]>([]);
  const [rawBranches, setRawBranches] = useState<PartyBranchConfig[]>([]);

  // Scoped admin session kept strictly in memory (no password hashes/tokens in browser storage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const isAdminUnlocked = Boolean(adminSession);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [pendingViewAfterLogin, setPendingViewAfterLogin] = useState<AppView | null>(null);
  const [allSubmissions, setAllSubmissions] = useState<EvaluationSubmission[]>([]);
  const [adminLoadError, setAdminLoadError] = useState<string | null>(null);

  // Print target shortcuts
  const [printDocType, setPrintDocType] = useState<PrintDocType>('evaluation');
  const [printSubId, setPrintSubId] = useState<string | null>(null);
  const [printSchoolId, setPrintSchoolId] = useState<string | undefined>(undefined);
  const [printBranchId, setPrintBranchId] = useState<string | undefined>(undefined);

  const persistedSchoolIds = useMemo(
    () => new Set(rawSchools.map((s) => s.id)),
    [rawSchools]
  );
  const persistedBranchIds = useMemo(
    () => new Set(rawBranches.map((b) => b.id)),
    [rawBranches]
  );

  // Merge Firestore schools/branches with backwards-compatible legacy defaults from settings/report
  const allSchools = useMemo<PartySchoolUnit[]>(() => {
    const hasDefault = rawSchools.some((s) => s.id === DEFAULT_SCHOOL_ID);
    if (hasDefault) return rawSchools;
    return [buildDefaultSchoolFromSettings(settings), ...rawSchools];
  }, [rawSchools, settings]);

  const allBranches = useMemo<PartyBranchConfig[]>(() => {
    const hasAnyDefaultSchoolBranch = rawBranches.some(
      (b) => b.schoolId === DEFAULT_SCHOOL_ID
    );
    if (hasAnyDefaultSchoolBranch) return rawBranches;
    return [...buildDefaultBranchesFromSettings(settings, DEFAULT_SCHOOL_ID), ...rawBranches];
  }, [rawBranches, settings]);

  // Merge built-in default 36-question Party contest with Firestore custom contests
  const allContests = useMemo<Contest[]>(() => {
    const defaultParty = buildDefaultPartyContest(settings);
    const hasCustomDefault = customContests.some((c) => c.id === DEFAULT_CONTEST_ID);
    if (hasCustomDefault) {
      return customContests;
    }
    return [defaultParty, ...customContests];
  }, [settings, customContests]);

  const activeContestId = settings.activeContestId || DEFAULT_CONTEST_ID;

  const selectedContest = useMemo<Contest>(() => {
    return (
      allContests.find((c) => c.id === selectedContestId) ||
      allContests.find((c) => c.id === activeContestId) ||
      allContests[0]
    );
  }, [allContests, selectedContestId, activeContestId]);

  const loadContests = useCallback(async () => {
    const list = await fetchAllContests();
    setCustomContests(list);
  }, []);

  const loadOrgData = useCallback(async () => {
    const [sch, br] = await Promise.all([fetchAllSchools(), fetchAllBranches()]);
    setRawSchools(sch);
    setRawBranches(br);
  }, []);

  // Load shared unit/report settings, org hierarchy & contests on mount
  useEffect(() => {
    void fetchReportSettings().then((s) => {
      setSettings(s);
      if (s.activeContestId) {
        setSelectedContestId(s.activeContestId);
      }
    });
    void loadContests();
    void loadOrgData();
  }, [loadContests, loadOrgData]);

  // Load member's own submission if ID exists
  const refreshMySubmission = useCallback(async (id: string) => {
    if (!id) {
      setMySubmission(null);
      return;
    }
    setMyLoading(true);
    try {
      const sub = await fetchSubmissionById(id);
      setMySubmission(sub);
      if (!sub) {
        try {
          localStorage.removeItem(MY_SUB_ID_KEY);
        } catch {
          // ignore
        }
        setMySubId('');
      }
    } finally {
      setMyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!mySubId) return;
    if (skipNextMyRefreshIdRef.current === mySubId) {
      skipNextMyRefreshIdRef.current = null;
      return;
    }
    void refreshMySubmission(mySubId);
  }, [mySubId, refreshMySubmission]);

  // Live single-document sync while viewing results so Chi ủy grades appear immediately
  useEffect(() => {
    if (activeView !== 'mine' || !mySubId) return;
    const unsubscribe = subscribeSubmissionById(mySubId, (updated) => {
      setMySubmission(updated);
      if (!updated) {
        try {
          localStorage.removeItem(MY_SUB_ID_KEY);
        } catch {
          // ignore
        }
        setMySubId('');
      }
    });
    return () => unsubscribe();
  }, [activeView, mySubId]);

  // Load all submissions, org configs, and accounts when admin is unlocked
  const refreshAdminData = useCallback(async () => {
    if (!isAdminUnlocked) return;
    setAdminLoadError(null);
    try {
      const [list, freshSettings, freshContests, freshSchools, freshBranches, freshAccounts] =
        await Promise.all([
          fetchAllSubmissionsAdmin(),
          fetchReportSettings(),
          fetchAllContests(),
          fetchAllSchools(),
          fetchAllBranches(),
          fetchAllAdminAccounts(),
        ]);
      setAllSubmissions(list);
      setSettings(freshSettings);
      setCustomContests(freshContests);
      setRawSchools(freshSchools);
      setRawBranches(freshBranches);
      setAdminAccounts(freshAccounts);
    } catch (error) {
      setAdminLoadError(
        error instanceof Error
          ? 'Không thể tải danh sách bài thi từ cơ sở dữ liệu. Vui lòng thử lại.'
          : 'Không thể tải dữ liệu quản trị.'
      );
    }
  }, [isAdminUnlocked]);

  useEffect(() => {
    if (isAdminUnlocked) {
      void refreshAdminData();
    }
  }, [isAdminUnlocked, refreshAdminData]);

  // Sync HTML document title with configured unit
  useEffect(() => {
    document.title = `Cổng Thi Trực Tuyến & Báo Cáo · ${settings.branchName}`;
  }, [settings.branchName]);

  const navigateTo = (view: AppView) => {
    if ((view === 'admin' || view === 'print') && !isAdminUnlocked) {
      setPendingViewAfterLogin(view);
      setShowAdminModal(true);
      return;
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminUnlockSuccess = (session: AdminSession) => {
    setAdminSession(session);
    setShowAdminModal(false);
    if (pendingViewAfterLogin) {
      setActiveView(pendingViewAfterLogin);
      setPendingViewAfterLogin(null);
    }
  };

  const handleAdminLogout = () => {
    setAdminSession(null);
    setAllSubmissions([]);
    setAdminAccounts([]);
    if (activeView === 'admin' || activeView === 'print') {
      setActiveView('home');
    }
  };

  const clearExamSession = () => {
    setExamSession(null);
    try {
      localStorage.removeItem(EXAM_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  // Start exam STRICTLY after homepage registration is validated & checked for duplicate full name
  const handleStartExamFromHome = async (
    info: ExamRegistrationInfo,
    contest: Contest
  ): Promise<{
    allowed: boolean;
    blockedSubmission?: EvaluationSubmission;
    message?: string;
  }> => {
    let existing: EvaluationSubmission | null = null;
    try {
      existing = await findExistingSubmissionByName(
        info.fullName,
        contest.id,
        info.schoolId || DEFAULT_SCHOOL_ID
      );
    } catch (err) {
      console.error('Duplicate name check failed:', err);
      return {
        allowed: false,
        message:
          'Không thể kiểm tra danh sách bài thi đã nộp do lỗi kết nối mạng. Vui lòng thử lại sau ít giây.',
      };
    }

    if (existing && existing.status !== 'returned') {
      return {
        allowed: false,
        blockedSubmission: existing,
        message: `Đảng viên "${existing.fullName}" đã nộp bài thi trong đợt thi này. Theo quy định, không được thi lại lần mới; chỉ được sửa lại bài khi quản trị viên / Chi ủy trả lại yêu cầu bổ sung.`,
      };
    }

    const effectiveInfo: ExamRegistrationInfo = existing
      ? { ...info, fullName: existing.fullName }
      : info;

    if (existing && existing.status === 'returned') {
      skipNextMyRefreshIdRef.current = existing.id;
      setMySubmission(existing);
      setMySubId(existing.id);
      try {
        localStorage.setItem(MY_SUB_ID_KEY, existing.id);
      } catch {
        // ignore
      }
    }

    const durationRaw = Number(contest.durationMinutes || settings.examDurationMinutes);
    const durationMs =
      (Number.isFinite(durationRaw) && durationRaw >= 5 ? durationRaw : 60) * 60 * 1000;
    const elapsedMs = examSession ? Date.now() - examSession.startedAtMs : Number.POSITIVE_INFINITY;
    const hasRemainingTime = elapsedMs >= 0 && elapsedMs < durationMs;

    const reuseExistingTimer =
      Boolean(examSession) &&
      hasRemainingTime &&
      examSession!.contestId === contest.id &&
      normalizeVietnameseName(examSession!.registration.fullName) ===
        normalizeVietnameseName(effectiveInfo.fullName);

    const nextSession: ExamSessionState = {
      contestId: contest.id,
      registration: effectiveInfo,
      startedAtMs: reuseExistingTimer ? examSession!.startedAtMs : Date.now(),
    };
    setExamSession(nextSession);
    setSelectedContestId(contest.id);
    try {
      localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
    setActiveView('exam');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return { allowed: true };
  };

  const handleRestartExamTimer = () => {
    if (!examSession) {
      setActiveView('home');
      return;
    }
    const nextSession: ExamSessionState = {
      ...examSession,
      startedAtMs: Date.now(),
    };
    setExamSession(nextSession);
    try {
      localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
  };

  const handlePublicSubmit = async (
    input: OnlineSubmissionInput
  ): Promise<SavedPublicSubmission> => {
    const contestId = input.contestId || DEFAULT_CONTEST_ID;
    let remoteExisting: EvaluationSubmission | null = null;
    try {
      remoteExisting = await findExistingSubmissionByName(
        input.fullName,
        contestId,
        input.schoolId || DEFAULT_SCHOOL_ID
      );
    } catch (err) {
      console.error('Pre-submit duplicate check failed:', err);
      throw new Error('DUPLICATE_CHECK_FAILED');
    }

    if (remoteExisting && remoteExisting.status !== 'returned') {
      skipNextMyRefreshIdRef.current = remoteExisting.id;
      setMySubmission(remoteExisting);
      setMySubId(remoteExisting.id);
      try {
        localStorage.setItem(MY_SUB_ID_KEY, remoteExisting.id);
      } catch {
        // ignore
      }
      throw new Error('DUPLICATE_SUBMISSION_NOT_RETURNED');
    }

    const sameContest = (mySubmission?.contestId || DEFAULT_CONTEST_ID) === contestId;
    const samePerson =
      normalizeVietnameseName(mySubmission?.fullName || '') ===
      normalizeVietnameseName(input.fullName || '');

    const targetReturnedId =
      remoteExisting?.status === 'returned'
        ? remoteExisting.id
        : mySubmission?.status === 'returned' && sameContest && samePerson
          ? mySubId
          : '';
    const isEditingReturned = Boolean(targetReturnedId);

    const saved = await savePublicSubmission(
      targetReturnedId,
      input,
      isEditingReturned,
      isEditingReturned
    );

    // Immediately show saved snapshot & prevent redundant getDoc effect from racing.
    skipNextMyRefreshIdRef.current = saved.id;
    setMySubmission(saved.submission);
    setMySubId(saved.id);
    try {
      localStorage.setItem(MY_SUB_ID_KEY, saved.id);
    } catch {
      // ignore
    }

    // Clear persisted exam timer so countdown stops immediately after saving.
    clearExamSession();

    // Background refreshes must never turn a successful save into a submit error.
    if (isAdminUnlocked) {
      void refreshAdminData().catch((err) => {
        console.warn('Background admin refresh failed after save:', err);
      });
    }
    return saved;
  };

  const handleStartNew = () => {
    setMySubId('');
    setMySubmission(null);
    clearExamSession();
    try {
      localStorage.removeItem(MY_SUB_ID_KEY);
    } catch {
      // ignore
    }
    setActiveView('home');
  };

  const handleOpenExistingSubmission = (sub: EvaluationSubmission) => {
    skipNextMyRefreshIdRef.current = sub.id;
    setMySubmission(sub);
    setMySubId(sub.id);
    try {
      localStorage.setItem(MY_SUB_ID_KEY, sub.id);
    } catch {
      // ignore
    }
    setLookupKeyword('');
    setActiveView('mine');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditExistingFromMine = () => {
    if (!mySubmission || mySubmission.status !== 'returned') {
      return;
    }
    const contestId = mySubmission.contestId || DEFAULT_CONTEST_ID;
    setSelectedContestId(contestId);
    const nextSession: ExamSessionState = {
      contestId,
      startedAtMs: Date.now(),
      registration: {
        fullName: mySubmission.fullName,
        positionUnit: mySubmission.positionUnit || '',
        partyCell: mySubmission.partyCell || settings.branchName || 'Chi bộ 1',
        schoolId: mySubmission.schoolId || DEFAULT_SCHOOL_ID,
        schoolName: mySubmission.schoolName || settings.parentCommitteeName || '',
        branchId: mySubmission.branchId || '',
        email: mySubmission.email || '',
        studyProvincialConf: mySubmission.studyProvincialConf,
        studyProvincialLocation: mySubmission.studyProvincialLocation || '',
        studyLocalConf: mySubmission.studyLocalConf,
        studyLocalTime: mySubmission.studyLocalTime || '',
        studyLocalLocation: mySubmission.studyLocalLocation || '',
        studyMakeupOrOther: mySubmission.studyMakeupOrOther,
        studyMakeupTime: mySubmission.studyMakeupTime || '',
        studyMakeupLocation: mySubmission.studyMakeupLocation || '',
      },
    };
    setExamSession(nextSession);
    try {
      localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
    setActiveView('exam');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveGrade = async (submissionId: string, grade: GradeUpdateInput) => {
    await saveSubmissionGrade(submissionId, grade);
    const safeConfirm = Boolean(grade.isConfirmed && grade.studyFullyCompleted);
    const patch = {
      isGraded: true,
      isExempt: Boolean(grade.isExempt),
      studyFullyCompleted: Boolean(grade.studyFullyCompleted),
      studyRemark: grade.studyRemark,
      scoreStudy: grade.scoreStudy,
      scoreQuiz: grade.scoreQuiz,
      scoreReflection: grade.scoreReflection,
      scoreAwareness: grade.scoreAwareness,
      reflectionQuality: grade.reflectionQuality,
      reflectionRemark: grade.reflectionRemark,
      hasPropaganda: Boolean(grade.hasPropaganda),
      propagandaEvidence: grade.propagandaEvidence,
      scorePropaganda: grade.scorePropaganda,
      totalScore: grade.totalScore,
      classification: grade.classification,
      isConfirmed: safeConfirm,
      status: (safeConfirm ? 'confirmed' : 'submitted') as 'confirmed' | 'submitted',
      confirmDay: grade.confirmDay,
      confirmMonth: grade.confirmMonth,
      confirmYear: grade.confirmYear,
    };
    setAllSubmissions((prev) => prev.map((s) => (s.id === submissionId ? { ...s, ...patch } : s)));
    if (submissionId === mySubId) {
      setMySubmission((prev) => (prev ? { ...prev, ...patch } : prev));
    }
    void refreshAdminData().catch(() => {});
  };

  const handleReturnSubmission = async (
    submissionId: string,
    reason: string,
    currentReturnCount = 0
  ) => {
    await returnSubmission(submissionId, reason, currentReturnCount);
    const patch = {
      status: 'returned' as const,
      isConfirmed: false,
      isGraded: false,
      classification: '' as const,
      returnReason: reason,
      returnCount: Math.max(1, Math.floor(currentReturnCount) + 1),
    };
    setAllSubmissions((prev) => prev.map((s) => (s.id === submissionId ? { ...s, ...patch } : s)));
    if (submissionId === mySubId) {
      setMySubmission((prev) => (prev ? { ...prev, ...patch } : prev));
    }
    void refreshAdminData().catch(() => {});
  };

  const handleCreatePaper = async (input: OnlineSubmissionInput & { isExempt?: boolean }) => {
    await createPaperSubmission(input);
    void refreshAdminData().catch(() => {});
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    await removeSubmission(submissionId);
    setAllSubmissions((prev) => prev.filter((s) => s.id !== submissionId));
    if (submissionId === mySubId) {
      setMySubId('');
      setMySubmission(null);
      try {
        localStorage.removeItem(MY_SUB_ID_KEY);
      } catch {
        // ignore
      }
    }
    void refreshAdminData().catch(() => {});
  };

  const handleSaveSettings = async (next: ReportSettings) => {
    await saveReportSettings(next);
    setSettings(next);
    // Keep contests/default_party_36 in sync if an admin previously saved it to Firestore
    const existingDefault = customContests.find((c) => c.id === DEFAULT_CONTEST_ID);
    if (existingDefault) {
      const nextDuration = Number(next.examDurationMinutes) >= 5 ? Number(next.examDurationMinutes) : 60;
      const nextOpen = next.isExamOpen !== false;
      if (
        existingDefault.isOpen !== nextOpen ||
        existingDefault.durationMinutes !== nextDuration ||
        (next.examLockMessage && existingDefault.lockMessage !== next.examLockMessage)
      ) {
        try {
          await saveContest(
            {
              ...existingDefault,
              isOpen: nextOpen,
              durationMinutes: nextDuration,
              lockMessage: next.examLockMessage || existingDefault.lockMessage,
            },
            true
          );
          await loadContests();
        } catch (err) {
          console.warn('Could not sync default contest with settings:', err);
        }
      }
    }
  };

  const handleSaveContest = async (
    contestData: Omit<Contest, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ) => {
    await saveContest(contestData, isExisting);
    await loadContests();
    if (contestData.id === DEFAULT_CONTEST_ID) {
      const nextSettings: ReportSettings = {
        ...settings,
        isExamOpen: contestData.isOpen,
        examDurationMinutes: contestData.durationMinutes,
        examLockMessage: contestData.lockMessage || settings.examLockMessage,
      };
      await saveReportSettings(nextSettings);
      setSettings(nextSettings);
    }
  };

  const handleDeleteContest = async (contestId: string) => {
    await deleteContest(contestId);
    await loadContests();
    if (selectedContestId === contestId) {
      setSelectedContestId(DEFAULT_CONTEST_ID);
    }
  };

  const handleSetActiveContest = async (contestId: string) => {
    const next = { ...settings, activeContestId: contestId };
    await saveReportSettings(next);
    setSettings(next);
    setSelectedContestId(contestId);
  };

  const handleToggleContestOpen = async (contest: Contest) => {
    const nextOpen = !contest.isOpen;
    if (contest.id === DEFAULT_CONTEST_ID) {
      const nextSettings = { ...settings, isExamOpen: nextOpen };
      await saveReportSettings(nextSettings);
      setSettings(nextSettings);
    }
    const existsInDb = customContests.some((c) => c.id === contest.id);
    if (existsInDb) {
      await saveContest({ ...contest, isOpen: nextOpen }, true);
      await loadContests();
    }
  };

  const handleSaveSchool = async (
    schoolData: Omit<PartySchoolUnit, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ): Promise<string> => {
    const savedId = await saveSchool(schoolData, isExisting);
    await loadOrgData();
    if (savedId === DEFAULT_SCHOOL_ID) {
      const nextSettings: ReportSettings = {
        ...settings,
        higherCommitteeName: schoolData.higherCommitteeName || settings.higherCommitteeName,
        parentCommitteeName: schoolData.name || settings.parentCommitteeName,
        provinceLocation: schoolData.provinceLocation || settings.provinceLocation,
        reportPlace: schoolData.reportPlace || settings.reportPlace,
        secretaryName: schoolData.secretaryName || settings.secretaryName,
        totalMembers: Number(schoolData.totalMembers) || settings.totalMembers,
        exemptMembers: Number(schoolData.exemptMembers) || 0,
      };
      try {
        await saveReportSettings(nextSettings);
        setSettings(nextSettings);
      } catch (err) {
        console.warn('Could not sync default school to report settings:', err);
      }
    }
    return savedId;
  };

  const handleDeleteSchool = async (schoolId: string) => {
    await deleteSchool(schoolId);
    await loadOrgData();
  };

  const handleSaveBranch = async (
    branchData: Omit<PartyBranchConfig, 'createdAt' | 'updatedAt'>,
    isExisting: boolean
  ): Promise<string> => {
    const savedId = await saveBranch(branchData, isExisting);
    await loadOrgData();
    return savedId;
  };

  const handleDeleteBranch = async (branchId: string) => {
    await deleteBranch(branchId);
    await loadOrgData();
  };

  const handleSaveAdminAccount = async (
    accountData: Omit<AdminAccount, 'createdAt' | 'updatedAt' | 'passwordHash'> & {
      newPassword?: string;
      existingPasswordHash?: string;
    },
    isExisting: boolean
  ) => {
    await saveAdminAccount(accountData, isExisting);
    const list = await fetchAllAdminAccounts();
    setAdminAccounts(list);
  };

  const handleDeleteAdminAccount = async (accountId: string) => {
    await deleteAdminAccount(accountId);
    setAdminAccounts((prev) => prev.filter((a) => a.id !== accountId));
  };

  const handleChangeMasterPassword = async (newPwd: string) => {
    const nextHash = await hashAdminPassword(newPwd.trim());
    const next = { ...settings, adminPasswordHash: nextHash };
    await saveReportSettings(next);
    setSettings(next);
  };

  const initialRegInfo = useMemo<ExamRegistrationInfo>(() => {
    if (examSession?.registration) return examSession.registration;
    const firstSchool = allSchools[0];
    const firstBranch = allBranches.find((b) => b.schoolId === (firstSchool?.id || DEFAULT_SCHOOL_ID));
    return emptyRegistration(
      firstBranch?.name || settings.branchName || 'Chi bộ 1',
      firstSchool?.id || DEFAULT_SCHOOL_ID,
      firstSchool?.name || settings.parentCommitteeName || '',
      firstBranch?.id || ''
    );
  }, [examSession, allSchools, allBranches, settings.branchName, settings.parentCommitteeName]);

  return (
    <div className="print-app-shell min-h-screen flex flex-col bg-[#FAF8F5] text-[#1C1917]">
      <TopBar
        activeView={activeView}
        onChangeView={navigateTo}
        settings={settings}
        isAdminUnlocked={isAdminUnlocked}
        adminLabel={adminSession?.displayName}
        mySubmissionReturned={mySubmission?.status === 'returned'}
        onRequestAdminLogin={() => {
          setPendingViewAfterLogin('admin');
          setShowAdminModal(true);
        }}
        onAdminLogout={handleAdminLogout}
      />

      <main className="print-main flex-1">
        {activeView === 'home' && (
          <HomeView
            settings={settings}
            schools={allSchools}
            branches={allBranches}
            contests={allContests}
            selectedContest={selectedContest}
            onSelectContest={(id) => setSelectedContestId(id)}
            initialRegistration={initialRegInfo}
            mySubmission={mySubmission}
            hasActiveTimer={Boolean(
              examSession?.startedAtMs &&
                (() => {
                  const target = allContests.find((c) => c.id === examSession.contestId);
                  const rawMin = Number(target?.durationMinutes || settings.examDurationMinutes);
                  const ms = (Number.isFinite(rawMin) && rawMin >= 5 ? rawMin : 60) * 60 * 1000;
                  const elapsed = Date.now() - examSession.startedAtMs;
                  return elapsed >= 0 && elapsed < ms;
                })()
            )}
            onStartExam={handleStartExamFromHome}
            onResumeExam={() => setActiveView('exam')}
            onOpenExistingSubmission={handleOpenExistingSubmission}
            onLookupResult={(kw) => {
              setLookupKeyword(kw);
              setActiveView('mine');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoMine={() => {
              setLookupKeyword('');
              setActiveView('mine');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {activeView === 'exam' && (() => {
          const activeExamContest = examSession
            ? allContests.find((c) => c.id === examSession.contestId) || selectedContest
            : selectedContest;
          const matchingExisting =
            mySubmission &&
            examSession &&
            (mySubmission.contestId || DEFAULT_CONTEST_ID) === activeExamContest.id &&
            normalizeVietnameseName(mySubmission.fullName) ===
              normalizeVietnameseName(examSession.registration.fullName)
              ? mySubmission
              : null;

          return (
            <ExamView
              settings={settings}
              contest={activeExamContest}
              registration={examSession?.registration || null}
              startedAtMs={examSession?.startedAtMs || null}
              existingSubmission={matchingExisting}
              onSubmit={handlePublicSubmit}
              onRestartTimer={handleRestartExamTimer}
              onGoHome={() => {
                setActiveView('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onGoMine={() => {
                setActiveView('mine');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          );
        })()}

        {activeView === 'mine' && (
          <MySubmissionView
            settings={settings}
            contests={allContests}
            submission={mySubmission}
            loading={myLoading}
            initialSearchKeyword={lookupKeyword}
            onSelectSubmission={(sub) => {
              skipNextMyRefreshIdRef.current = sub.id;
              setMySubmission(sub);
              setMySubId(sub.id);
              try {
                localStorage.setItem(MY_SUB_ID_KEY, sub.id);
              } catch {
                // ignore
              }
            }}
            onRefresh={() => {
              if (mySubId) void refreshMySubmission(mySubId);
            }}
            onEdit={handleEditExistingFromMine}
            onGoHome={() => {
              setActiveView('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartNew={handleStartNew}
          />
        )}

        {(activeView === 'admin' || activeView === 'print') && isAdminUnlocked && adminLoadError && (
          <div className="max-w-5xl mx-auto px-4 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span>{adminLoadError}</span>
              <button
                type="button"
                onClick={() => void refreshAdminData()}
                className="px-3 py-1.5 rounded border border-red-300 bg-white font-medium text-red-800 hover:bg-red-100"
              >
                Thử lại
              </button>
            </div>
          </div>
        )}

        {activeView === 'admin' && isAdminUnlocked && adminSession && (
          <AdminDashboardView
            adminSession={adminSession}
            submissions={allSubmissions}
            settings={settings}
            schools={allSchools}
            branches={allBranches}
            persistedSchoolIds={persistedSchoolIds}
            persistedBranchIds={persistedBranchIds}
            adminAccounts={adminAccounts}
            contests={allContests}
            activeContestId={activeContestId}
            onSaveContest={handleSaveContest}
            onDeleteContest={handleDeleteContest}
            onSetActiveContest={handleSetActiveContest}
            onToggleContestOpen={handleToggleContestOpen}
            onSaveSchool={handleSaveSchool}
            onDeleteSchool={handleDeleteSchool}
            onSaveBranch={handleSaveBranch}
            onDeleteBranch={handleDeleteBranch}
            onSaveAdminAccount={handleSaveAdminAccount}
            onDeleteAdminAccount={handleDeleteAdminAccount}
            onChangeMasterPassword={handleChangeMasterPassword}
            onSaveGrade={handleSaveGrade}
            onReturnSubmission={handleReturnSubmission}
            onCreatePaper={handleCreatePaper}
            onDeleteSubmission={handleDeleteSubmission}
            onSaveSettings={handleSaveSettings}
            onPrintSubmission={(id) => {
              setPrintDocType('evaluation');
              setPrintSubId(id);
              setActiveView('print');
            }}
            onGoPrintReport={(sId, bId) => {
              setPrintDocType('report');
              setPrintSchoolId(sId);
              setPrintBranchId(bId);
              setActiveView('print');
            }}
            onGoPrintRoster={(sId, bId) => {
              setPrintDocType('roster');
              setPrintSchoolId(sId);
              setPrintBranchId(bId);
              setActiveView('print');
            }}
          />
        )}

        {activeView === 'print' && isAdminUnlocked && (
          <PrintCenterView
            submissions={allSubmissions}
            settings={settings}
            adminSession={adminSession}
            schools={allSchools}
            branches={allBranches}
            contests={allContests}
            initialDocType={printDocType}
            initialSubmissionId={printSubId}
            initialSchoolId={printSchoolId}
            initialBranchId={printBranchId}
          />
        )}
      </main>

      <Footer
        settings={settings}
        onChangeView={navigateTo}
        isAdminUnlocked={isAdminUnlocked}
      />

      {showAdminModal && (
        <AdminPasswordModal
          storedHash={settings.adminPasswordHash}
          onSuccess={handleAdminUnlockSuccess}
          onClose={() => {
            setShowAdminModal(false);
            setPendingViewAfterLogin(null);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
