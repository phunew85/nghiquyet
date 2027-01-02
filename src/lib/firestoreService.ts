import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { gradeAnswers, QUESTIONS } from '../data/questions';
import {
  AdminAccount,
  AdminSession,
  Classification,
  Contest,
  ContestSection,
  DEFAULT_CONTEST_ID,
  DEFAULT_REPORT_SETTINGS,
  DEFAULT_SCHOOL_ID,
  EvaluationSubmission,
  FormTemplateType,
  PartyBranchConfig,
  PartySchoolUnit,
  ReflectionQuality,
  ReportSettings,
} from '../types';
import { hashAdminPassword, verifyAdminPassword } from './crypto';
import { countContestQuestions, gradeCustomContestAnswers, safeParseSections } from './contests';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';

function cleanAnswersMap(answers: Record<string, string>): Record<string, 'A' | 'B' | 'C' | ''> {
  const result: Record<string, 'A' | 'B' | 'C' | ''> = {};
  for (const q of QUESTIONS) {
    const val = answers[q.id];
    if (val === 'A' || val === 'B' || val === 'C') {
      result[q.id] = val;
    } else {
      result[q.id] = '';
    }
  }
  return result;
}

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Number(val.toFixed(2))));
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function describeSubmissionSaveError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // not a JSON-wrapped error
  }
  const lower = inner.toLowerCase();
  if (raw === 'VALIDATION_EMPTY_NAME' || lower.includes('validation_empty_name')) {
    return 'Họ và tên thí sinh không được để trống. Vui lòng quay lại Trang chủ kiểm tra thông tin.';
  }
  if (
    raw === 'DUPLICATE_SUBMISSION_NOT_RETURNED' ||
    lower.includes('duplicate_submission_not_returned')
  ) {
    return 'Họ và tên này đã có bài thi được ghi nhận trong đợt thi hiện tại. Đảng viên không được thi lại lần mới và chỉ được sửa bài khi quản trị viên / Chi ủy trả lại yêu cầu bổ sung.';
  }
  if (raw === 'DUPLICATE_CHECK_FAILED' || lower.includes('duplicate_check_failed')) {
    return 'Không thể kiểm tra danh sách bài đã nộp do lỗi kết nối mạng. Vui lòng thử lại.';
  }
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'Hệ thống đã tạm chạm hạn mức lưu trữ trong ngày. Vui lòng thử lại sau hoặc báo Cấp ủy hỗ trợ.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Không thể lưu bài do dữ liệu gửi lên chưa hợp lệ hoặc thiếu quyền ghi. Vui lòng kiểm tra lại họ tên, câu trả lời và thử nộp lại.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Kết nối mạng không ổn định hoặc tạm mất kết nối tới hệ thống. Bài làm vẫn được lưu nháp trên máy, vui lòng thử nộp lại.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'Không tìm thấy phiếu cũ để cập nhật. Vui lòng thử nộp lại để hệ thống tạo phiếu mới.';
  }
  if (lower.includes('invalid-argument')) {
    return 'Nội dung bài làm có trường vượt quá giới hạn ký tự cho phép. Vui lòng rút gọn và thử nộp lại.';
  }
  return 'Không thể lưu bài làm lên hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại.';
}

export function normalizeVietnameseName(name: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getSubmissionRecencyMs(sub: EvaluationSubmission): number {
  const upd = sub.updatedAt?.toMillis?.();
  if (typeof upd === 'number' && Number.isFinite(upd)) return upd;
  const crt = sub.createdAt?.toMillis?.();
  if (typeof crt === 'number' && Number.isFinite(crt)) return crt;
  return Number(sub.submittedAtMs) || 0;
}

export async function findExistingSubmissionByName(
  fullName: string,
  contestId: string,
  schoolId?: string
): Promise<EvaluationSubmission | null> {
  const targetName = normalizeVietnameseName(fullName);
  if (!targetName) return null;
  const targetContest = (contestId || DEFAULT_CONTEST_ID).trim() || DEFAULT_CONTEST_ID;
  const targetSchool = (schoolId || '').trim() || DEFAULT_SCHOOL_ID;
  const all = await fetchAllSubmissionsAdmin();
  const matches = all.filter((s) => {
    const subContest = (s.contestId || DEFAULT_CONTEST_ID).trim() || DEFAULT_CONTEST_ID;
    const subSchool = (s.schoolId || '').trim() || DEFAULT_SCHOOL_ID;
    return (
      normalizeVietnameseName(s.fullName) === targetName &&
      subContest === targetContest &&
      subSchool === targetSchool
    );
  });
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const diff = getSubmissionRecencyMs(b) - getSubmissionRecencyMs(a);
    if (diff !== 0) return diff;
    // On exact tie, prefer non-returned so duplicate blocking fails safely
    if (a.status !== 'returned' && b.status === 'returned') return -1;
    if (a.status === 'returned' && b.status !== 'returned') return 1;
    return 0;
  });
  return matches[0];
}

export interface SavedPublicSubmission {
  id: string;
  submission: EvaluationSubmission;
}

