import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  RotateCcw,
  Send,
  SkipForward,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnswerOption,
  getQuestionsByGroup,
  QUESTION_GROUPS,
  QUESTIONS,
  TOTAL_QUESTIONS,
} from '../data/questions';
import { OnlineSubmissionInput } from '../lib/firestoreService';
import { formatTimestampVi } from '../lib/stats';
import { EvaluationSubmission, parseBranchList, ReportSettings } from '../types';

const DRAFT_KEY = 'cb1_nk_exam_draft_v2';
const TIMER_KEY = 'cb1_nk_exam_timer_v1';

interface StoredTimer {
  key: string;
  startedAt: number;
  durationSec: number;
}

interface ExamViewProps {
  settings: ReportSettings;
  existingSubmission: EvaluationSubmission | null;
  onSubmit: (input: OnlineSubmissionInput) => Promise<void>;
  onStartNew: () => void;
  onGoMine: () => void;
}

const createEmptyForm = (defaultBranch: string): OnlineSubmissionInput => ({
  fullName: '',
  positionUnit: '',
  partyCell: defaultBranch,
  email: '',
  studyProvincialConf: true,
  studyProvincialLocation: '',
  studyLocalConf: false,
  studyLocalTime: '',
  studyLocalLocation: '',
  studyMakeupOrOther: false,
  studyMakeupTime: '',
  studyMakeupLocation: '',
  answers: {},
  practiceReflection: '',
  propWithOrg: false,
  propSelf: false,
  propMethod: '',
  propTimePlaceAudience: '',
});

type StepKey = 'info' | 'g1' | 'g2' | 'g3' | 'g4' | 'g5' | 'reflection';

const STEPS: { key: StepKey; num: number; short: string; groupId?: number }[] = [
  { key: 'info', num: 1, short: 'Thông tin' },
  { key: 'g1', num: 2, short: 'Bảng 1', groupId: 1 },
  { key: 'g2', num: 3, short: 'Bảng 2', groupId: 2 },
  { key: 'g3', num: 4, short: 'Bảng 3', groupId: 3 },
  { key: 'g4', num: 5, short: 'Bảng 4', groupId: 4 },
  { key: 'g5', num: 6, short: 'Bảng 5', groupId: 5 },
  { key: 'reflection', num: 7, short: 'Liên hệ & Nộp' },
];

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function loadOrInitTimer(attemptKey: string, durationSec: number): StoredTimer {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredTimer>;
      if (
        parsed &&
        parsed.key === attemptKey &&
        typeof parsed.startedAt === 'number' &&
        Number.isFinite(parsed.startedAt)
      ) {
        const updated: StoredTimer = {
          key: attemptKey,
          startedAt: parsed.startedAt,
          durationSec,
        };
        if (parsed.durationSec !== durationSec) {
          localStorage.setItem(TIMER_KEY, JSON.stringify(updated));
        }
        return updated;
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh: StoredTimer = { key: attemptKey, startedAt: Date.now(), durationSec };
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(fresh));
  } catch {
    // ignore storage errors
  }
  return fresh;
}

