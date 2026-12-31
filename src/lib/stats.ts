import { QUESTION_GROUPS, QUESTIONS } from '../data/questions';
import { Classification, EvaluationSubmission, ReportSettings } from '../types';

export function computeClassification(totalScore: number): Exclude<Classification, ''> {
  if (totalScore >= 80) return 'tot';
  if (totalScore >= 70) return 'dat';
  return 'chua_dat';
}

export function getClassificationLabel(c: Classification): string {
  switch (c) {
    case 'tot':
      return 'Tốt';
    case 'dat':
      return 'Đạt yêu cầu';
    case 'chua_dat':
      return 'Chưa đạt yêu cầu';
    default:
      return 'Chưa xếp loại';
  }
}

export function isFullyStudied(s: EvaluationSubmission): boolean {
  if (typeof s.studyFullyCompleted === 'boolean') return s.studyFullyCompleted;
  return Boolean(s.studyProvincialConf || s.studyLocalConf || s.studyMakeupOrOther);
}

export function getSubmissionStatusLabel(s: EvaluationSubmission): string {
  if (s.status === 'returned') return 'Trả lại bổ sung';
  if (s.isConfirmed && s.status === 'confirmed') return 'Đã xác nhận';
  if (s.isGraded) return 'Đã chấm';
  if ((s.returnCount ?? 0) > 0) return 'Đã nộp lại · Chờ chấm';
  return 'Chờ chấm';
}

export function formatTimestampVi(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(ts.toDate());
  } catch {
    return '';
  }
}

export interface GroupSummaryRow {
  groupId: number;
  shortTitle: string;
  questionCount: number;
  totalResponses: number;
  correctResponses: number;
  percentCorrect: number;
}

export interface QuestionDetailStat {
  id: string;
  groupId: number;
  number: number;
  correct: 'A' | 'B' | 'C';
  countA: number;
  countB: number;
  countC: number;
  totalAnswered: number;
  correctCount: number;
}

export interface AggregatedReport {
  // Section I - Table A
  totalMembers: number; // A1
  eligibleMembers: number; // A2
  exemptMembers: number; // A3

  // Section I - Table B
  participatedProvincial: number; // B4
  participatedLocal: number; // B5
  participatedMakeup: number; // B6
  fullyStudiedCount: number; // B7 (unique persons)
  notFullyStudiedCount: number; // B8

  // Section I - Table C
  evaluatedCount: number; // C9
  notEvaluatedCount: number; // C10
  ratedGood: number; // C11 (80-100)
  ratedPass: number; // C12 (70-<80)
  ratedFail: number; // C13 (<70)

  // Section I - Table D
  confirmedCount: number; // D14
  notConfirmedCount: number; // D15

  // Section II - 1. Quiz summary
  groupSummaries: GroupSummaryRow[];
  totalQuizQuestions: number;
  totalQuizCorrect: number;
  totalQuizResponses: number;
  overallQuizPercent: number;

  // Section II - 2. Reflection & Propaganda
  reflectionRelevantCount: number;
  reflectionNotRelevantCount: number;
  propagandaYesCount: number;
  propagandaNoCount: number;

  // Appendix - per question stats
  questionStats: QuestionDetailStat[];

  // Extra helpers
  submittedCount: number;
  gradedCount: number;
  returnedCount: number;
}

