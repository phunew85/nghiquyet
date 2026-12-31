import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { gradeAnswers, QUESTIONS } from '../data/questions';
import {
  Classification,
  DEFAULT_REPORT_SETTINGS,
  EvaluationSubmission,
  ReflectionQuality,
  ReportSettings,
} from '../types';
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
}

export async function savePublicSubmission(
  submissionId: string,
  input: OnlineSubmissionInput,
  isExisting: boolean,
  isResubmittingReturned = false
): Promise<string> {
  const targetId = isExisting && submissionId ? submissionId : generateSubmissionId('sub');
  const path = `submissions/${targetId}`;
  const cleanedAnswers = cleanAnswersMap(input.answers);
  const graded = gradeAnswers(cleanedAnswers);

  const sharedFields = {
    fullName: clampStr(input.fullName, 120),
    positionUnit: clampStr(input.positionUnit, 200),
    partyCell: clampStr(input.partyCell || 'Chi bộ 1', 120),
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
    correctCount: graded.totalCorrect,
    answeredCount: graded.totalAnswered,
    practiceReflection: (input.practiceReflection ?? '').trim().slice(0, 8000),
    propWithOrg: Boolean(input.propWithOrg),
    propSelf: Boolean(input.propSelf),
    propMethod: (input.propMethod ?? '').trim().slice(0, 1000),
    propTimePlaceAudience: (input.propTimePlaceAudience ?? '').trim().slice(0, 1000),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isExisting) {
      await updateDoc(
        doc(db, 'submissions', targetId),
        isResubmittingReturned
          ? {
              ...sharedFields,
              status: 'submitted',
              isGraded: false,
              isConfirmed: false,
              classification: '',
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
    return targetId;
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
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
  const path = `submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'submissions', submissionId), {
      isGraded: true,
      isExempt: Boolean(grade.isExempt),
      studyFullyCompleted: Boolean(grade.studyFullyCompleted),
      studyRemark: clampStr(grade.studyRemark, 400),
      scoreStudy: clampNum(grade.scoreStudy, 0, 50),
      scoreQuiz: clampNum(grade.scoreQuiz, 0, 40),
      scoreReflection: clampNum(grade.scoreReflection, 0, 40),
      scoreAwareness: clampNum(grade.scoreAwareness, 0, 40),
      reflectionQuality: grade.reflectionQuality,
      reflectionRemark: clampStr(grade.reflectionRemark, 500),
      hasPropaganda: Boolean(grade.hasPropaganda),
      propagandaEvidence: clampStr(grade.propagandaEvidence, 500),
      scorePropaganda: clampNum(grade.scorePropaganda, 0, 10),
      totalScore: clampNum(grade.totalScore, 0, 100),
      classification: grade.classification,
      isConfirmed: Boolean(grade.isConfirmed && grade.studyFullyCompleted),
      status: grade.status,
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
  const id = generateSubmissionId('paper');
  const path = `submissions/${id}`;
  const cleanedAnswers = cleanAnswersMap(input.answers);
  const graded = gradeAnswers(cleanedAnswers);

  try {
    await setDoc(doc(db, 'submissions', id), {
      ownerId: id,
      source: 'paper',
      fullName: clampStr(input.fullName, 120),
      positionUnit: clampStr(input.positionUnit, 200),
      partyCell: clampStr(input.partyCell || 'Chi bộ 1', 120),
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
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