function clearStoredTimer() {
  try {
    localStorage.removeItem(TIMER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function ExamView({
  settings,
  existingSubmission,
  onSubmit,
  onStartNew,
  onGoMine,
}: ExamViewProps) {
  const branches = useMemo(() => parseBranchList(settings), [settings]);
  const defaultBranch = branches[0] || settings.branchName || 'Chi bộ 1';

  const isExamOpen = settings.isExamOpen !== false;
  const durationMinutes = useMemo(() => {
    const raw = Number(settings.examDurationMinutes);
    if (!Number.isFinite(raw) || raw < 5) return 60;
    return Math.min(240, Math.round(raw));
  }, [settings.examDurationMinutes]);
  const durationSec = durationMinutes * 60;

  const [step, setStep] = useState<StepKey>('info');
  const [form, setForm] = useState<OnlineSubmissionInput>(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        return { ...createEmptyForm(defaultBranch), ...JSON.parse(raw) };
      }
    } catch {
      // ignore corrupted draft
    }
    return createEmptyForm(defaultBranch);
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedDone, setSubmittedDone] = useState(false);

  const isLocked = existingSubmission?.status === 'confirmed';
  const isReturned = existingSubmission?.status === 'returned';
  const returnedAtText = formatTimestampVi(existingSubmission?.returnedAt);

  const attemptKey = existingSubmission?.id
    ? `${existingSubmission.id}_r${existingSubmission.returnCount ?? 0}`
    : 'new_draft';

  const timerActive = isExamOpen && !isLocked && !submittedDone;
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (!timerActive) return durationSec;
    const t = loadOrInitTimer(attemptKey, durationSec);
    return Math.max(0, t.durationSec - Math.floor((Date.now() - t.startedAt) / 1000));
  });
  const timerStartedRef = useRef<StoredTimer | null>(null);

  // Manage persistent countdown timer
  useEffect(() => {
    if (!timerActive) return;

    const current = loadOrInitTimer(attemptKey, durationSec);
    timerStartedRef.current = current;

    const syncRemaining = () => {
      const elapsed = Math.floor((Date.now() - current.startedAt) / 1000);
      setSecondsLeft(Math.max(0, current.durationSec - elapsed));
    };

    syncRemaining();
    const interval = window.setInterval(syncRemaining, 1000);
    return () => window.clearInterval(interval);
  }, [timerActive, attemptKey, durationSec]);

  // Hydrate from existing submission once loaded
  useEffect(() => {
    if (existingSubmission) {
      setForm({
        fullName: existingSubmission.fullName || '',
        positionUnit: existingSubmission.positionUnit || '',
        partyCell: existingSubmission.partyCell || defaultBranch,
        email: existingSubmission.email || '',
        studyProvincialConf: existingSubmission.studyProvincialConf,
        studyProvincialLocation: existingSubmission.studyProvincialLocation || '',
        studyLocalConf: existingSubmission.studyLocalConf,
        studyLocalTime: existingSubmission.studyLocalTime || '',
        studyLocalLocation: existingSubmission.studyLocalLocation || '',
        studyMakeupOrOther: existingSubmission.studyMakeupOrOther,
        studyMakeupTime: existingSubmission.studyMakeupTime || '',
        studyMakeupLocation: existingSubmission.studyMakeupLocation || '',
        answers: { ...(existingSubmission.answers || {}) },
        practiceReflection: existingSubmission.practiceReflection || '',
        propWithOrg: existingSubmission.propWithOrg,
        propSelf: existingSubmission.propSelf,
        propMethod: existingSubmission.propMethod || '',
        propTimePlaceAudience: existingSubmission.propTimePlaceAudience || '',
      });
    }
  }, [existingSubmission, defaultBranch]);

  // Save draft locally
  useEffect(() => {
    if (existingSubmission?.status === 'confirmed' || !isExamOpen) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      // ignore quota error
    }
  }, [form, existingSubmission?.status, isExamOpen]);

  const answeredCount = useMemo(() => {
    return QUESTIONS.reduce((cnt, q) => {
      const a = form.answers[q.id];
      return a === 'A' || a === 'B' || a === 'C' ? cnt + 1 : cnt;
    }, 0);
  }, [form.answers]);

  const unansweredQuestions = useMemo(() => {
    return QUESTIONS.filter((q) => {
      const a = form.answers[q.id];
      return a !== 'A' && a !== 'B' && a !== 'C';
    });
  }, [form.answers]);

  const isTimeUp = timerActive && secondsLeft <= 0;
  const isUrgent = timerActive && secondsLeft > 0 && secondsLeft <= 180;
  const isWarning = timerActive && secondsLeft > 180 && secondsLeft <= 600;
  const answersFrozen = isLocked || isTimeUp;
  const timeProgressPct = Math.min(100, Math.max(0, (secondsLeft / durationSec) * 100));

  const timerStatusLabel = isTimeUp
    ? 'Đã hết giờ'
    : isUrgent
      ? 'Khẩn cấp'
      : isWarning
        ? 'Sắp hết giờ'
        : 'Đang tính giờ';

  const timerTone = isTimeUp
    ? {
        box: 'bg-[#FEF2F2] border-[#FCA5A5]',
        text: 'text-[#991B1B]',
        bar: 'bg-[#DC2626]',
        label: 'text-[#991B1B]',
      }
    : isUrgent
      ? {
          box: 'bg-[#FEF2F2] border-[#FECACA]',
          text: 'text-[#8F1519]',
          bar: 'bg-[#DC2626]',
          label: 'text-[#991B1B]',
        }
      : isWarning
        ? {
            box: 'bg-[#FFFBEB] border-[#FCD34D]',
            text: 'text-[#92400E]',
            bar: 'bg-[#D97706]',
            label: 'text-[#92400E]',
          }
        : {
            box: 'bg-[#FAF8F5] border-[#E5E0D8]',
            text: 'text-[#1C1917]',
            bar: 'bg-[#166534]',
            label: 'text-[#166534]',
          };

  const resetForNewAttempt = () => {
    onStartNew();
    clearStoredTimer();
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    setForm(createEmptyForm(defaultBranch));
    setStep('info');
    setErrorMsg(null);
    setSubmittedDone(false);
    setSecondsLeft(durationSec);
  };

  const setAnswer = (questionId: string, option: AnswerOption) => {
    if (answersFrozen) return;
    setForm((prev) => ({
      ...prev,
      answers: { ...prev.answers, [questionId]: option },
    }));
  };

  const jumpToQuestion = (groupId: number, questionId: string) => {
    setStep(`g${groupId}` as StepKey);
    setErrorMsg(null);
    window.setTimeout(() => {
      document
        .getElementById(`q-${questionId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const jumpToFirstUnanswered = () => {
    if (unansweredQuestions.length === 0) {
      setStep('reflection');
      return;
    }
    const target = unansweredQuestions[0];
    jumpToQuestion(target.groupId, target.id);
  };

  const currentStepIdx = STEPS.findIndex((s) => s.key === step);
  const currentStepObj = STEPS[currentStepIdx];

  const handleMove = (dir: -1 | 1) => {
    const nextIdx = currentStepIdx + dir;
    if (nextIdx >= 0 && nextIdx < STEPS.length) {
      setStep(STEPS[nextIdx].key);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (!form.fullName.trim()) {
      setStep('info');
      setErrorMsg('Vui lòng nhập họ và tên đảng viên tại Phần 1 trước khi nộp phiếu.');
      return;
    }
    if (!form.partyCell.trim()) {
      setStep('info');
      setErrorMsg('Vui lòng chọn hoặc nhập tên chi bộ đang sinh hoạt.');
      return;
    }
    if (!form.studyProvincialConf && !form.studyLocalConf && !form.studyMakeupOrOther) {
      setStep('info');
      setErrorMsg('Vui lòng đánh dấu ít nhất một hình thức tham gia học tập, quán triệt.');
      return;
    }
    if (!isTimeUp && unansweredQuestions.length > 0) {
      const firstMissing = unansweredQuestions[0];
      jumpToQuestion(firstMissing.groupId, firstMissing.id);
      setErrorMsg(
        `Còn ${unansweredQuestions.length} câu hỏi chưa chọn đáp án (bắt đầu từ Bảng ${firstMissing.groupId}, Câu ${firstMissing.number}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(form);
      clearStoredTimer();
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setSubmittedDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      setErrorMsg('Đã có lỗi khi lưu bài làm lên hệ thống. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  // LOCK GATE: Exam portal closed by administrator
  if (!isExamOpen) {
    const lockMsg =
      settings.examLockMessage?.trim() ||
      'Đợt làm bài đánh giá nhận thức trực tuyến hiện đã kết thúc hoặc đang tạm khóa theo thông báo của Cấp ủy. Mọi thắc mắc vui lòng liên hệ Bí thư Chi bộ.';
    return (
      <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-[#8F1519]" />
          <div className="p-8 sm:p-12 text-center">
            <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center">
              <Lock className="w-6 h-6 text-[#8F1519]" />
            </div>
            <p className="text-[11px] font-semibold tracking-[0.1em] uppercase text-[#78716C] mb-2">
              {settings.branchName} · {settings.parentCommitteeName}
            </p>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#2C0B0D] mb-3 leading-snug">
              Cổng làm bài thi đã tạm khóa
            </h1>
            <p className="text-sm text-[#44403C] max-w-lg mx-auto leading-relaxed whitespace-pre-wrap mb-8">
              {lockMsg}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-[#E5E0D8] py-5 mb-8 text-center">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#78716C] mb-1">
                  Đợt học tập
                </div>
                <div className="text-sm font-semibold text-[#1C1917]">
                  {settings.studyBatchLabel || 'Theo kế hoạch'}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#78716C] mb-1">
                  Thời gian quy định
                </div>
                <div className="text-sm font-semibold font-mono tabular-nums text-[#1C1917]">
                  {durationMinutes} phút · {TOTAL_QUESTIONS} câu
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#78716C] mb-1">
                  Trạng thái cổng
                </div>
                <div className="text-sm font-semibold text-[#8F1519]">Đã khóa tiếp nhận</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoMine}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Xem phiếu đã nộp của tôi</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SUBMISSION CONFIRMATION
  if (submittedDone && existingSubmission) {
    return (
      <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-[#166534] via-[#D4AF37] to-[#166534]" />
          <div className="p-8 sm:p-10 text-center">
            <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-[#166534]" />
            </div>
            <p className="text-[11px] font-semibold tracking-[0.1em] uppercase text-[#78716C] mb-2">
              {existingSubmission.partyCell} · {settings.parentCommitteeName}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] mb-3">
              {(existingSubmission.returnCount ?? 0) > 0
                ? 'Đã nộp lại phiếu đánh giá nhận thức'
                : 'Đã nộp phiếu đánh giá nhận thức'}
            </h1>
            <p className="text-sm text-[#57534E] max-w-md mx-auto mb-8 leading-relaxed">
              Hệ thống đã ghi nhận bài làm của đồng chí{' '}
              <strong className="text-[#1C1917]">{existingSubmission.fullName}</strong>.{' '}
              {(existingSubmission.returnCount ?? 0) > 0
                ? 'Cấp ủy sẽ xem xét lại nội dung bổ sung, chấm điểm và xác nhận hoàn thành.'
                : 'Cấp ủy sẽ chấm điểm phần liên hệ, tuyên truyền và xác nhận hoàn thành theo quy định.'}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-y border-[#E5E0D8] py-5 mb-8">
              <div>
                <div className="text-xs text-[#57534E] mb-1">Trả lời trắc nghiệm</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
                  {existingSubmission.correctCount}/{TOTAL_QUESTIONS}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#57534E] mb-1">Tỷ lệ chính xác</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#8F1519]">
                  {((existingSubmission.correctCount / TOTAL_QUESTIONS) * 100).toFixed(1)}%
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-xs text-[#57534E] mb-1">Trạng thái</div>
                <div className="text-base font-semibold text-[#1C1917] mt-1">
                  {existingSubmission.isConfirmed ? 'Đã xác nhận' : 'Chờ Cấp ủy chấm'}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoMine}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Xem lại đáp án & kết quả</span>
              </button>
              <button
                type="button"
                onClick={() => setSubmittedDone(false)}
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] border border-[#E5E0D8] rounded-md transition-colors cursor-pointer"
              >
                Cập nhật bài làm
              </button>
              <button
                type="button"
                onClick={resetForNewAttempt}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Làm bài cho người khác</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activeGroup = currentStepObj.groupId
    ? QUESTION_GROUPS.find((g) => g.id === currentStepObj.groupId)
    : undefined;
  const activeQuestions = activeGroup ? getQuestionsByGroup(activeGroup.id) : [];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Executive Header Card */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
        <div className="h-[3px] bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-[#8F1519]" />
        <div className="p-5 sm:p-7">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#57534E] mb-2">
                <span className="font-medium text-[#1C1917]">{settings.parentCommitteeName}</span>
                <span aria-hidden="true">·</span>
                <span>{settings.studyBatchLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{TOTAL_QUESTIONS} câu trắc nghiệm</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{durationMinutes} phút làm bài</span>
              </div>
              <h1
                className="text-[20px] sm:text-[24px] lg:text-[26px] font-bold tracking-[-0.015em] text-[#2C0B0D] text-balance max-w-[760px] leading-[1.3]"
                style={{ fontFamily: 'var(--font-roboto)' }}
              >
                Phiếu đánh giá nhận thức nghiên cứu, học tập và quán triệt văn bản của Đảng
              </h1>
            </div>

            {/* Compact Live Metrics Strip */}
            <div className="flex items-stretch gap-3 shrink-0">
              {/* Countdown card */}
              {!isLocked && (
                <div
                  className={`min-w-[152px] rounded-lg border px-4 py-2.5 flex flex-col justify-between ${timerTone.box}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
                    <span className="inline-flex items-center gap-1 text-[#57534E]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Thời gian còn</span>
                    </span>
                    <span className={`font-semibold ${timerTone.label}`}>{timerStatusLabel}</span>
                  </div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums tracking-tight leading-tight mt-0.5 ${timerTone.text}`}
                  >
                    {formatCountdown(secondsLeft)}
                  </div>
                  <div className="mt-1.5 h-1 w-full bg-black/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${timerTone.bar}`}
                      style={{ width: `${timeProgressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Completion card */}
              <div className="min-w-[128px] rounded-lg border border-[#E5E0D8] bg-[#FAF8F5] px-4 py-2.5 flex flex-col justify-between">
                <div className="text-[11px] font-medium text-[#57534E]">Tiến độ làm bài</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#8F1519] leading-tight mt-0.5">
                  {answeredCount}
                  <span className="text-sm font-normal text-[#78716C]">/{TOTAL_QUESTIONS}</span>
                </div>
                <div className="mt-1.5 h-1 w-full bg-[#E5E0D8] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#8F1519] transition-all duration-200"
                    style={{ width: `${(answeredCount / TOTAL_QUESTIONS) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Contextual status banners */}
          {isLocked && (
            <div className="mt-5 flex items-center justify-between flex-wrap gap-3 text-sm text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 rounded-lg">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Phiếu này đã được Cấp ủy xác nhận hoàn thành và khóa chỉnh sửa.</span>
              </div>
              <button
                type="button"
                onClick={resetForNewAttempt}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Làm bài mới cho đảng viên khác
              </button>
            </div>
          )}

          {isTimeUp && (
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] px-4 py-3.5 rounded-lg">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">
                    Đã hết thời gian làm bài ({durationMinutes} phút).
                  </div>
                  <div className="text-xs mt-0.5">
                    Các lựa chọn trắc nghiệm đã được khóa. Đồng chí vui lòng kiểm tra lại họ tên,
                    chi bộ và bấm <strong>Nộp phiếu ngay</strong> để hệ thống ghi nhận kết quả.
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Đang nộp...' : 'Nộp phiếu ngay'}</span>
              </button>
            </div>
          )}

          {isReturned && (
            <div className="mt-5 flex items-start gap-3 text-sm text-[#78350F] bg-[#FFFBEB] border border-[#F59E0B] px-4 py-3.5 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-[#B45309] mt-0.5 shrink-0" />
              <div className="space-y-1 min-w-0">
                <div className="font-bold text-[#92400E]">
                  Phiếu bị trả lại — Yêu cầu bổ sung và nộp lại
                  {(existingSubmission?.returnCount ?? 0) > 1
                    ? ` (Lần ${existingSubmission?.returnCount})`
                    : ''}
                  {returnedAtText ? (
                    <span className="font-normal text-xs text-[#A16207] ml-2">
                      ({returnedAtText})
                    </span>
                  ) : null}
                </div>
                <div className="whitespace-pre-wrap leading-relaxed">
                  <strong>Lý do từ Cấp ủy:</strong>{' '}
                  {existingSubmission?.returnReason ||
                    'Phiếu chưa đạt yêu cầu quy định, đề nghị kiểm tra và bổ sung.'}
                </div>
                <div className="text-xs text-[#92400E]">
                  Đồng chí vui lòng kiểm tra, chỉnh sửa nội dung cần thiết và bấm{' '}
                  <strong>“Nộp lại phiếu đánh giá”</strong> ở bước cuối.
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mt-5 flex items-start gap-2.5 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 rounded-lg">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      </section>

      {/* Numbered Step Strip */}
      <nav
        aria-label="Các phần của phiếu đánh giá"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {STEPS.map((s) => {
          const isActive = step === s.key;
          const groupQs = s.groupId ? getQuestionsByGroup(s.groupId) : [];
          const doneInGroup = s.groupId
            ? groupQs.filter((q) => {
                const a = form.answers[q.id];
                return a === 'A' || a === 'B' || a === 'C';
              }).length
            : 0;
          const infoDone =
            s.key === 'info' &&
            Boolean(form.fullName.trim()) &&
            Boolean(form.partyCell.trim()) &&
            (form.studyProvincialConf || form.studyLocalConf || form.studyMakeupOrOther);
          const allDone = s.groupId ? doneInGroup === groupQs.length : infoDone;

          return (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setStep(s.key);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                isActive
                  ? 'bg-[#8F1519] text-white border-[#8F1519]'
                  : 'bg-white text-[#44403C] border-[#E5E0D8] hover:bg-[#F5F2ED]'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-mono tabular-nums font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : allDone
                      ? 'bg-[#F0FDF4] text-[#166534] border border-[#BBF7D0]'
                      : 'bg-[#F5F2ED] text-[#57534E]'
                }`}
              >
                {allDone && !isActive ? <Check className="w-3 h-3" /> : s.num}
              </span>
              <span>{s.short}</span>
              {s.groupId && (
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isActive ? 'text-white/80' : allDone ? 'text-[#166534]' : 'text-[#78716C]'
                  }`}
                >
                  {doneInGroup}/{groupQs.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Main Content + Sticky Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_316px] gap-6 items-start">
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 min-w-0">
          {/* STEP 1: PHẦN 1 */}
          {step === 'info' && (
            <div className="space-y-6">
              <div className="border-b border-[#E5E0D8] pb-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519] mb-1">
                  Bước 1 / {STEPS.length}
                </div>
                <h2 className="text-lg font-bold text-[#1C1917]">
                  Phần 1. Thông tin chung của đảng viên
                </h2>
                <p className="text-sm text-[#57534E] mt-1">
                  Điền chính xác thông tin cá nhân và hình thức học tập để lập phiếu đánh giá đúng
                  quy định. Không cần đăng nhập tài khoản.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
                    1. Họ và tên <span className="text-[#8F1519]">*</span>
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={form.fullName}
                    onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="Ví dụ: Nguyễn Văn A"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
                    2. Chức vụ, đơn vị công tác
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={form.positionUnit}
                    onChange={(e) => setForm((p) => ({ ...p, positionUnit: e.target.value }))}
                    placeholder="Ví dụ: Giáo viên / Cán bộ"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
                    3. Sinh hoạt tại chi bộ <span className="text-[#8F1519]">*</span>
                  </label>
                  {branches.length > 1 ? (
                    <select
                      disabled={isLocked}
                      value={branches.includes(form.partyCell) ? form.partyCell : '__custom__'}
                      onChange={(e) => {
                        if (e.target.value !== '__custom__') {
                          setForm((p) => ({ ...p, partyCell: e.target.value }));
                        } else {
                          setForm((p) => ({ ...p, partyCell: '' }));
                        }
                      }}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                    >
                      {branches.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                      <option value="__custom__">Chi bộ khác (tự nhập)</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.partyCell}
                      onChange={(e) => setForm((p) => ({ ...p, partyCell: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                    />
                  )}
                  {branches.length > 1 && !branches.includes(form.partyCell) && (
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.partyCell}
                      onChange={(e) => setForm((p) => ({ ...p, partyCell: e.target.value }))}
                      placeholder="Nhập tên chi bộ..."
                      className="mt-2 w-full px-3.5 py-2 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519]"
                    />
                  )}
                </div>
              </div>

              <div className="pt-5 border-t border-[#E5E0D8] space-y-4">
                <div>
                  <div className="text-sm font-medium text-[#1C1917]">
                    4. Tham gia học tập, quán triệt <span className="text-[#8F1519]">*</span>
                  </div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    Đánh dấu vào ô hội nghị đồng chí đã tham gia học tập.
                  </p>
                </div>

                <div className="space-y-3">
                  <div
                    className={`border rounded-lg p-4 transition-colors ${
                      form.studyProvincialConf
                        ? 'border-[#8F1519]/50 bg-[#FEF2F2]/30'
                        : 'border-[#E5E0D8] bg-white'
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={form.studyProvincialConf}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, studyProvincialConf: e.target.checked }))
                        }
                        className="mt-1 w-4 h-4 accent-[#8F1519]"
                      />
                      <span className="text-sm text-[#1C1917] leading-relaxed">
                        Hội nghị trực tiếp kết hợp trực tuyến của Ban Thường vụ Tỉnh ủy tổ chức
                        ngày 24/12/2026.
                      </span>
                    </label>
                    {form.studyProvincialConf && (
                      <div className="mt-3 pl-7">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyProvincialLocation}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyProvincialLocation: e.target.value }))
                          }
                          placeholder={`Tham dự tại điểm cầu (ví dụ: Hội trường ${settings.reportPlace})`}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                      </div>
                    )}
                  </div>

                  <div
                    className={`border rounded-lg p-4 transition-colors ${
                      form.studyLocalConf
                        ? 'border-[#8F1519]/50 bg-[#FEF2F2]/30'
                        : 'border-[#E5E0D8] bg-white'
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={form.studyLocalConf}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, studyLocalConf: e.target.checked }))
                        }
                        className="mt-1 w-4 h-4 accent-[#8F1519]"
                      />
                      <span className="text-sm text-[#1C1917] leading-relaxed">
                        Học tập tại hội nghị của cấp ủy địa phương, cơ quan.
                      </span>
                    </label>
                    {form.studyLocalConf && (
                      <div className="mt-3 pl-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyLocalTime}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyLocalTime: e.target.value }))
                          }
                          placeholder="Thời gian học tập"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyLocalLocation}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyLocalLocation: e.target.value }))
                          }
                          placeholder="Địa điểm học tập"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                      </div>
                    )}
                  </div>

                  <div
                    className={`border rounded-lg p-4 transition-colors ${
                      form.studyMakeupOrOther
                        ? 'border-[#8F1519]/50 bg-[#FEF2F2]/30'
                        : 'border-[#E5E0D8] bg-white'
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={form.studyMakeupOrOther}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, studyMakeupOrOther: e.target.checked }))
                        }
                        className="mt-1 w-4 h-4 accent-[#8F1519]"
                      />
                      <span className="text-sm text-[#1C1917] leading-relaxed">
                        Tham gia hình thức khác (hoặc học bù) do chi bộ/đảng ủy tổ chức.
                      </span>
                    </label>
                    {form.studyMakeupOrOther && (
                      <div className="mt-3 pl-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyMakeupTime}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyMakeupTime: e.target.value }))
                          }
                          placeholder="Thời gian học tập"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyMakeupLocation}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyMakeupLocation: e.target.value }))
                          }
                          placeholder="Địa điểm học tập"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEPS 2..6: TRẮC NGHIỆM BẢNG 1..5 */}
          {activeGroup && (
            <div className="space-y-6">
              <div className="border-b border-[#E5E0D8] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519] mb-1">
                    Bước {currentStepObj.num} / {STEPS.length} · Bảng số {activeGroup.id}
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-[#1C1917] leading-snug">
                    {activeGroup.shortTitle}
                  </h2>
                  <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                    {activeGroup.tableTitle}
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums text-[#57534E] shrink-0">
                  Hoàn thành:{' '}
                  <strong className="text-[#8F1519]">
                    {
                      activeQuestions.filter((q) => {
                        const a = form.answers[q.id];
                        return a === 'A' || a === 'B' || a === 'C';
                      }).length
                    }
                    /{activeQuestions.length}
                  </strong>
                </div>
              </div>

              <div className="space-y-5">
                {activeQuestions.map((q) => {
                  const selected = form.answers[q.id];
                  const isAnswered = selected === 'A' || selected === 'B' || selected === 'C';
                  return (
                    <article
                      key={q.id}
                      id={`q-${q.id}`}
                      className={`scroll-mt-24 rounded-lg border p-5 transition-colors ${
                        isAnswered
                          ? 'border-[#E5E0D8] bg-white'
                          : 'border-[#E5E0D8] bg-[#FAF8F5]/50'
                      }`}
                    >
                      {q.subPart && (
                        <div className="text-xs font-semibold text-[#57534E] bg-[#F5F2ED] border border-[#E5E0D8] px-3 py-2 rounded-md mb-4">
                          {q.subPart}
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-3 mb-3.5">
                        <h3 className="text-[15px] font-medium text-[#1C1917] leading-relaxed">
                          <span className="font-bold text-[#8F1519] mr-1.5">Câu {q.number}.</span>
                          {q.prompt}
                        </h3>
                        <span
                          className={`text-[11px] font-medium whitespace-nowrap shrink-0 mt-0.5 ${
                            isAnswered ? 'text-[#166534]' : 'text-[#78716C]'
                          }`}
                        >
                          {isAnswered ? `Đã chọn ${selected}` : 'Chưa chọn'}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {(['A', 'B', 'C'] as AnswerOption[]).map((opt) => {
                          const isSelected = selected === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={answersFrozen}
                              onClick={() => setAnswer(q.id, opt)}
                              className={`w-full min-h-[48px] text-left flex items-start gap-3 px-4 py-3 rounded-lg border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                isSelected
                                  ? 'bg-[#FEF2F2] border-[#8F1519] text-[#1C1917]'
                                  : 'bg-white border-[#E5E0D8] text-[#292524] hover:bg-[#FAF8F5] hover:border-[#D6D0C6]'
                              } ${answersFrozen && !isSelected ? 'opacity-70' : ''}`}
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

          {/* STEP 7: LIÊN HỆ, VẬN DỤNG & TUYÊN TRUYỀN */}
          {step === 'reflection' && (
            <div className="space-y-6">
              <div className="border-b border-[#E5E0D8] pb-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519] mb-1">
                  Bước 7 / {STEPS.length}
                </div>
                <h2 className="text-lg font-bold text-[#1C1917]">
                  II. Liên hệ, cụ thể hóa và vận dụng nội dung đã học
                </h2>
                <p className="text-sm text-[#57534E] mt-1">
                  Liên hệ, cụ thể hóa và vận dụng nội dung các nghị quyết, chỉ thị, quy định vào vị
                  trí việc làm, chức trách, nhiệm vụ của bản thân.
                </p>
              </div>

              <div>
                <textarea
                  rows={8}
                  disabled={isLocked}
                  maxLength={8000}
                  value={form.practiceReflection}
                  onChange={(e) => setForm((p) => ({ ...p, practiceReflection: e.target.value }))}
                  placeholder="Trình bày nội dung liên hệ thực tiễn, giải pháp cụ thể gắn với nhiệm vụ chuyên môn và vai trò đảng viên tại đơn vị..."
                  className="w-full px-3.5 py-3 text-sm bg-white border border-[#D6D0C6] rounded-lg leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                />
                <div className="text-right text-xs text-[#78716C] tabular-nums mt-1">
                  {form.practiceReflection.length}/8000 ký tự
                </div>
              </div>

              <div className="pt-5 border-t border-[#E5E0D8] space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-[#1C1917] mb-1">
                    III. Tham gia tuyên truyền các văn bản của Đảng cho Nhân dân
                  </h2>
                  <p className="text-sm text-[#57534E]">
                    1. Cách tham gia (đánh dấu vào ô phù hợp)
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <label className="flex-1 flex items-center gap-2.5 border border-[#E5E0D8] rounded-lg px-4 py-3 cursor-pointer hover:bg-[#FAF8F5]">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={form.propWithOrg}
                      onChange={(e) => setForm((p) => ({ ...p, propWithOrg: e.target.checked }))}
                      className="w-4 h-4 accent-[#8F1519]"
                    />
                    <span className="text-sm text-[#1C1917]">
                      Cùng cấp ủy, tổ chức đảng, cơ quan, đơn vị tuyên truyền
                    </span>
                  </label>
                  <label className="flex-1 flex items-center gap-2.5 border border-[#E5E0D8] rounded-lg px-4 py-3 cursor-pointer hover:bg-[#FAF8F5]">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={form.propSelf}
                      onChange={(e) => setForm((p) => ({ ...p, propSelf: e.target.checked }))}
                      className="w-4 h-4 accent-[#8F1519]"
                    />
                    <span className="text-sm text-[#1C1917]">Tự tuyên truyền</span>
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
                    2. Hình thức tuyên truyền (trực tiếp, trên báo chí, nền tảng số, mạng xã hội...)
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    maxLength={1000}
                    value={form.propMethod}
                    onChange={(e) => setForm((p) => ({ ...p, propMethod: e.target.value }))}
                    placeholder="Ví dụ: Tuyên truyền trực tiếp trong họp tổ, họp dân; chia sẻ trên nhóm Zalo chi bộ, trang tin đơn vị..."
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
                    3. Thời gian, địa điểm, đối tượng tuyên truyền
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    maxLength={1000}
                    value={form.propTimePlaceAudience}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, propTimePlaceAudience: e.target.value }))
                    }
                    placeholder="Ví dụ: Ngày 28/12/2026 tại đơn vị; đối tượng: cán bộ, giáo viên, phụ huynh..."
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                  />
                </div>
              </div>

              {!isLocked && (
                <div className="pt-5 border-t border-[#E5E0D8] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[#FAF8F5] -mx-6 -mb-8 sm:-mx-8 px-6 sm:px-8 py-5 rounded-b-xl">
                  <div className="text-xs text-[#57534E] space-y-0.5">
                    <div>
                      Người nộp:{' '}
                      <strong className="text-[#1C1917]">
                        {form.fullName || 'Chưa nhập họ tên'}
                      </strong>{' '}
                      · {form.partyCell}
                    </div>
                    <div className="tabular-nums">
                      Trắc nghiệm đã chọn:{' '}
                      <strong className="text-[#1C1917]">
                        {answeredCount}/{TOTAL_QUESTIONS} câu
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmit}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Đang nộp phiếu...'
                        : isReturned
                          ? 'Nộp lại phiếu đánh giá'
                          : existingSubmission
                            ? 'Cập nhật phiếu đã nộp'
                            : 'Nộp phiếu đánh giá'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Footer navigation between steps */}
          {step !== 'reflection' && (
            <div className="mt-8 pt-5 border-t border-[#E5E0D8] flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={currentStepIdx === 0}
                onClick={() => handleMove(-1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-lg transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Phần trước</span>
              </button>

              <span className="text-xs text-[#78716C] tabular-nums hidden sm:inline">
                Bước {currentStepIdx + 1} / {STEPS.length}
              </span>

              <button
                type="button"
                onClick={() => handleMove(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer"
              >
                <span>Phần tiếp theo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {step === 'reflection' && (
            <div className="mt-10 pt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleMove(-1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-lg transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại Bảng 5</span>
              </button>
              <span className="text-xs text-[#78716C] tabular-nums">
                Bước {STEPS.length} / {STEPS.length}
              </span>
            </div>
          )}
        </div>

        {/* Right sticky navigator */}
        <aside className="lg:sticky lg:top-20 bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
          {!isLocked && (
            <div className={`px-5 py-4 border-b ${timerTone.box}`}>
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#44403C]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Thời gian làm bài</span>
                </span>
                <span className={`font-semibold ${timerTone.label}`}>{timerStatusLabel}</span>
              </div>
              <div className={`text-3xl font-bold font-mono tabular-nums ${timerTone.text}`}>
                {formatCountdown(secondsLeft)}
              </div>
              <div className="mt-2 h-1.5 w-full bg-black/10 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${timerTone.bar}`}
                  style={{ width: `${timeProgressPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#57534E]">
                <span>Quy định: {durationMinutes} phút</span>
                <span className="tabular-nums">{Math.round(timeProgressPct)}% còn lại</span>
              </div>
            </div>
          )}

          <div className="p-5 space-y-5">
            <div>
              <div className="flex items-center justify-between text-sm font-semibold text-[#1C1917] mb-3">
                <span>Mục lục câu hỏi</span>
                <span className="font-mono tabular-nums text-xs text-[#8F1519]">
                  {answeredCount}/{TOTAL_QUESTIONS}
                </span>
              </div>

              <div className="space-y-4">
                {QUESTION_GROUPS.map((g) => {
                  const qs = getQuestionsByGroup(g.id);
                  const doneCnt = qs.filter((q) => {
                    const a = form.answers[q.id];
                    return a === 'A' || a === 'B' || a === 'C';
                  }).length;
                  return (
                    <div key={g.id}>
                      <div className="flex items-center justify-between text-[11px] text-[#57534E] mb-1.5 gap-2">
                        <span className="font-medium truncate">
                          Bảng {g.id}: {g.shortTitle}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {doneCnt}/{qs.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {qs.map((q) => {
                          const chosen = form.answers[q.id];
                          const isDone = chosen === 'A' || chosen === 'B' || chosen === 'C';
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => jumpToQuestion(q.groupId, q.id)}
                              title={`Bảng ${q.groupId} - Câu ${q.number}${isDone ? ` (Đã chọn ${chosen})` : ' (Chưa trả lời)'}`}
                              className={`h-8 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                                isDone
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
            </div>

            <div className="pt-4 border-t border-[#E5E0D8] space-y-2.5">
              {unansweredQuestions.length > 0 ? (
                <>
                  <div className="text-xs text-[#92400E]">
                    Còn <strong className="tabular-nums">{unansweredQuestions.length}</strong> câu
                    chưa chọn đáp án.
                  </div>
                  <button
                    type="button"
                    onClick={jumpToFirstUnanswered}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] border border-[#E5E0D8] rounded-lg transition-colors cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    <span>Tới câu chưa trả lời</span>
                  </button>
                </>
              ) : (
                <div className="text-xs text-[#166534] font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Đã hoàn thành đủ {TOTAL_QUESTIONS}/{TOTAL_QUESTIONS} câu.</span>
                </div>
              )}

              {!isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setStep('reflection');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Chuyển tới phần nộp phiếu</span>
                </button>
              )}

              <p className="text-[11px] text-[#78716C] leading-relaxed">
                Bản nháp và đồng hồ đếm ngược được lưu tự động trên thiết bị của đồng chí.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