export function aggregateReportData(
  submissions: EvaluationSubmission[],
  settings: ReportSettings
): AggregatedReport {
  const exemptFromSubs = submissions.filter((s) => s.isExempt).length;
  const exemptMembers =
    settings.exemptMembers > 0 ? settings.exemptMembers : exemptFromSubs;
  const totalMembers =
    settings.totalMembers > 0
      ? settings.totalMembers
      : submissions.length;
  const eligibleMembers = Math.max(0, totalMembers - exemptMembers);

  const nonExempt = submissions.filter((s) => !s.isExempt);

  let participatedProvincial = 0;
  let participatedLocal = 0;
  let participatedMakeup = 0;
  let fullyStudiedCount = 0;
  let ratedGood = 0;
  let ratedPass = 0;
  let ratedFail = 0;
  let confirmedCount = 0;
  let gradedCount = 0;
  let returnedCount = 0;
  let reflectionRelevantCount = 0;
  let reflectionNotRelevantCount = 0;
  let propagandaYesCount = 0;
  let propagandaNoCount = 0;

  for (const s of nonExempt) {
    if (s.status === 'returned') returnedCount += 1;
    if (s.studyProvincialConf) participatedProvincial += 1;
    if (s.studyLocalConf) participatedLocal += 1;
    if (s.studyMakeupOrOther) participatedMakeup += 1;
    if (isFullyStudied(s)) fullyStudiedCount += 1;

    if (s.isGraded) {
      gradedCount += 1;
      if (s.classification === 'tot') ratedGood += 1;
      else if (s.classification === 'dat') ratedPass += 1;
      else if (s.classification === 'chua_dat') ratedFail += 1;
    }

    if (s.isConfirmed && isFullyStudied(s)) {
      confirmedCount += 1;
    }

    if (s.isGraded) {
      if (s.reflectionQuality === 'relevant') reflectionRelevantCount += 1;
      else reflectionNotRelevantCount += 1;

      if (s.hasPropaganda) propagandaYesCount += 1;
      else propagandaNoCount += 1;
    } else {
      if (s.practiceReflection && s.practiceReflection.trim().length > 0) {
        // Pending committee review; keep uncounted until graded or count based on submission
      }
      if (s.propWithOrg || s.propSelf) {
        // Pending committee evidence confirmation
      }
    }
  }

  const evaluatedCount = nonExempt.length;
  const notFullyStudiedCount = Math.max(0, eligibleMembers - fullyStudiedCount);
  const notEvaluatedCount = Math.max(0, eligibleMembers - evaluatedCount);
  const notConfirmedCount = Math.max(0, eligibleMembers - confirmedCount);

  // Question stats
  const questionStats: QuestionDetailStat[] = QUESTIONS.map((q) => {
    let countA = 0;
    let countB = 0;
    let countC = 0;
    let correctCount = 0;

    for (const s of nonExempt) {
      const choice = s.answers?.[q.id];
      if (choice === 'A') countA += 1;
      else if (choice === 'B') countB += 1;
      else if (choice === 'C') countC += 1;
      if (choice === q.correct) correctCount += 1;
    }

    return {
      id: q.id,
      groupId: q.groupId,
      number: q.number,
      correct: q.correct,
      countA,
      countB,
      countC,
      totalAnswered: countA + countB + countC,
      correctCount,
    };
  });

  // Group summary
  const groupSummaries: GroupSummaryRow[] = QUESTION_GROUPS.map((g) => {
    const gStats = questionStats.filter((qs) => qs.groupId === g.id);
    const totalResponses = gStats.reduce((sum, x) => sum + x.totalAnswered, 0);
    const correctResponses = gStats.reduce((sum, x) => sum + x.correctCount, 0);
    const percentCorrect =
      totalResponses > 0 ? Number(((correctResponses / totalResponses) * 100).toFixed(1)) : 0;

    return {
      groupId: g.id,
      shortTitle: g.shortTitle,
      questionCount: g.questionCount,
      totalResponses,
      correctResponses,
      percentCorrect,
    };
  });

  const totalQuizQuestions = QUESTIONS.length;
  const totalQuizResponses = groupSummaries.reduce((s, g) => s + g.totalResponses, 0);
  const totalQuizCorrect = groupSummaries.reduce((s, g) => s + g.correctResponses, 0);
  const overallQuizPercent =
    totalQuizResponses > 0
      ? Number(((totalQuizCorrect / totalQuizResponses) * 100).toFixed(1))
      : 0;

  return {
    totalMembers,
    eligibleMembers,
    exemptMembers,
    participatedProvincial,
    participatedLocal,
    participatedMakeup,
    fullyStudiedCount,
    notFullyStudiedCount,
    evaluatedCount,
    notEvaluatedCount,
    ratedGood,
    ratedPass,
    ratedFail,
    confirmedCount,
    notConfirmedCount,
    groupSummaries,
    totalQuizQuestions,
    totalQuizCorrect,
    totalQuizResponses,
    overallQuizPercent,
    reflectionRelevantCount,
    reflectionNotRelevantCount,
    propagandaYesCount,
    propagandaNoCount,
    questionStats,
    submittedCount: nonExempt.length,
    gradedCount,
    returnedCount,
  };
}

export function exportSummaryCsv(submissions: EvaluationSubmission[]): string {
  const headers = [
    'STT',
    'Họ và tên',
    'Chức vụ / Đơn vị',
    'Chi bộ',
    'Hình thức nộp',
    'Đã học tập đầy đủ',
    'Số câu trả lời đúng (/36)',
    'Tỷ lệ đúng (%)',
    'Điểm học tập (/50)',
    'Điểm nhận thức (/40)',
    'Điểm tuyên truyền (/10)',
    'Tổng điểm (/100)',
    'Xếp loại',
    'Liên hệ vận dụng',
    'Tham gia tuyên truyền',
    'Trạng thái phiếu',
    'Xác nhận hoàn thành',
    'Số lần trả lại',
    'Lý do trả lại / Yêu cầu bổ sung',
  ];

  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

  const rows = submissions.map((s, idx) => [
    idx + 1,
    s.fullName,
    s.positionUnit,
    s.partyCell,
    s.source === 'paper' ? 'Phiếu giấy' : 'Trực tuyến',
    isFullyStudied(s) ? 'Có' : 'Chưa',
    s.correctCount,
    ((s.correctCount / 36) * 100).toFixed(1),
    s.scoreStudy,
    s.scoreAwareness,
    s.scorePropaganda,
    s.totalScore,
    getClassificationLabel(s.classification),
    s.reflectionQuality === 'relevant'
      ? 'Sát thực tiễn'
      : s.reflectionQuality === 'not_relevant'
        ? 'Chưa sát'
        : 'Chưa chấm',
    s.hasPropaganda ? 'Có minh chứng' : 'Chưa',
    getSubmissionStatusLabel(s),
    s.isConfirmed ? 'Đã xác nhận' : 'Chưa xác nhận',
    s.returnCount ?? 0,
    s.returnReason ?? '',
  ]);

  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escape).join(',')).join('\r\n');
}

export function exportAppendixCsv(report: AggregatedReport): string {
  const headers = [
    'Nhóm văn bản',
    'Câu hỏi',
    'Đáp án đúng',
    'Chọn A',
    'Chọn B',
    'Chọn C',
    'Tổng số trả lời',
    'Số trả lời đúng',
    'Tỷ lệ đúng (%)',
  ];

  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

  const rows = report.questionStats.map((qs) => {
    const group = QUESTION_GROUPS.find((g) => g.id === qs.groupId);
    const pct =
      qs.totalAnswered > 0 ? ((qs.correctCount / qs.totalAnswered) * 100).toFixed(1) : '0.0';
    return [
      group?.shortTitle ?? `Nhóm ${qs.groupId}`,
      `Câu ${qs.number}`,
      qs.correct,
      qs.countA,
      qs.countB,
      qs.countC,
      qs.totalAnswered,
      qs.correctCount,
      pct,
    ];
  });

  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escape).join(',')).join('\r\n');
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
