import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  RotateCcw,
  Send,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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

const STEPS: { key: StepKey; short: string; groupId?: number }[] = [
  { key: 'info', short: 'Thông tin' },
  { key: 'g1', short: 'Bảng 1 (10)', groupId: 1 },
  { key: 'g2', short: 'Bảng 2 (10)', groupId: 2 },
  { key: 'g3', short: 'Bảng 3 (3)', groupId: 3 },
  { key: 'g4', short: 'Bảng 4 (9)', groupId: 4 },
  { key: 'g5', short: 'Bảng 5 (4)', groupId: 5 },
  { key: 'reflection', short: 'Liên hệ' },
];

export function ExamView({
  settings,
  existingSubmission,
  onSubmit,
  onStartNew,
  onGoMine,
}: ExamViewProps) {
  const branches = useMemo(() => parseBranchList(settings), [settings]);
  const defaultBranch = branches[0] || settings.branchName || 'Chi bộ 1';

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
    if (existingSubmission?.status === 'confirmed') return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      // ignore quota error
    }
  }, [form, existingSubmission?.status]);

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

  const isLocked = existingSubmission?.status === 'confirmed';
  const isReturned = existingSubmission?.status === 'returned';
  const returnedAtText = formatTimestampVi(existingSubmission?.returnedAt);

  const setAnswer = (questionId: string, option: AnswerOption) => {
    if (isLocked) return;
    setForm((prev) => ({
      ...prev,
      answers: { ...prev.answers, [questionId]: option },
    }));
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
      setErrorMsg('Vui lòng nhập họ và tên đảng viên tại Phần 1.');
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
    if (unansweredQuestions.length > 0) {
      const firstMissing = unansweredQuestions[0];
      setStep(`g${firstMissing.groupId}` as StepKey);
      setErrorMsg(
        `Còn ${unansweredQuestions.length} câu hỏi chưa chọn đáp án (bắt đầu từ Bảng ${firstMissing.groupId}, Câu ${firstMissing.number}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(form);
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

  if (submittedDone && existingSubmission) {
    return (
      <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-8 sm:p-10 text-center">
          <div className="w-14 h-14 mx-auto mb-5 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7 text-[#166534]" />
          </div>
          <p className="text-xs font-medium tracking-wider uppercase text-[#57534E] mb-2">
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
              onClick={() => {
                onStartNew();
                setForm(createEmptyForm(defaultBranch));
                setStep('info');
                setSubmittedDone(false);
                try {
                  localStorage.removeItem(DRAFT_KEY);
                } catch {
                  // ignore
                }
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Làm bài cho người khác</span>
            </button>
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
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
      {/* Formal institutional heading */}
      <div className="mb-8 border-b border-[#E5E0D8] pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] mb-2">
          <span>{settings.parentCommitteeName}</span>
          <span aria-hidden="true">·</span>
          <span>{settings.studyBatchLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">36 câu trắc nghiệm</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#166534] font-medium">Vào thi trực tiếp không cần đăng nhập</span>
        </div>
        <div
          className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pt-1"
          style={{ fontFamily: 'var(--font-roboto)' }}
        >
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-[26px] lg:text-[30px] font-bold tracking-[-0.015em] text-[#2C0B0D] text-balance max-w-[780px] leading-[1.3]">
              Phiếu đánh giá nhận thức nghiên cứu, học tập và quán triệt văn bản của Đảng
            </h1>
            <div
              aria-hidden="true"
              className="mt-2.5 h-[2px] w-20 bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-transparent"
            />
          </div>
          <div className="text-right shrink-0 lg:self-end lg:pb-0.5">
            <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#78716C]">
              Tiến độ hoàn thành
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#8F1519] leading-tight mt-0.5">
              {answeredCount}
              <span className="text-sm font-normal text-[#78716C]">/{TOTAL_QUESTIONS} câu</span>
            </div>
          </div>
        </div>
        <div className="mt-4 h-1.5 w-full bg-[#EAE5DC] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#8F1519] transition-all duration-200"
            style={{ width: `${(answeredCount / TOTAL_QUESTIONS) * 100}%` }}
          />
        </div>

        {isLocked && (
          <div className="mt-4 flex items-center justify-between flex-wrap gap-3 text-sm text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 rounded-md">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Phiếu này đã được Cấp ủy xác nhận hoàn thành và khóa chỉnh sửa.</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onStartNew();
                setForm(createEmptyForm(defaultBranch));
                setStep('info');
              }}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Làm bài mới cho đảng viên khác
            </button>
          </div>
        )}

        {isReturned && (
          <div className="mt-4 flex items-start gap-3 text-sm text-[#78350F] bg-[#FFFBEB] border border-[#F59E0B] px-4 py-3.5 rounded-md">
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
          <div className="mt-4 flex items-start gap-2.5 text-sm text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 rounded-md">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Step selector strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-6">
        {STEPS.map((s) => {
          const isActive = step === s.key;
          const groupQs = s.groupId ? getQuestionsByGroup(s.groupId) : [];
          const groupDone =
            s.groupId &&
            groupQs.every((q) => {
              const a = form.answers[q.id];
              return a === 'A' || a === 'B' || a === 'C';
            });
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setStep(s.key);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#8F1519] text-white'
                  : 'bg-white text-[#44403C] border border-[#E5E0D8] hover:bg-[#F5F2ED]'
              }`}
            >
              {groupDone && !isActive && <Check className="w-3.5 h-3.5 text-[#166534]" />}
              <span>{s.short}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-8 items-start">
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-6 sm:p-8 min-w-0">
          {/* STEP 1: PHẦN 1 */}
          {step === 'info' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[#1C1917] mb-1">
                  Phần 1. Thông tin chung của đảng viên
                </h2>
                <p className="text-sm text-[#57534E]">
                  Đồng chí điền đầy đủ thông tin dưới đây để hoàn thành phiếu đánh giá. Không cần
                  đăng nhập tài khoản.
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
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8F1519]/25 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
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
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8F1519]/25 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8F1519]/25 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                    />
                  )}
                  {branches.length > 1 && !branches.includes(form.partyCell) && (
                    <input
                      type="text"
                      disabled={isLocked}
                      value={form.partyCell}
                      onChange={(e) => setForm((p) => ({ ...p, partyCell: e.target.value }))}
                      placeholder="Nhập tên chi bộ..."
                      className="mt-2 w-full px-3.5 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                    />
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5E0D8] space-y-4">
                <div>
                  <div className="text-sm font-medium text-[#1C1917]">
                    4. Tham gia học tập, quán triệt <span className="text-[#8F1519]">*</span>
                  </div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    Đánh dấu vào ô hội nghị đồng chí đã tham gia học tập.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="border border-[#E5E0D8] rounded-md p-4">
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
                          className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="border border-[#E5E0D8] rounded-md p-4">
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
                          className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyLocalLocation}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyLocalLocation: e.target.value }))
                          }
                          placeholder="Địa điểm học tập"
                          className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="border border-[#E5E0D8] rounded-md p-4">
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
                          className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                        />
                        <input
                          type="text"
                          disabled={isLocked}
                          value={form.studyMakeupLocation}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, studyMakeupLocation: e.target.value }))
                          }
                          placeholder="Địa điểm học tập"
                          className="w-full px-3 py-2 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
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
              <div className="border-b border-[#E5E0D8] pb-4">
                <div className="text-xs font-medium text-[#8F1519] mb-1">
                  Phần 2 · I. Trả lời câu hỏi trắc nghiệm · Bảng số {activeGroup.id}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#1C1917] leading-snug">
                  {activeGroup.shortTitle}
                </h2>
                <p className="text-xs text-[#57534E] mt-1.5 leading-relaxed">
                  {activeGroup.tableTitle}
                </p>
              </div>

              <div className="space-y-7">
                {activeQuestions.map((q) => {
                  const selected = form.answers[q.id];
                  return (
                    <div key={q.id} id={`q-${q.id}`} className="scroll-mt-24">
                      {q.subPart && (
                        <div className="text-xs font-semibold text-[#57534E] bg-[#FAF8F5] border border-[#E5E0D8] px-3 py-2 rounded-md mb-4">
                          {q.subPart}
                        </div>
                      )}
                      <div className="text-[15px] font-medium text-[#1C1917] leading-relaxed mb-3">
                        <span className="font-bold text-[#8F1519]">Câu {q.number}.</span> {q.prompt}
                      </div>

                      <div className="space-y-2.5">
                        {(['A', 'B', 'C'] as AnswerOption[]).map((opt) => {
                          const isSelected = selected === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={isLocked}
                              onClick={() => setAnswer(q.id, opt)}
                              className={`w-full text-left flex items-start gap-3 px-4 py-3 rounded-md border transition-colors cursor-pointer disabled:cursor-default ${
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
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 7: LIÊN HỆ, VẬN DỤNG & TUYÊN TRUYỀN */}
          {step === 'reflection' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[#1C1917] mb-1">
                  II. Liên hệ, cụ thể hóa và vận dụng nội dung đã học
                </h2>
                <p className="text-sm text-[#57534E]">
                  Liên hệ, cụ thể hóa và vận dụng nội dung các nghị quyết, chỉ thị, quy định vào vị
                  trí việc làm, chức trách, nhiệm vụ của bản thân.
                </p>
              </div>

              <textarea
                rows={8}
                disabled={isLocked}
                maxLength={8000}
                value={form.practiceReflection}
                onChange={(e) => setForm((p) => ({ ...p, practiceReflection: e.target.value }))}
                placeholder="Trình bày nội dung liên hệ thực tiễn, giải pháp cụ thể gắn với nhiệm vụ chuyên môn và vai trò đảng viên tại đơn vị..."
                className="w-full px-3.5 py-3 text-sm bg-white border border-[#D6D0C6] rounded-md leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#8F1519]/25 focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
              />
              <div className="text-right text-xs text-[#78716C] tabular-nums">
                {form.practiceReflection.length}/8000 ký tự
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
                  <label className="flex-1 flex items-center gap-2.5 border border-[#E5E0D8] rounded-md px-4 py-3 cursor-pointer hover:bg-[#FAF8F5]">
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
                  <label className="flex-1 flex items-center gap-2.5 border border-[#E5E0D8] rounded-md px-4 py-3 cursor-pointer hover:bg-[#FAF8F5]">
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
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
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
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519] disabled:bg-[#F5F2ED]"
                  />
                </div>
              </div>

              {!isLocked && (
                <div className="pt-4 border-t border-[#E5E0D8] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="text-xs text-[#57534E]">
                    Người nộp: <strong className="text-[#1C1917]">{form.fullName || 'Chưa nhập họ tên'}</strong>{' '}
                    · {form.partyCell}
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmit}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
          <div className="mt-8 pt-5 border-t border-[#E5E0D8] flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={currentStepIdx === 0}
              onClick={() => handleMove(-1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-md transition-colors disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Phần trước</span>
            </button>

            <span className="text-xs text-[#78716C] tabular-nums hidden sm:inline">
              Bước {currentStepIdx + 1} / {STEPS.length}
            </span>

            {currentStepIdx < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => handleMove(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1C1917] hover:bg-[#292524] rounded-md transition-colors cursor-pointer"
              >
                <span>Phần tiếp theo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              !isLocked && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Đang lưu...'
                      : isReturned
                        ? 'Nộp lại phiếu'
                        : 'Nộp phiếu'}
                  </span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Right sticky navigator */}
        <aside className="lg:sticky lg:top-20 bg-white border border-[#E5E0D8] rounded-lg p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between text-sm font-semibold text-[#1C1917] mb-3">
              <span>Bảng câu hỏi (36 câu)</span>
              <span className="font-mono tabular-nums text-xs text-[#8F1519]">
                {answeredCount}/36
              </span>
            </div>

            <div className="space-y-4">
              {QUESTION_GROUPS.map((g) => {
                const qs = getQuestionsByGroup(g.id);
                return (
                  <div key={g.id}>
                    <div className="text-[11px] font-medium text-[#57534E] mb-1.5 truncate">
                      Bảng {g.id}: {g.shortTitle}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {qs.map((q) => {
                        const chosen = form.answers[q.id];
                        const isDone = chosen === 'A' || chosen === 'B' || chosen === 'C';
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              setStep(`g${q.groupId}` as StepKey);
                              setTimeout(() => {
                                document
                                  .getElementById(`q-${q.id}`)
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 40);
                            }}
                            title={`Bảng ${q.groupId} - Câu ${q.number}${isDone ? ` (Đã chọn ${chosen})` : ' (Chưa trả lời)'}`}
                            className={`h-8 text-xs font-mono tabular-nums rounded border transition-colors cursor-pointer ${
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

          <div className="pt-4 border-t border-[#E5E0D8] text-xs text-[#57534E] space-y-1.5">
            <div>Bản nháp tự động lưu trên thiết bị của đồng chí.</div>
            {unansweredQuestions.length > 0 ? (
              <div className="text-[#92400E]">
                Còn <strong className="tabular-nums">{unansweredQuestions.length}</strong> câu chưa
                chọn đáp án.
              </div>
            ) : (
              <div className="text-[#166534] font-medium">Đã hoàn thành đủ 36/36 câu trắc nghiệm.</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