export function generateSubmissionId(prefix = 'sub'): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function fetchSubmissionById(id: string): Promise<EvaluationSubmission | null> {
  if (!id) return null;
  const path = `submissions/${id}`;
  try {
    const snap = await getDoc(doc(db, 'submissions', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<EvaluationSubmission, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeSubmissionById(
  id: string,
  onUpdate: (sub: EvaluationSubmission | null) => void,
  onError?: (error: unknown) => void
): () => void {
  if (!id) return () => {};
  const path = `submissions/${id}`;
  return onSnapshot(
    doc(db, 'submissions', id),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ id: snap.id, ...(snap.data() as Omit<EvaluationSubmission, 'id'>) });
    },
    (error) => {
      console.error('Firestore live subscription error:', path, error);
      onError?.(error);
    }
  );
}

export async function fetchAllSubmissionsAdmin(): Promise<EvaluationSubmission[]> {
  const path = 'submissions';
  try {
    const onlineQuery = query(
      collection(db, path),
      where('source', '==', 'online'),
      limit(500)
    );
    const paperQuery = query(
      collection(db, path),
      where('source', '==', 'paper'),
      limit(500)
    );
    const [onlineSnap, paperSnap] = await Promise.all([
      getDocs(onlineQuery),
      getDocs(paperQuery),
    ]);
    const byId = new Map<string, EvaluationSubmission>();
    for (const d of onlineSnap.docs) {
      byId.set(d.id, {
        id: d.id,
        ...(d.data() as Omit<EvaluationSubmission, 'id'>),
      });
    }
    for (const d of paperSnap.docs) {
      byId.set(d.id, {
        id: d.id,
        ...(d.data() as Omit<EvaluationSubmission, 'id'>),
      });
    }
    return Array.from(byId.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface OnlineSubmissionInput {
  fullName: string;
  positionUnit: string;
  partyCell: string;
  email: string;
  studyProvincialConf: boolean;
  studyProvincialLocation: string;
  studyLocalConf: boolean;
  studyLocalTime: string;
  studyLocalLocation: string;
  studyMakeupOrOther: boolean;
  studyMakeupTime: string;
  studyMakeupLocation: string;
  answers: Record<string, string>;
  practiceReflection: string;
  propWithOrg: boolean;
  propSelf: boolean;
  propMethod: string;
  propTimePlaceAudience: string;
  // Multi-contest optional metadata
  contestId?: string;
  contestTitle?: string;
  formTemplate?: FormTemplateType;
  startedAtMs?: number;
  customAnswers?: Record<string, string>;
  contestSections?: ContestSection[];
  // Multi-school & multi-branch optional metadata
  schoolId?: string;
  schoolName?: string;
  branchId?: string;
}

export async function savePublicSubmission(
  submissionId: string,
  input: OnlineSubmissionInput,
  isExisting: boolean,
  isResubmittingReturned = false
): Promise<SavedPublicSubmission> {
  const safeFullName = clampStr(input.fullName, 120);
  if (!safeFullName) {
    throw new Error('VALIDATION_EMPTY_NAME');
  }

  let shouldUpdateExisting = Boolean(isExisting && submissionId);
  let targetId = shouldUpdateExisting ? submissionId : generateSubmissionId('sub');

  // If trying to update a previously returned submission, ensure it still exists
  // and conforms to required immutable ownership/source/timestamp fields.
  if (shouldUpdateExisting) {
    try {
      const existingSnap = await getDoc(doc(db, 'submissions', targetId));
      if (!existingSnap.exists()) {
        shouldUpdateExisting = false;
        targetId = generateSubmissionId('sub');
      } else {
        const existingData = existingSnap.data() as Record<string, unknown>;
        if (
          existingData.source !== 'online' ||
          typeof existingData.ownerId !== 'string' ||
          !existingData.ownerId ||
          !existingData.createdAt
        ) {
          shouldUpdateExisting = false;
          targetId = generateSubmissionId('sub');
        }
      }
    } catch {
      // If pre-check read fails (e.g. flaky network), still try creating/updating safely
      // and fall back cleanly below if update reports not-found.
    }
  }

  const path = `submissions/${targetId}`;
  const isCustom =
    input.formTemplate === 'standard_exam' || input.formTemplate === 'survey_assessment';

  const cleanedAnswers = isCustom ? {} : cleanAnswersMap(input.answers || {});
  let correctCount = 0;
  let answeredCount = 0;
  let autoScore = 0;
  let maxAutoScore = 0;
  const cleanCustomAnswers: Record<string, string> = {};

  if (isCustom && input.contestSections && input.contestSections.length > 0) {
    const rawCustom = input.customAnswers || {};
    const keys = Object.keys(rawCustom)
      .filter((k) => k.trim().length > 0)
      .slice(0, 150);
    for (const k of keys) {
      cleanCustomAnswers[k] = String(rawCustom[k] ?? '').slice(0, 4000);
    }
    const gradedCustom = gradeCustomContestAnswers(input.contestSections, cleanCustomAnswers);
    correctCount = gradedCustom.correctCount;
    answeredCount = gradedCustom.answeredCount;
    autoScore = gradedCustom.autoScore;
    maxAutoScore = gradedCustom.maxAutoScore;
  } else {
    const graded = gradeAnswers(cleanedAnswers);
    correctCount = graded.totalCorrect;
    answeredCount = graded.totalAnswered;
    autoScore = graded.totalCorrect;
    maxAutoScore = QUESTIONS.length;
  }

  const safeStartedAtMs = clampInt(Number(input.startedAtMs) || 0, 0, 4102444800000);
  const safeSubmittedAtMs = clampInt(Date.now(), 0, 4102444800000);
  const safePartyCell = clampStr(input.partyCell || 'Chi bộ 1', 120) || 'Chi bộ 1';
  const safeContestId = clampStr(input.contestId || DEFAULT_CONTEST_ID, 128) || DEFAULT_CONTEST_ID;
  const safeFormTemplate: FormTemplateType =
    input.formTemplate === 'standard_exam' ||
    input.formTemplate === 'survey_assessment' ||
    input.formTemplate === 'party_awareness_36'
      ? input.formTemplate
      : 'party_awareness_36';

  const sharedFields: Record<string, unknown> = {
    fullName: safeFullName,
    positionUnit: clampStr(input.positionUnit, 200),
    partyCell: safePartyCell,
    email: clampStr(input.email, 160),
    studyProvincialConf: Boolean(input.studyProvincialConf),
    studyProvincialLocation: clampStr(input.studyProvincialLocation, 200),
    studyLocalConf: Boolean(input.studyLocalConf),
    studyLocalTime: clampStr(input.studyLocalTime, 100),
    studyLocalLocation: clampStr(input.studyLocalLocation, 200),
    studyMakeupOrOther: Boolean(input.studyMakeupOrOther),
    studyMakeupTime: clampStr(input.studyMakeupTime, 100),
    studyMakeupLocation: clampStr(input.studyMakeupLocation, 200),
    answers: cleanedAnswers,
    correctCount: clampNum(correctCount, 0, 150),
    answeredCount: clampNum(answeredCount, 0, 150),
    practiceReflection: (input.practiceReflection ?? '').trim().slice(0, 8000),
    propWithOrg: Boolean(input.propWithOrg),
    propSelf: Boolean(input.propSelf),
    propMethod: (input.propMethod ?? '').trim().slice(0, 1000),
    propTimePlaceAudience: (input.propTimePlaceAudience ?? '').trim().slice(0, 1000),
    contestId: safeContestId,
    contestTitle: clampStr(input.contestTitle || '', 240),
    formTemplate: safeFormTemplate,
    startedAtMs: safeStartedAtMs,
    submittedAtMs: safeSubmittedAtMs,
    customAnswers: cleanCustomAnswers,
    autoScore: clampNum(autoScore, 0, 1000),
    maxAutoScore: clampNum(maxAutoScore, 0, 1000),
    schoolId: clampStr(input.schoolId || DEFAULT_SCHOOL_ID, 128) || DEFAULT_SCHOOL_ID,
    schoolName: clampStr(input.schoolName || '', 200),
    branchId: clampStr(input.branchId || '', 128),
    updatedAt: serverTimestamp(),
  };

  const buildLocalSnapshot = (finalId: string): EvaluationSubmission => ({
    id: finalId,
    ownerId: finalId,
    source: 'online',
    fullName: safeFullName,
    positionUnit: clampStr(input.positionUnit, 200),
    partyCell: safePartyCell,
    email: clampStr(input.email, 160),
    studyProvincialConf: Boolean(input.studyProvincialConf),
    studyProvincialLocation: clampStr(input.studyProvincialLocation, 200),
    studyLocalConf: Boolean(input.studyLocalConf),
    studyLocalTime: clampStr(input.studyLocalTime, 100),
    studyLocalLocation: clampStr(input.studyLocalLocation, 200),
    studyMakeupOrOther: Boolean(input.studyMakeupOrOther),
    studyMakeupTime: clampStr(input.studyMakeupTime, 100),
    studyMakeupLocation: clampStr(input.studyMakeupLocation, 200),
    answers: cleanedAnswers,
    correctCount: clampNum(correctCount, 0, 150),
    answeredCount: clampNum(answeredCount, 0, 150),
    practiceReflection: (input.practiceReflection ?? '').trim().slice(0, 8000),
    propWithOrg: Boolean(input.propWithOrg),
    propSelf: Boolean(input.propSelf),
    propMethod: (input.propMethod ?? '').trim().slice(0, 1000),
    propTimePlaceAudience: (input.propTimePlaceAudience ?? '').trim().slice(0, 1000),
    contestId: safeContestId,
    contestTitle: clampStr(input.contestTitle || '', 240),
    formTemplate: safeFormTemplate,
    startedAtMs: safeStartedAtMs,
    submittedAtMs: safeSubmittedAtMs,
    customAnswers: cleanCustomAnswers,
    autoScore: clampNum(autoScore, 0, 1000),
    maxAutoScore: clampNum(maxAutoScore, 0, 1000),
    schoolId: clampStr(input.schoolId || DEFAULT_SCHOOL_ID, 128) || DEFAULT_SCHOOL_ID,
    schoolName: clampStr(input.schoolName || '', 200),
    branchId: clampStr(input.branchId || '', 128),
    status: 'submitted',
    isGraded: false,
    scoreStudy: 0,
    scoreAwareness: 0,
    scorePropaganda: 0,
    totalScore: 0,
    classification: '',
    isConfirmed: false,
  });

  try {
    if (shouldUpdateExisting) {
      await updateDoc(
        doc(db, 'submissions', targetId),
        isResubmittingReturned
          ? {
              ...sharedFields,
              status: 'submitted',
              isGraded: false,
              isConfirmed: false,
              classification: '',
              scoreStudy: 0,
              scoreAwareness: 0,
              scorePropaganda: 0,
              totalScore: 0,
              resubmittedAt: serverTimestamp(),
            }
          : sharedFields
      );
    } else {
      await setDoc(doc(db, 'submissions', targetId), {
        ownerId: targetId,
        source: 'online',
        ...sharedFields,
        status: 'submitted',
        isGraded: false,
        scoreStudy: 0,
        scoreAwareness: 0,
        scorePropaganda: 0,
        totalScore: 0,
        classification: '',
        isConfirmed: false,
        createdAt: serverTimestamp(),
      });
    }
    return {
      id: targetId,
      submission: buildLocalSnapshot(targetId),
    };
  } catch (error) {
    handleFirestoreError(
      error,
      shouldUpdateExisting ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export interface GradeUpdateInput {
  studyFullyCompleted: boolean;
  studyRemark: string;
  isExempt: boolean;
  scoreStudy: number;
  scoreQuiz: number;
  scoreReflection: number;
  scoreAwareness: number;
  reflectionQuality: ReflectionQuality;
  reflectionRemark: string;
  hasPropaganda: boolean;
  propagandaEvidence: string;
  scorePropaganda: number;
  totalScore: number;
  classification: Classification;
  isConfirmed: boolean;
  status: 'submitted' | 'confirmed';
  confirmDay: string;
  confirmMonth: string;
  confirmYear: string;
}

export async function saveSubmissionGrade(
  submissionId: string,
  grade: GradeUpdateInput
): Promise<void> {
  if (!submissionId) {
    throw new Error('MISSING_SUBMISSION_ID');
  }
  const path = `submissions/${submissionId}`;
  const safeReflectionQuality: ReflectionQuality =
    grade.reflectionQuality === 'relevant' || grade.reflectionQuality === 'not_relevant'
      ? grade.reflectionQuality
      : '';
  const safeClassification: Classification =
    grade.classification === 'tot' ||
    grade.classification === 'dat' ||
    grade.classification === 'chua_dat'
      ? grade.classification
      : '';
  const safeConfirm = Boolean(grade.isConfirmed && grade.studyFullyCompleted);
  const safeStatus: 'submitted' | 'confirmed' = safeConfirm ? 'confirmed' : 'submitted';

  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      isGraded: true,
      isExempt: Boolean(grade.isExempt),
      studyFullyCompleted: Boolean(grade.studyFullyCompleted),
      studyRemark: clampStr(grade.studyRemark, 400),
      scoreStudy: clampNum(grade.scoreStudy, 0, 50),
      scoreQuiz: clampNum(grade.scoreQuiz, 0, 100),
      scoreReflection: clampNum(grade.scoreReflection, 0, 100),
      scoreAwareness: clampNum(grade.scoreAwareness, 0, 100),
      reflectionQuality: safeReflectionQuality,
      reflectionRemark: clampStr(grade.reflectionRemark, 500),
      hasPropaganda: Boolean(grade.hasPropaganda),
      propagandaEvidence: clampStr(grade.propagandaEvidence, 500),
      scorePropaganda: clampNum(grade.scorePropaganda, 0, 100),
      totalScore: clampNum(grade.totalScore, 0, 1000),
      classification: safeClassification,
      isConfirmed: safeConfirm,
      status: safeStatus,
      confirmDay: clampStr(grade.confirmDay, 10),
      confirmMonth: clampStr(grade.confirmMonth, 10),
      confirmYear: clampStr(grade.confirmYear, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function returnSubmission(
  submissionId: string,
  reason: string,
  currentReturnCount = 0
): Promise<void> {
  const path = `submissions/${submissionId}`;
  const nextCount = clampNum(Math.floor(currentReturnCount) + 1, 1, 50);
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      status: 'returned',
      isConfirmed: false,
      isGraded: false,
      classification: '',
      returnReason: clampStr(reason, 1000),
      returnedAt: serverTimestamp(),
      returnCount: nextCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createPaperSubmission(
  input: OnlineSubmissionInput & { isExempt?: boolean }
): Promise<string> {
  const safeFullName = clampStr(input.fullName, 120);
  if (!safeFullName) {
    throw new Error('VALIDATION_EMPTY_NAME');
  }
  const id = generateSubmissionId('paper');
  const path = `submissions/${id}`;
  const cleanedAnswers = cleanAnswersMap(input.answers || {});
  const graded = gradeAnswers(cleanedAnswers);

  try {
    await setDoc(doc(db, 'submissions', id), {
      ownerId: id,
      source: 'paper',
      fullName: safeFullName,
      positionUnit: clampStr(input.positionUnit, 200),
      partyCell: clampStr(input.partyCell || 'Chi bộ 1', 120) || 'Chi bộ 1',
      email: clampStr(input.email, 160),
      studyProvincialConf: Boolean(input.studyProvincialConf),
      studyProvincialLocation: clampStr(input.studyProvincialLocation, 200),
      studyLocalConf: Boolean(input.studyLocalConf),
      studyLocalTime: clampStr(input.studyLocalTime, 100),
      studyLocalLocation: clampStr(input.studyLocalLocation, 200),
      studyMakeupOrOther: Boolean(input.studyMakeupOrOther),
      studyMakeupTime: clampStr(input.studyMakeupTime, 100),
      studyMakeupLocation: clampStr(input.studyMakeupLocation, 200),
      isExempt: Boolean(input.isExempt),
      answers: cleanedAnswers,
      correctCount: graded.totalCorrect,
      answeredCount: graded.totalAnswered,
      practiceReflection: (input.practiceReflection ?? '').trim().slice(0, 8000),
      propWithOrg: Boolean(input.propWithOrg),
      propSelf: Boolean(input.propSelf),
      propMethod: (input.propMethod ?? '').trim().slice(0, 1000),
      propTimePlaceAudience: (input.propTimePlaceAudience ?? '').trim().slice(0, 1000),
      contestId: clampStr(input.contestId || DEFAULT_CONTEST_ID, 128) || DEFAULT_CONTEST_ID,
      contestTitle: clampStr(input.contestTitle || '', 240),
      formTemplate: 'party_awareness_36',
      customAnswers: {},
      autoScore: graded.totalCorrect,
      maxAutoScore: QUESTIONS.length,
      schoolId: clampStr(input.schoolId || DEFAULT_SCHOOL_ID, 128) || DEFAULT_SCHOOL_ID,
      schoolName: clampStr(input.schoolName || '', 200),
      branchId: clampStr(input.branchId || '', 128),
      status: 'submitted',
      isGraded: false,
      scoreStudy: 0,
      scoreAwareness: 0,
      scorePropaganda: 0,
      totalScore: 0,
      classification: '',
      isConfirmed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSubmission(submissionId: string): Promise<void> {
  const path = `submissions/${submissionId}`;
  try {
    await deleteDoc(doc(db, 'submissions', submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchReportSettings(): Promise<ReportSettings> {
  const path = 'settings/report';
  try {
    const snap = await getDoc(doc(db, 'settings', 'report'));
    if (!snap.exists()) return DEFAULT_REPORT_SETTINGS;
    return {
      ...DEFAULT_REPORT_SETTINGS,
      ...(snap.data() as Partial<ReportSettings>),
    };
  } catch (error) {
    console.warn('Could not load settings, using defaults:', error);
    return DEFAULT_REPORT_SETTINGS;
  }
}

export async function saveReportSettings(settings: ReportSettings): Promise<void> {
  const path = 'settings/report';
  try {
    await setDoc(doc(db, 'settings', 'report'), {
      higherCommitteeName: clampStr(settings.higherCommitteeName, 180),
      parentCommitteeName: clampStr(settings.parentCommitteeName, 180),
      branchName: clampStr(settings.branchName, 100),
      branchList: clampStr(settings.branchList, 1000),
      provinceLocation: clampStr(settings.provinceLocation, 120),
      reportNumber: clampStr(settings.reportNumber, 60),
      reportPlace: clampStr(settings.reportPlace, 60),
      reportDay: clampStr(settings.reportDay, 10),
      reportMonth: clampStr(settings.reportMonth, 10),
      reportYear: clampStr(settings.reportYear, 10),
      dispatchRef: clampStr(settings.dispatchRef, 400),
      planRef1: clampStr(settings.planRef1, 500),
      planRef2: clampStr(settings.planRef2, 500),
      studyBatchLabel: clampStr(settings.studyBatchLabel, 120),
      totalMembers: clampNum(settings.totalMembers, 0, 5000),
      exemptMembers: clampNum(settings.exemptMembers, 0, 5000),
      quizMaxScore: clampNum(settings.quizMaxScore, 0, 40),
      propagandaSummary: (settings.propagandaSummary ?? '').slice(0, 2000),
      achievements: (settings.achievements ?? '').slice(0, 3000),
      limitations: (settings.limitations ?? '').slice(0, 3000),
      recommendations: (settings.recommendations ?? '').slice(0, 2000),
      reportAuthorLabel: clampStr(settings.reportAuthorLabel, 200),
      recipients: (settings.recipients ?? '').slice(0, 400),
      secretaryName: clampStr(settings.secretaryName, 120),
      adminPasswordHash: clampStr(settings.adminPasswordHash, 128),
      isExamOpen: settings.isExamOpen !== false,
      examLockMessage: clampStr(settings.examLockMessage, 500),
      examDurationMinutes: clampNum(
        typeof settings.examDurationMinutes === 'number' ? settings.examDurationMinutes : 60,
        5,
        240
      ),
      examDeadlineIso: clampStr(settings.examDeadlineIso, 40),
      examDeadlineWarningHours: clampNum(
        typeof settings.examDeadlineWarningHours === 'number'
          ? settings.examDeadlineWarningHours
          : 24,
        1,
        720
      ),
      examDeadlineMessage: (settings.examDeadlineMessage ?? '').trim().slice(0, 500),
      activeContestId: clampStr(settings.activeContestId || DEFAULT_CONTEST_ID, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function searchSubmissionsPublic(keyword: string): Promise<EvaluationSubmission[]> {
  const trimmed = keyword.trim();
  if (!trimmed) return [];
  // First try direct document lookup by submission ID
  if (/^[a-zA-Z0-9_-]{8,128}$/.test(trimmed)) {
    const direct = await fetchSubmissionById(trimmed).catch(() => null);
    if (direct) return [direct];
  }
  const needle = trimmed.toLowerCase();
  const all = await fetchAllSubmissionsAdmin().catch(() => [] as EvaluationSubmission[]);
  return all
    .filter(
      (s) =>
        s.fullName.toLowerCase().includes(needle) ||
        s.id.toLowerCase() === needle ||
        (s.partyCell || '').toLowerCase().includes(needle)
    )
    .slice(0, 20);
}

export async function fetchAllContests(): Promise<Contest[]> {
  const path = 'contests';
  try {
    const activeQ = query(collection(db, path), where('isArchived', '==', false), limit(100));
    const archivedQ = query(collection(db, path), where('isArchived', '==', true), limit(100));
    const [activeSnap, archivedSnap] = await Promise.all([getDocs(activeQ), getDocs(archivedQ)]);
    const map = new Map<string, Contest>();
    for (const d of [...activeSnap.docs, ...archivedSnap.docs]) {
      const data = d.data() as Record<string, unknown>;
      const sections = safeParseSections(String(data.sectionsJson || '[]'));
      map.set(d.id, {
        id: d.id,
        code: String(data.code || ''),
        title: String(data.title || 'Cuộc thi'),
        subtitle: String(data.subtitle || ''),
        launchSummary: String(data.launchSummary || ''),
        rulesText: String(data.rulesText || ''),
        documentRefs: String(data.documentRefs || ''),
        startDateLabel: String(data.startDateLabel || ''),
        endDateLabel: String(data.endDateLabel || ''),
        formTemplate: (data.formTemplate as FormTemplateType) || 'standard_exam',
        durationMinutes: Number(data.durationMinutes) || 60,
        isOpen: Boolean(data.isOpen),
        isArchived: Boolean(data.isArchived),
        lockMessage: String(data.lockMessage || ''),
        maxScore: Number(data.maxScore) || 100,
        passScore: Number(data.passScore) || 50,
        goodScore: Number(data.goodScore) || 80,
        totalQuestions: Number(data.totalQuestions) || countContestQuestions(sections),
        sections,
        createdAt: (data.createdAt as Contest['createdAt']) ?? null,
        updatedAt: (data.updatedAt as Contest['updatedAt']) ?? null,
      });
    }
    return Array.from(map.values());
  } catch (error) {
    console.warn('Could not load contests:', error);
    return [];
  }
}

export async function saveContest(
  contest: Omit<Contest, 'createdAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<string> {
  const id = contest.id && /^[a-zA-Z0-9_-]+$/.test(contest.id)
    ? contest.id
    : generateSubmissionId('ct');
  const path = `contests/${id}`;
  const sectionsJson = JSON.stringify(contest.sections || []).slice(0, 199000);
  const totalQuestions = countContestQuestions(contest.sections || []);

  const payload = {
    code: clampStr(contest.code, 64),
    title: clampStr(contest.title || 'Cuộc thi mới', 240),
    subtitle: clampStr(contest.subtitle, 360),
    launchSummary: (contest.launchSummary ?? '').trim().slice(0, 4000),
    rulesText: (contest.rulesText ?? '').trim().slice(0, 4000),
    documentRefs: (contest.documentRefs ?? '').trim().slice(0, 2000),
    startDateLabel: clampStr(contest.startDateLabel, 120),
    endDateLabel: clampStr(contest.endDateLabel, 120),
    formTemplate: contest.formTemplate || 'standard_exam',
    durationMinutes: clampNum(contest.durationMinutes || 60, 5, 360),
    isOpen: Boolean(contest.isOpen),
    isArchived: Boolean(contest.isArchived),
    lockMessage: clampStr(contest.lockMessage, 600),
    maxScore: clampNum(contest.maxScore || 100, 1, 1000),
    passScore: clampNum(contest.passScore ?? 50, 0, 1000),
    goodScore: clampNum(contest.goodScore ?? 80, 0, 1000),
    totalQuestions: clampNum(totalQuestions, 0, 200),
    sectionsJson,
    updatedAt: serverTimestamp(),
  };

  let shouldUpdate = isExisting;
  if (shouldUpdate) {
    try {
      const snap = await getDoc(doc(db, 'contests', id));
      if (!snap.exists()) {
        shouldUpdate = false;
      }
    } catch {
      // Keep shouldUpdate and handle error normally below
    }
  }

  try {
    if (shouldUpdate) {
      await updateDoc(doc(db, 'contests', id), payload);
    } else {
      await setDoc(doc(db, 'contests', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, shouldUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteContest(contestId: string): Promise<void> {
  if (!contestId || contestId === DEFAULT_CONTEST_ID) return;
  const path = `contests/${contestId}`;
  try {
    await deleteDoc(doc(db, 'contests', contestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==================== MULTI-SCHOOL (ĐẢNG BỘ) & BRANCH (CHI BỘ) ==================== */

export async function fetchAllSchools(): Promise<PartySchoolUnit[]> {
  const path = 'schools';
  try {
    const activeQ = query(collection(db, path), where('isActive', '==', true), limit(100));
    const inactiveQ = query(collection(db, path), where('isActive', '==', false), limit(100));
    const [aSnap, iSnap] = await Promise.all([getDocs(activeQ), getDocs(inactiveQ)]);
    const list: PartySchoolUnit[] = [];
    for (const d of [...aSnap.docs, ...iSnap.docs]) {
      list.push({
        id: d.id,
        ...(d.data() as Omit<PartySchoolUnit, 'id'>),
      });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  } catch (error) {
    console.warn('Could not load schools:', error);
    return [];
  }
}

export async function saveSchool(
  school: Omit<PartySchoolUnit, 'createdAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<string> {
  const id =
    school.id && /^[a-zA-Z0-9_-]{1,128}$/.test(school.id)
      ? school.id
      : generateSubmissionId('sch');
  const path = `schools/${id}`;
  const payload = {
    code: clampStr(school.code, 64),
    name: clampStr(school.name || 'Đảng bộ trường mới', 200),
    higherCommitteeName: clampStr(school.higherCommitteeName, 180),
    reportHeaderTitle: clampStr(school.reportHeaderTitle || 'ĐẢNG ỦY', 120),
    provinceLocation: clampStr(school.provinceLocation, 120),
    reportPlace: clampStr(school.reportPlace, 60),
    reportNumber: clampStr(school.reportNumber, 60),
    reportDay: clampStr(school.reportDay, 10),
    reportMonth: clampStr(school.reportMonth, 10),
    reportYear: clampStr(school.reportYear, 10),
    dispatchRef: clampStr(school.dispatchRef, 400),
    planRef1: clampStr(school.planRef1, 500),
    planRef2: clampStr(school.planRef2, 500),
    studyBatchLabel: clampStr(school.studyBatchLabel, 120),
    totalMembers: clampNum(Number(school.totalMembers) || 0, 0, 10000),
    exemptMembers: clampNum(Number(school.exemptMembers) || 0, 0, 10000),
    secretaryName: clampStr(school.secretaryName, 120),
    reportAuthorLabel: clampStr(school.reportAuthorLabel, 200),
    recipients: (school.recipients ?? '').slice(0, 400),
    propagandaSummary: (school.propagandaSummary ?? '').slice(0, 2000),
    achievements: (school.achievements ?? '').slice(0, 3000),
    limitations: (school.limitations ?? '').slice(0, 3000),
    recommendations: (school.recommendations ?? '').slice(0, 2000),
    isActive: school.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  let shouldUpdate = isExisting;
  if (shouldUpdate) {
    try {
      const snap = await getDoc(doc(db, 'schools', id));
      if (!snap.exists()) shouldUpdate = false;
    } catch {
      // keep shouldUpdate
    }
  }

  try {
    if (shouldUpdate) {
      await updateDoc(doc(db, 'schools', id), payload);
    } else {
      await setDoc(doc(db, 'schools', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, shouldUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSchool(schoolId: string): Promise<void> {
  if (!schoolId || schoolId === DEFAULT_SCHOOL_ID) return;
  const path = `schools/${schoolId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllBranches(): Promise<PartyBranchConfig[]> {
  const path = 'branches';
  try {
    const activeQ = query(collection(db, path), where('isActive', '==', true), limit(300));
    const inactiveQ = query(collection(db, path), where('isActive', '==', false), limit(200));
    const [aSnap, iSnap] = await Promise.all([getDocs(activeQ), getDocs(inactiveQ)]);
    const list: PartyBranchConfig[] = [];
    for (const d of [...aSnap.docs, ...iSnap.docs]) {
      list.push({
        id: d.id,
        ...(d.data() as Omit<PartyBranchConfig, 'id'>),
      });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  } catch (error) {
    console.warn('Could not load branches:', error);
    return [];
  }
}

export async function saveBranch(
  branch: Omit<PartyBranchConfig, 'createdAt' | 'updatedAt'>,
  isExisting: boolean
): Promise<string> {
  const id =
    branch.id && /^[a-zA-Z0-9_-]{1,128}$/.test(branch.id)
      ? branch.id
      : generateSubmissionId('br');
  const path = `branches/${id}`;
  const payload = {
    schoolId: clampStr(branch.schoolId || DEFAULT_SCHOOL_ID, 128) || DEFAULT_SCHOOL_ID,
    name: clampStr(branch.name || 'Chi bộ mới', 120),
    reportNumber: clampStr(branch.reportNumber, 60),
    reportDay: clampStr(branch.reportDay, 10),
    reportMonth: clampStr(branch.reportMonth, 10),
    reportYear: clampStr(branch.reportYear, 10),
    totalMembers: clampNum(Number(branch.totalMembers) || 0, 0, 5000),
    exemptMembers: clampNum(Number(branch.exemptMembers) || 0, 0, 5000),
    secretaryName: clampStr(branch.secretaryName, 120),
    reportAuthorLabel: clampStr(branch.reportAuthorLabel, 200),
    recipients: (branch.recipients ?? '').slice(0, 400),
    propagandaSummary: (branch.propagandaSummary ?? '').slice(0, 2000),
    achievements: (branch.achievements ?? '').slice(0, 3000),
    limitations: (branch.limitations ?? '').slice(0, 3000),
    recommendations: (branch.recommendations ?? '').slice(0, 2000),
    isActive: branch.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  let shouldUpdate = isExisting;
  if (shouldUpdate) {
    try {
      const snap = await getDoc(doc(db, 'branches', id));
      if (!snap.exists()) shouldUpdate = false;
    } catch {
      // keep shouldUpdate
    }
  }

  try {
    if (shouldUpdate) {
      const { schoolId: _ignore, ...updateOnly } = payload;
      void _ignore;
      await updateDoc(doc(db, 'branches', id), updateOnly);
    } else {
      await setDoc(doc(db, 'branches', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, shouldUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBranch(branchId: string): Promise<void> {
  if (!branchId) return;
  const path = `branches/${branchId}`;
  try {
    await deleteDoc(doc(db, 'branches', branchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ==================== MULTI-ROLE ADMIN ACCOUNTS ==================== */

export function normalizeAdminUsername(username: string): string {
  return (username || '').trim().toLowerCase();
}

export async function fetchAllAdminAccounts(): Promise<AdminAccount[]> {
  const path = 'adminAccounts';
  try {
    const q1 = query(collection(db, path), where('role', '==', 'school_admin'), limit(200));
    const q2 = query(collection(db, path), where('role', '==', 'branch_admin'), limit(300));
    const [s1, s2] = await Promise.all([getDocs(q1), getDocs(q2)]);
    const list: AdminAccount[] = [];
    for (const d of [...s1.docs, ...s2.docs]) {
      list.push({
        id: d.id,
        ...(d.data() as Omit<AdminAccount, 'id'>),
      });
    }
    return list.sort((a, b) => a.username.localeCompare(b.username, 'vi'));
  } catch (error) {
    console.warn('Could not load adminAccounts:', error);
    return [];
  }
}

export async function saveAdminAccount(
  account: Omit<AdminAccount, 'createdAt' | 'updatedAt' | 'passwordHash'> & {
    newPassword?: string;
    existingPasswordHash?: string;
  },
  isExisting: boolean
): Promise<string> {
  const safeUsername = normalizeAdminUsername(account.username);
  if (!/^[a-z0-9._-]{3,40}$/.test(safeUsername)) {
    throw new Error('INVALID_USERNAME');
  }
  const passwordHash = account.newPassword?.trim()
    ? await hashAdminPassword(account.newPassword.trim())
    : account.existingPasswordHash || '';
  if (passwordHash.length !== 64) {
    throw new Error('INVALID_PASSWORD');
  }

  const id =
    account.id && /^[a-zA-Z0-9_-]{1,128}$/.test(account.id)
      ? account.id
      : generateSubmissionId('acc');
  const path = `adminAccounts/${id}`;

  const payload = {
    username: safeUsername,
    displayName: clampStr(account.displayName || safeUsername, 120),
    role: account.role === 'school_admin' ? 'school_admin' : 'branch_admin',
    schoolId: clampStr(account.schoolId || DEFAULT_SCHOOL_ID, 128) || DEFAULT_SCHOOL_ID,
    branchId: account.role === 'branch_admin' ? clampStr(account.branchId, 128) : '',
    passwordHash,
    isActive: account.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isExisting) {
      const { username: _u, ...updateFields } = payload;
      void _u;
      await updateDoc(doc(db, 'adminAccounts', id), updateFields);
    } else {
      await setDoc(doc(db, 'adminAccounts', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAdminAccount(accountId: string): Promise<void> {
  if (!accountId) return;
  const path = `adminAccounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'adminAccounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function verifyScopedAdminLogin(
  usernameInput: string,
  passwordInput: string,
  storedMasterHash?: string
): Promise<AdminSession | null> {
  const username = normalizeAdminUsername(usernameInput);
  const password = (passwordInput || '').trim();
  if (!password) return null;

  // Empty username or "admin" verifies against master system password
  if (!username || username === 'admin') {
    const ok = await verifyAdminPassword(password, storedMasterHash);
    if (!ok) return null;
    return {
      accountId: 'master_admin',
      username: 'admin',
      displayName: 'Quản trị hệ thống',
      role: 'super_admin',
      schoolId: '',
      branchId: '',
      isMaster: true,
    };
  }

  const accounts = await fetchAllAdminAccounts();
  const matched = accounts.find((a) => normalizeAdminUsername(a.username) === username);
  if (!matched || !matched.isActive) return null;
  const inputHash = await hashAdminPassword(password);
  if (inputHash !== matched.passwordHash) return null;

  return {
    accountId: matched.id,
    username: matched.username,
    displayName: matched.displayName,
    role: matched.role,
    schoolId: matched.schoolId,
    branchId: matched.role === 'branch_admin' ? matched.branchId : '',
    isMaster: false,
  };
}
