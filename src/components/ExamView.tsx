import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Home,
  Lock,
  Printer,
  RotateCcw,
  Send,
  SkipForward,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  AnswerOption,
  getQuestionsByGroup,
  QUESTION_GROUPS,
  QUESTIONS,
  TOTAL_QUESTIONS,
} from '../data/questions';
import {
  flattenContestQuestions,
  QUESTION_TYPE_LABELS,
} from '../lib/contests';
import { getDeadlineStatus } from '../lib/deadline';
import {
  describeSubmissionSaveError,
  OnlineSubmissionInput,
  SavedPublicSubmission,
} from '../lib/firestoreService';
import { formatTimestampVi } from '../lib/stats';
import {
  Contest,
  ContestQuestion,
  EvaluationSubmission,
  ReportSettings,
} from '../types';
import type { ExamRegistrationInfo } from './HomeView';

const DRAFT_KEY_PREFIX = 'cb1_nk_exam_draft_v3_';

interface ExamViewProps {
  settings: ReportSettings;
  contest: Contest;
  registration: ExamRegistrationInfo | null;
  startedAtMs: number | null;
  existingSubmission: EvaluationSubmission | null;
  onSubmit: (input: OnlineSubmissionInput) => Promise<SavedPublicSubmission>;
  onRestartTimer: () => void;
  onGoHome: () => void;
  onGoMine: () => void;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ExamView({
  settings,
  contest,
  registration,
  startedAtMs,
  existingSubmission,
  onSubmit,
  onRestartTimer,
  onGoHome,
  onGoMine,
}: ExamViewProps) {
  const isParty36 = contest.formTemplate === 'party_awareness_36';
  const isContestOpen =
    contest.id === 'default_party_36'
      ? settings.isExamOpen !== false && contest.isOpen
      : contest.isOpen;

  const durationMinutes = useMemo(() => {
    const raw = Number(contest.durationMinutes || settings.examDurationMinutes);
    if (!Number.isFinite(raw) || raw < 5) return 60;
    return Math.min(360, Math.round(raw));
  }, [contest.durationMinutes, settings.examDurationMinutes]);
  const durationSec = durationMinutes * 60;

  const draftKey = `${DRAFT_KEY_PREFIX}${contest.id}`;

  const [stepIdx, setStepIdx] = useState(0);
  const [answers36, setAnswers36] = useState<Record<string, AnswerOption | ''>>(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.answers36) return parsed.answers36;
      }
    } catch {
      // ignore
    }
    return existingSubmission?.answers ? { ...existingSubmission.answers } : {};
  });
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.customAnswers) return parsed.customAnswers;
      }
    } catch {
      // ignore
    }
    return existingSubmission?.customAnswers ? { ...existingSubmission.customAnswers } : {};
  });
  const [practiceReflection, setPracticeReflection] = useState(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.practiceReflection === 'string') return parsed.practiceReflection;
      }
    } catch {
      // ignore
    }
    return existingSubmission?.practiceReflection || '';
  });
  const [propWithOrg, setPropWithOrg] = useState(existingSubmission?.propWithOrg || false);
  const [propSelf, setPropSelf] = useState(existingSubmission?.propSelf || false);
  const [propMethod, setPropMethod] = useState(existingSubmission?.propMethod || '');
  const [propTimePlaceAudience, setPropTimePlaceAudience] = useState(
    existingSubmission?.propTimePlaceAudience || ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedDone, setSubmittedDone] = useState(false);
  const [submittedSnapshot, setSubmittedSnapshot] = useState<EvaluationSubmission | null>(null);
  const [submittedForStartMs, setSubmittedForStartMs] = useState<number | null>(null);

  const isLocked = Boolean(existingSubmission && existingSubmission.status !== 'returned');
  const isReturned = existingSubmission?.status === 'returned';
  const returnedAtText = formatTimestampVi(existingSubmission?.returnedAt);

  // Sync draft when switching contest OR starting a brand new attempt.
  // Do NOT clear submittedDone when startedAtMs turns null right after submitting!
  useEffect(() => {
    setStepIdx(0);
    setErrorMsg(null);
    if (startedAtMs && submittedForStartMs && startedAtMs !== submittedForStartMs) {
      setSubmittedDone(false);
      setSubmittedSnapshot(null);
      setSubmittedForStartMs(null);
    }
  }, [contest.id, startedAtMs, submittedForStartMs]);

  // Hydrate when editing a returned / existing submission of same contest & person
  useEffect(() => {
    if (existingSubmission && (existingSubmission.contestId || 'default_party_36') === contest.id) {
      if (existingSubmission.answers) setAnswers36({ ...existingSubmission.answers });
      if (existingSubmission.customAnswers)
        setCustomAnswers({ ...existingSubmission.customAnswers });
      setPracticeReflection(existingSubmission.practiceReflection || '');
      setPropWithOrg(Boolean(existingSubmission.propWithOrg));
      setPropSelf(Boolean(existingSubmission.propSelf));
      setPropMethod(existingSubmission.propMethod || '');
      setPropTimePlaceAudience(existingSubmission.propTimePlaceAudience || '');
    }
  }, [existingSubmission, contest.id]);

  // Persist exam draft locally
  useEffect(() => {
    if (isLocked || !startedAtMs) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ answers36, customAnswers, practiceReflection })
      );
    } catch {
      // ignore
    }
  }, [draftKey, answers36, customAnswers, practiceReflection, isLocked, startedAtMs]);

  // COUNTDOWN TIMER — ONLY ticks when startedAtMs is explicitly set from Homepage!
  const timerActive = Boolean(startedAtMs) && isContestOpen && !isLocked && !submittedDone;
  const computeRemaining = (startMs: number | null, totalSec: number) => {
    if (!startMs) return totalSec;
    const elapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    return Math.max(0, totalSec - elapsed);
  };

  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const hasDeadline = Boolean((settings.examDeadlineIso || '').trim());

  useEffect(() => {
    if (!timerActive && !hasDeadline) return;
    setTickNow(Date.now());
    const intervalMs = timerActive && startedAtMs ? 1000 : 30000;
    const id = window.setInterval(() => {
      setTickNow(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [timerActive, startedAtMs, durationSec, hasDeadline]);

  const deadlineStatus = useMemo(
    () => getDeadlineStatus(settings, tickNow),
    [settings, tickNow]
  );

  const secondsLeft = startedAtMs
    ? Math.max(0, durationSec - Math.max(0, Math.floor((tickNow - startedAtMs) / 1000)))
    : durationSec;

  // Ensure resetting startedAtMs never flashes 00:00 from an old tickNow timestamp
  const freshRemaining = computeRemaining(startedAtMs, durationSec);
  const effectiveSecondsLeft = freshRemaining > secondsLeft ? freshRemaining : secondsLeft;

  const isTimeUp = timerActive && effectiveSecondsLeft <= 0;
  const isUrgent = timerActive && effectiveSecondsLeft > 0 && effectiveSecondsLeft <= 180;
  const isWarning = timerActive && effectiveSecondsLeft > 180 && effectiveSecondsLeft <= 600;
  const answersFrozen = isLocked || isTimeUp;
  const timeProgressPct = Math.min(100, Math.max(0, (effectiveSecondsLeft / durationSec) * 100));

  const timerStatusLabel = isTimeUp
    ? 'Hết giờ'
    : isUrgent
      ? 'Khẩn cấp'
      : isWarning
        ? 'Sắp hết'
        : 'Đang thi';

  const timerTone = isTimeUp
    ? { box: 'bg-[#FEF2F2] border-[#FCA5A5]', text: 'text-[#991B1B]', bar: 'bg-[#DC2626]' }
    : isUrgent
      ? { box: 'bg-[#FEF2F2] border-[#FECACA]', text: 'text-[#8F1519]', bar: 'bg-[#DC2626]' }
      : isWarning
        ? { box: 'bg-[#FFFBEB] border-[#FCD34D]', text: 'text-[#92400E]', bar: 'bg-[#D97706]' }
        : { box: 'bg-[#FAF8F5] border-[#E5E0D8]', text: 'text-[#1C1917]', bar: 'bg-[#166534]' };

  // Steps computation
  const customSections = useMemo(() => contest.sections || [], [contest.sections]);
  const allCustomQuestions = useMemo(
    () => flattenContestQuestions(customSections),
    [customSections]
  );

  const totalQs = isParty36 ? TOTAL_QUESTIONS : allCustomQuestions.length;

  const answeredCount = useMemo(() => {
    if (isParty36) {
      return QUESTIONS.reduce((acc, q) => {
        const a = answers36[q.id];
        return a === 'A' || a === 'B' || a === 'C' ? acc + 1 : acc;
      }, 0);
    }
    return allCustomQuestions.reduce((acc, q) => {
      return (customAnswers[q.id] || '').trim().length > 0 ? acc + 1 : acc;
    }, 0);
  }, [isParty36, answers36, allCustomQuestions, customAnswers]);

  const unansweredCount = Math.max(0, totalQs - answeredCount);

  const steps = useMemo(() => {
    if (isParty36) {
      return [
        ...QUESTION_GROUPS.map((g) => ({
          id: `g${g.id}`,
          label: `Bảng ${g.id}`,
          groupId: g.id,
        })),
        { id: 'reflection', label: 'Liên hệ & Nộp', groupId: 0 },
      ];
    }
    return customSections.map((sec, idx) => ({
      id: sec.id,
      label: `Phần ${idx + 1}`,
      secIdx: idx,
    }));
  }, [isParty36, customSections]);

  const clampedStepIdx = Math.min(Math.max(0, stepIdx), Math.max(0, steps.length - 1));

  // POST-SUBMISSION CONFIRMATION — MUST run before !isContestOpen and !registration/!startedAtMs
  // because clearing the exam session immediately after save removes registration & startedAtMs.
  const confirmedSub = submittedSnapshot || existingSubmission;
  if (submittedDone && confirmedSub) {
    return (
      <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#166534] via-[#D4AF37] to-[#166534]" />
          <div className="p-8 sm:p-10 text-center space-y-6">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-[#166534]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#78716C] mb-1">
                {contest.title}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917]">
                Đã nộp bài thi thành công
              </h1>
              <p className="text-sm text-[#57534E] mt-2 max-w-md mx-auto">
                Hệ thống đã ghi nhận bài làm của thí sinh{' '}
                <strong className="text-[#1C1917]">{confirmedSub.fullName}</strong>.
                Mã phiếu: <strong className="font-mono text-[#8F1519]">{confirmedSub.id}</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-[#E5E0D8] py-5">
              <div>
                <div className="text-xs text-[#57534E] mb-1">Số câu đã trả lời</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
                  {confirmedSub.answeredCount}/{totalQs}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#57534E] mb-1">
                  {isParty36 ? 'Trả lời đúng' : 'Điểm tự động'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#8F1519]">
                  {isParty36
                    ? `${confirmedSub.correctCount}/${TOTAL_QUESTIONS}`
                    : `${confirmedSub.autoScore ?? 0}/${confirmedSub.maxAutoScore ?? contest.maxScore}`}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-xs text-[#57534E] mb-1">Trạng thái chấm</div>
                <div className="text-base font-semibold text-[#1C1917] mt-1">
                  {confirmedSub.isConfirmed ? 'Đã xác nhận' : 'Chờ Cấp ủy chấm'}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoMine}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Xem kết quả & In phiếu dự thi</span>
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] border border-[#E5E0D8] rounded-lg cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Về Trang chủ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // If exam portal is locked
  if (!isContestOpen) {
    return (
      <div className="max-w-[740px] mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-[#8F1519]" />
          <div className="p-8 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center">
              <Lock className="w-6 h-6 text-[#8F1519]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#2C0B0D]">Cổng làm bài thi đã tạm khóa</h1>
              <p className="text-sm text-[#44403C] mt-2 max-w-md mx-auto leading-relaxed">
                {contest.lockMessage ||
                  settings.examLockMessage ||
                  'Đợt làm bài thi hiện đã kết thúc theo thông báo của Cấp ủy.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] border border-[#E5E0D8] rounded-lg cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Về Trang chủ</span>
              </button>
              <button
                type="button"
                onClick={onGoMine}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Kiểm tra kết quả & In phiếu</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // GATE: User clicked "Làm bài thi" nav directly BEFORE filling info on Homepage!
  if (!registration || !startedAtMs) {
    return (
      <div className="max-w-[740px] mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-[#8F1519]" />
          <div className="p-8 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#FAF8F5] border border-[#E5E0D8] flex items-center justify-center">
              <Clock className="w-6 h-6 text-[#8F1519]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519] mb-1">
                Trang làm bài thi · {durationMinutes} phút
              </p>
              <h1 className="text-2xl font-bold text-[#1C1917]">
                Vui lòng đăng ký thông tin trước khi vào thi
              </h1>
              <p className="text-sm text-[#57534E] mt-2 max-w-lg mx-auto leading-relaxed">
                Để bảo đảm quyền lợi thời gian làm bài, đồng hồ đếm ngược{' '}
                <strong>{durationMinutes} phút</strong> chỉ bắt đầu hoạt động sau khi đồng chí điền
                đầy đủ thông tin và nhấn <strong>“Bắt đầu vào thi”</strong> trên Trang chủ.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Về Trang chủ để đăng ký & vào thi</span>
              </button>
              <button
                type="button"
                onClick={onGoMine}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] border border-[#E5E0D8] rounded-lg cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Xem kết quả & In phiếu</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleToggleMultiChoice = (q: ContestQuestion, optKey: string) => {
    if (answersFrozen) return;
    const current = (customAnswers[q.id] || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const exists = current.includes(optKey);
    const next = exists ? current.filter((x) => x !== optKey) : [...current, optKey].sort();
    setCustomAnswers((prev) => ({ ...prev, [q.id]: next.join(',') }));
  };

  const handleJumpFirstUnanswered = () => {
    if (isParty36) {
      const missing = QUESTIONS.find((q) => {
        const a = answers36[q.id];
        return a !== 'A' && a !== 'B' && a !== 'C';
      });
      if (!missing) {
        setStepIdx(steps.length - 1);
        return;
      }
      setStepIdx(missing.groupId - 1);
      window.setTimeout(() => {
        document.getElementById(`q-${missing.id}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 50);
    } else {
      for (let i = 0; i < customSections.length; i += 1) {
        const missing = customSections[i].questions.find(
          (q) => !(customAnswers[q.id] || '').trim()
        );
        if (missing) {
          setStepIdx(i);
          window.setTimeout(() => {
            document.getElementById(`q-${missing.id}`)?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            });
          }, 50);
          return;
        }
      }
    }
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setErrorMsg(null);
    if (!registration.fullName.trim()) {
      setErrorMsg('Thiếu họ và tên thí sinh. Vui lòng quay lại Trang chủ kiểm tra thông tin đăng ký.');
      return;
    }
    if (!isTimeUp && unansweredCount > 0) {
      if (isParty36) {
        handleJumpFirstUnanswered();
        setErrorMsg(`Còn ${unansweredCount} câu hỏi trắc nghiệm chưa chọn đáp án.`);
        return;
      } else {
        const requiredMissing = allCustomQuestions.filter(
          (q) => q.required !== false && !(customAnswers[q.id] || '').trim()
        );
        if (requiredMissing.length > 0) {
          handleJumpFirstUnanswered();
          setErrorMsg(
            `Còn ${requiredMissing.length} câu hỏi bắt buộc chưa trả lời (bắt đầu từ Câu ${requiredMissing[0].number}).`
          );
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const saved = await onSubmit({
        fullName: registration.fullName,
        positionUnit: registration.positionUnit,
        partyCell: registration.partyCell,
        schoolId: registration.schoolId,
        schoolName: registration.schoolName,
        branchId: registration.branchId,
        email: registration.email,
        studyProvincialConf: registration.studyProvincialConf,
        studyProvincialLocation: registration.studyProvincialLocation,
        studyLocalConf: registration.studyLocalConf,
        studyLocalTime: registration.studyLocalTime,
        studyLocalLocation: registration.studyLocalLocation,
        studyMakeupOrOther: registration.studyMakeupOrOther,
        studyMakeupTime: registration.studyMakeupTime,
        studyMakeupLocation: registration.studyMakeupLocation,
        answers: isParty36 ? (answers36 as Record<string, string>) : {},
        practiceReflection: isParty36 ? practiceReflection : '',
        propWithOrg: isParty36 ? propWithOrg : false,
        propSelf: isParty36 ? propSelf : false,
        propMethod: isParty36 ? propMethod : '',
        propTimePlaceAudience: isParty36 ? propTimePlaceAudience : '',
        contestId: contest.id,
        contestTitle: contest.title,
        formTemplate: contest.formTemplate,
        startedAtMs,
        customAnswers: isParty36 ? {} : customAnswers,
        contestSections: isParty36 ? undefined : customSections,
      });
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      setSubmittedForStartMs(startedAtMs);
      setSubmittedSnapshot(saved.submission);
      setSubmittedDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Submit exam failed:', err);
      setErrorMsg(describeSubmissionSaveError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const activeGroup = isParty36 && clampedStepIdx < 5 ? QUESTION_GROUPS[clampedStepIdx] : undefined;
  const activeGroupQs = activeGroup ? getQuestionsByGroup(activeGroup.id) : [];
  const activeCustomSec = !isParty36 ? customSections[clampedStepIdx] : undefined;
  const isLastStep = clampedStepIdx === steps.length - 1;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Compact Contestant & Exam Status Bar (Exam-Only Focus) */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#57534E]">
            <span className="font-semibold text-[#1C1917]">{registration.fullName}</span>
            <span aria-hidden="true">·</span>
            <span>{registration.partyCell}</span>
            {registration.positionUnit && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[220px]">{registration.positionUnit}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onGoHome}
              className="text-[#8F1519] hover:underline font-medium cursor-pointer"
            >
              Sửa thông tin
            </button>
          </div>
          <h1 className="text-base sm:text-lg font-bold text-[#2C0B0D] mt-1 truncate">
            {contest.title}
          </h1>
        </div>

        <div className="grid grid-cols-[1.3fr_0.7fr] sm:flex items-stretch gap-3 shrink-0">
          <div className={`min-w-0 sm:min-w-[172px] rounded-lg border px-3.5 py-2 ${timerTone.box}`}>
            <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-[#57534E] whitespace-nowrap">
              <span>Thời gian còn</span>
              <span className={`font-semibold ${isTimeUp ? 'text-[#991B1B]' : ''}`}>
                {timerStatusLabel}
              </span>
            </div>
            <div className={`text-xl font-bold font-mono tabular-nums leading-tight mt-0.5 ${timerTone.text}`}>
              {formatCountdown(effectiveSecondsLeft)}
            </div>
            <div className="mt-1.5 h-1 w-full bg-black/10 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${timerTone.bar}`}
                style={{ width: `${timeProgressPct}%` }}
              />
            </div>
          </div>

          <div className="min-w-0 sm:min-w-[116px] rounded-lg border border-[#E5E0D8] bg-[#FAF8F5] px-3.5 py-2">
            <div className="text-[10px] font-medium text-[#57534E] whitespace-nowrap">Tiến độ</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[#8F1519] leading-tight mt-0.5">
              {answeredCount}
              <span className="text-xs font-normal text-[#78716C]">/{totalQs}</span>
            </div>
            <div className="mt-1.5 h-1 w-full bg-[#E5E0D8] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#8F1519] transition-all duration-200"
                style={{ width: `${totalQs > 0 ? (answeredCount / totalQs) * 100 : 0}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {deadlineStatus && (
        <div
          className={`flex items-start gap-3 px-4 py-3.5 rounded-lg border text-xs sm:text-sm leading-relaxed ${
            deadlineStatus.level === 'overdue'
              ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
              : deadlineStatus.level === 'urgent'
                ? 'bg-[#FFF7ED] border-[#EA580C] text-[#9A3412]'
                : 'bg-[#FFFBEB] border-[#F59E0B] text-[#78350F]'
          }`}
        >
          <AlertTriangle
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              deadlineStatus.level === 'overdue'
                ? 'text-[#DC2626]'
                : deadlineStatus.level === 'urgent'
                  ? 'text-[#EA580C]'
                  : 'text-[#D97706]'
            }`}
          />
          <div className="space-y-0.5 min-w-0">
            <div className="font-bold">
              {deadlineStatus.level === 'overdue'
                ? `Đã quá hạn cuối nộp bài (${deadlineStatus.formatted})`
                : deadlineStatus.level === 'urgent'
                  ? `Cảnh báo sắp đến hạn cuối: còn ${deadlineStatus.remainingLabel} (Hạn: ${deadlineStatus.formatted})`
                  : `Hạn cuối nộp bài: ${deadlineStatus.formatted} (còn ${deadlineStatus.remainingLabel})`}
            </div>
            {deadlineStatus.message ? (
              <p className="text-xs opacity-95">{deadlineStatus.message}</p>
            ) : (
              <p className="text-xs opacity-90">
                {deadlineStatus.level === 'overdue'
                  ? 'Đề nghị đồng chí liên hệ Chi ủy / quản trị viên nếu cần hướng dẫn nộp bổ sung.'
                  : 'Đề nghị đồng chí hoàn thành đầy đủ và nhấn Nộp bài trước hạn cuối.'}
              </p>
            )}
          </div>
        </div>
      )}

      {isTimeUp && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] px-4 py-3.5 rounded-lg">
          <div className="flex items-start gap-2.5">
            <Clock className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="leading-relaxed">
              <strong>Đã hết thời gian làm bài ({durationMinutes} phút).</strong> Các phương án đã
              tạm khóa; đồng chí có thể <strong>Nộp bài ngay</strong> để lưu kết quả hoặc{' '}
              <strong>Tính lại giờ</strong> để tiếp tục hoàn thiện.
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Đang nộp...' : 'Nộp bài ngay'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setErrorMsg(null);
                onRestartTimer();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#8F1519] bg-white border border-[#FCA5A5] hover:bg-[#FEE2E2] rounded-md cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Tính lại giờ ({durationMinutes}p)</span>
            </button>
          </div>
        </div>
      )}

      {isReturned && (
        <div className="flex items-start gap-3 text-sm text-[#78350F] bg-[#FFFBEB] border border-[#F59E0B] px-4 py-3 rounded-lg">
          <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <strong className="text-sm text-[#92400E]">
              Phiếu bị trả lại để bổ sung
              {returnedAtText ? ` (${returnedAtText})` : ''}:
            </strong>{' '}
            {existingSubmission?.returnReason || 'Vui lòng kiểm tra và hoàn thiện lại bài làm.'}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 rounded-lg">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Section navigation tabs */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {steps.map((s, idx) => {
          const active = idx === clampedStepIdx;
          let done = 0;
          let count = 0;
          if (isParty36 && 'groupId' in s && s.groupId) {
            const qs = getQuestionsByGroup(s.groupId);
            count = qs.length;
            done = qs.filter((q) => {
              const a = answers36[q.id];
              return a === 'A' || a === 'B' || a === 'C';
            }).length;
          } else if (!isParty36 && customSections[idx]) {
            const qs = customSections[idx].questions;
            count = qs.length;
            done = qs.filter((q) => (customAnswers[q.id] || '').trim().length > 0).length;
          }
          const allDone = count > 0 && done === count;

          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStepIdx(idx);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#8F1519] text-white border-[#8F1519]'
                  : 'bg-white text-[#44403C] border-[#E5E0D8] hover:bg-[#F5F2ED]'
              }`}
            >
              {allDone && !active && <Check className="w-3.5 h-3.5 text-[#166534]" />}
              <span>{s.label}</span>
              {count > 0 && (
                <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-white/80' : 'text-[#78716C]'}`}>
                  {done}/{count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Main exam content + Sticky question navigator */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 min-w-0">
          {/* DEFAULT PARTY 36 — MULTIPLE CHOICE GROUPS */}
          {isParty36 && activeGroup && (
            <div className="space-y-5">
              <div className="border-b border-[#E5E0D8] pb-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519]">
                  Bảng số {activeGroup.id} / 5
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#1C1917] mt-0.5">
                  {activeGroup.shortTitle}
                </h2>
                <p className="text-xs text-[#57534E] mt-1">{activeGroup.tableTitle}</p>
              </div>

              <div className="space-y-5">
                {activeGroupQs.map((q) => {
                  const selected = answers36[q.id];
                  const isAnswered = selected === 'A' || selected === 'B' || selected === 'C';
                  return (
                    <article
                      key={q.id}
                      id={`q-${q.id}`}
                      className={`scroll-mt-24 rounded-lg border p-5 ${
                        isAnswered ? 'border-[#E5E0D8] bg-white' : 'border-[#E5E0D8] bg-[#FAF8F5]/50'
                      }`}
                    >
                      {q.subPart && (
                        <div className="text-xs font-semibold text-[#57534E] bg-[#F5F2ED] border border-[#E5E0D8] px-3 py-2 rounded-md mb-3">
                          {q.subPart}
                        </div>
                      )}
                      <h3 className="text-[15px] font-medium text-[#1C1917] leading-relaxed mb-3.5">
                        <span className="font-bold text-[#8F1519] mr-1.5">Câu {q.number}.</span>
                        {q.prompt}
                      </h3>
                      <div className="space-y-2.5">
                        {(['A', 'B', 'C'] as AnswerOption[]).map((opt) => {
                          const isSelected = selected === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={answersFrozen}
                              onClick={() =>
                                setAnswers36((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={`w-full min-h-[48px] text-left flex items-start gap-3 px-4 py-3 rounded-lg border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                isSelected
                                  ? 'bg-[#FEF2F2] border-[#8F1519] text-[#1C1917]'
                                  : 'bg-white border-[#E5E0D8] text-[#292524] hover:bg-[#FAF8F5]'
                              }`}
                            >
                              <span
                                className={`mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0 border ${
                                  isSelected
                                    ? 'bg-[#8F1519] text-white border-[#8F1519]'
                                    : 'bg-white text-[#44403C] border-[#D6D0C6]'
                                }`}
                              >
                                {opt}
                              </span>
                              <span className="text-sm leading-relaxed">{q.options[opt]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* DEFAULT PARTY 36 — REFLECTION & PROPAGANDA */}
          {isParty36 && !activeGroup && (
            <div className="space-y-6">
              <div className="border-b border-[#E5E0D8] pb-4">
                <h2 className="text-lg font-bold text-[#1C1917]">
                  II. Liên hệ, cụ thể hóa và vận dụng nội dung đã học
                </h2>
                <p className="text-sm text-[#57534E] mt-1">
                  Trình bày ngắn gọn, sát với chức trách, nhiệm vụ được giao tại đơn vị.
                </p>
              </div>

              <textarea
                rows={7}
                disabled={answersFrozen}
                maxLength={8000}
                value={practiceReflection}
                onChange={(e) => setPracticeReflection(e.target.value)}
                placeholder="Trình bày nội dung liên hệ thực tiễn, giải pháp cụ thể..."
                className="w-full px-3.5 py-3 text-sm bg-white border border-[#D6D0C6] rounded-lg leading-relaxed focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
              />

              <div className="pt-5 border-t border-[#E5E0D8] space-y-4">
                <h2 className="text-lg font-bold text-[#1C1917]">
                  III. Tham gia tuyên truyền các văn bản của Đảng cho Nhân dân
                </h2>
                <div className="flex flex-col sm:flex-row gap-3">
                  <label className="flex-1 flex items-center gap-2.5 border border-[#E5E0D8] rounded-lg px-4 py-3 cursor-pointer hover:bg-[#FAF8F5]">
                    <input
                      type="checkbox"
                      disabled={answersFrozen}
                      checked={propWithOrg}
                      onChange={(e) => setPropWithOrg(e.target.checked)}
                      className="w-4 h-4 accent-[#8F1519]"
                    />
                    <span className="text-sm">Cùng cấp ủy, tổ chức đảng, đơn vị tuyên truyền</span>
                  </label>
                  <label className="flex-1 flex items-center gap-2.5 border border-[#E5E0D8] rounded-lg px-4 py-3 cursor-pointer hover:bg-[#FAF8F5]">
                    <input
                      type="checkbox"
                      disabled={answersFrozen}
                      checked={propSelf}
                      onChange={(e) => setPropSelf(e.target.checked)}
                      className="w-4 h-4 accent-[#8F1519]"
                    />
                    <span className="text-sm">Tự tuyên truyền</span>
                  </label>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1C1917] mb-1">
                    Hình thức tuyên truyền
                  </label>
                  <textarea
                    rows={2}
                    disabled={answersFrozen}
                    value={propMethod}
                    onChange={(e) => setPropMethod(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#1C1917] mb-1">
                    Thời gian, địa điểm, đối tượng tuyên truyền
                  </label>
                  <textarea
                    rows={2}
                    disabled={answersFrozen}
                    value={propTimePlaceAudience}
                    onChange={(e) => setPropTimePlaceAudience(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* CUSTOM MULTI-CONTEST SECTION (SUPPORTS ALL 5 QUESTION TYPES) */}
          {!isParty36 && activeCustomSec && (
            <div className="space-y-5">
              <div className="border-b border-[#E5E0D8] pb-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519]">
                  Phần {clampedStepIdx + 1} / {customSections.length}
                </div>
                <h2 className="text-lg font-bold text-[#1C1917] mt-0.5">
                  {activeCustomSec.title}
                </h2>
                {activeCustomSec.description && (
                  <p className="text-xs text-[#57534E] mt-1">{activeCustomSec.description}</p>
                )}
              </div>

              <div className="space-y-5">
                {activeCustomSec.questions.map((q) => {
                  const val = customAnswers[q.id] || '';
                  const multiSelected = val
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean);

                  return (
                    <article
                      key={q.id}
                      id={`q-${q.id}`}
                      className="scroll-mt-24 rounded-lg border border-[#E5E0D8] p-5 bg-white space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[15px] font-medium text-[#1C1917] leading-relaxed">
                          <span className="font-bold text-[#8F1519] mr-1.5">Câu {q.number}.</span>
                          {q.prompt}
                        </h3>
                        <span className="text-[11px] text-[#78716C] shrink-0 whitespace-nowrap font-mono tabular-nums">
                          {QUESTION_TYPE_LABELS[q.type]} · {q.points}đ
                        </span>
                      </div>

                      {q.type === 'single_choice' && (
                        <div className="space-y-2">
                          {q.options.map((opt) => {
                            const selected = val === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={answersFrozen}
                                onClick={() =>
                                  setCustomAnswers((p) => ({ ...p, [q.id]: opt.key }))
                                }
                                className={`w-full min-h-[46px] text-left flex items-start gap-3 px-4 py-2.5 rounded-lg border cursor-pointer ${
                                  selected
                                    ? 'bg-[#FEF2F2] border-[#8F1519]'
                                    : 'bg-white border-[#E5E0D8] hover:bg-[#FAF8F5]'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold shrink-0 border ${
                                    selected
                                      ? 'bg-[#8F1519] text-white border-[#8F1519]'
                                      : 'border-[#D6D0C6] text-[#44403C]'
                                  }`}
                                >
                                  {opt.key}
                                </span>
                                <span className="text-sm leading-relaxed">{opt.text}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'multiple_choice' && (
                        <div className="space-y-2">
                          <div className="text-[11px] text-[#78716C]">
                            Có thể chọn một hoặc nhiều phương án đúng.
                          </div>
                          {q.options.map((opt) => {
                            const selected = multiSelected.includes(opt.key);
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={answersFrozen}
                                onClick={() => handleToggleMultiChoice(q, opt.key)}
                                className={`w-full min-h-[46px] text-left flex items-start gap-3 px-4 py-2.5 rounded-lg border cursor-pointer ${
                                  selected
                                    ? 'bg-[#FEF2F2] border-[#8F1519]'
                                    : 'bg-white border-[#E5E0D8] hover:bg-[#FAF8F5]'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded text-xs font-bold shrink-0 border ${
                                    selected
                                      ? 'bg-[#8F1519] text-white border-[#8F1519]'
                                      : 'border-[#D6D0C6] bg-white'
                                  }`}
                                >
                                  {selected ? '✓' : ''}
                                </span>
                                <span className="text-sm leading-relaxed">
                                  <strong>{opt.key}.</strong> {opt.text}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'true_false' && (
                        <div className="grid grid-cols-2 gap-3 max-w-sm">
                          {[
                            { key: 'TRUE', label: 'Đúng' },
                            { key: 'FALSE', label: 'Sai' },
                          ].map((opt) => {
                            const selected = val === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                disabled={answersFrozen}
                                onClick={() =>
                                  setCustomAnswers((p) => ({ ...p, [q.id]: opt.key }))
                                }
                                className={`py-3 text-sm font-semibold rounded-lg border cursor-pointer ${
                                  selected
                                    ? 'bg-[#8F1519] text-white border-[#8F1519]'
                                    : 'bg-white text-[#1C1917] border-[#D6D0C6] hover:bg-[#FAF8F5]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'short_answer' && (
                        <input
                          type="text"
                          disabled={answersFrozen}
                          value={val}
                          onChange={(e) =>
                            setCustomAnswers((p) => ({ ...p, [q.id]: e.target.value }))
                          }
                          placeholder="Nhập câu trả lời ngắn..."
                          className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                        />
                      )}

                      {q.type === 'essay' && (
                        <textarea
                          rows={5}
                          disabled={answersFrozen}
                          value={val}
                          onChange={(e) =>
                            setCustomAnswers((p) => ({ ...p, [q.id]: e.target.value }))
                          }
                          placeholder="Trình bày nội dung trả lời tự luận / liên hệ thực tiễn..."
                          className="w-full px-3.5 py-3 text-sm border border-[#D6D0C6] rounded-lg leading-relaxed focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom step controls */}
          <div className="mt-8 pt-5 border-t border-[#E5E0D8] flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={clampedStepIdx === 0}
              onClick={() => {
                setStepIdx((i) => Math.max(0, i - 1));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Phần trước</span>
            </button>

            <span className="text-xs text-[#78716C] tabular-nums hidden sm:inline">
              Phần {clampedStepIdx + 1} / {steps.length}
            </span>

            {!isLastStep ? (
              <button
                type="button"
                onClick={() => {
                  setStepIdx((i) => Math.min(steps.length - 1, i + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
              >
                <span>Phần tiếp theo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || isLocked}
                onClick={handleSubmit}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Đang nộp bài...' : isReturned ? 'Nộp lại bài' : 'Nộp bài thi'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right sticky navigator */}
        <aside className="lg:sticky lg:top-20 bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between text-sm font-semibold text-[#1C1917]">
            <span>Mục lục câu hỏi</span>
            <span className="font-mono tabular-nums text-xs text-[#8F1519]">
              {answeredCount}/{totalQs}
            </span>
          </div>

          {isParty36 ? (
            <div className="space-y-3.5">
              {QUESTION_GROUPS.map((g, gIdx) => {
                const qs = getQuestionsByGroup(g.id);
                return (
                  <div key={g.id}>
                    <div className="text-[11px] font-medium text-[#57534E] mb-1.5 truncate">
                      Bảng {g.id}: {g.shortTitle}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {qs.map((q) => {
                        const chosen = answers36[q.id];
                        const done = chosen === 'A' || chosen === 'B' || chosen === 'C';
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              setStepIdx(gIdx);
                              window.setTimeout(() => {
                                document
                                  .getElementById(`q-${q.id}`)
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 50);
                            }}
                            className={`h-8 text-xs font-mono tabular-nums rounded border cursor-pointer ${
                              done
                                ? 'bg-[#8F1519] text-white border-[#8F1519]'
                                : 'bg-[#FAF8F5] text-[#57534E] border-[#E5E0D8] hover:border-[#8F1519]'
                            }`}
                          >
                            {q.number}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3.5">
              {customSections.map((sec, sIdx) => (
                <div key={sec.id}>
                  <div className="text-[11px] font-medium text-[#57534E] mb-1.5 truncate">
                    {sIdx + 1}. {sec.title}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {sec.questions.map((q) => {
                      const done = (customAnswers[q.id] || '').trim().length > 0;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            setStepIdx(sIdx);
                            window.setTimeout(() => {
                              document
                                .getElementById(`q-${q.id}`)
                                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }, 50);
                          }}
                          className={`h-8 text-xs font-mono tabular-nums rounded border cursor-pointer ${
                            done
                              ? 'bg-[#8F1519] text-white border-[#8F1519]'
                              : 'bg-[#FAF8F5] text-[#57534E] border-[#E5E0D8] hover:border-[#8F1519]'
                          }`}
                        >
                          {q.number}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-[#E5E0D8] space-y-2.5">
            {unansweredCount > 0 ? (
              <button
                type="button"
                onClick={handleJumpFirstUnanswered}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] border border-[#E5E0D8] rounded-lg cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Tới câu chưa trả lời ({unansweredCount})</span>
              </button>
            ) : (
              <div className="text-xs text-[#166534] font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Đã trả lời đầy đủ {totalQs}/{totalQs} câu.</span>
              </div>
            )}

            <button
              type="button"
              disabled={submitting || isLocked}
              onClick={handleSubmit}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Đang nộp...' : 'Nộp bài thi ngay'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
