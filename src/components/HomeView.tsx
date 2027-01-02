import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Lock,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import partyPortalHero from '../assets/images/party_portal_hero_1798756281182.jpg';
import { FORM_TEMPLATE_LABELS, QUESTION_TYPE_LABELS } from '../lib/contests';
import { getDeadlineStatus } from '../lib/deadline';
import {
  Contest,
  DEFAULT_SCHOOL_ID,
  EvaluationSubmission,
  parseBranchList,
  PartyBranchConfig,
  PartySchoolUnit,
  ReportSettings,
} from '../types';

export interface ExamRegistrationInfo {
  fullName: string;
  positionUnit: string;
  partyCell: string;
  schoolId?: string;
  schoolName?: string;
  branchId?: string;
  email: string;
  studyProvincialConf: boolean;
  studyProvincialLocation: string;
  studyLocalConf: boolean;
  studyLocalTime: string;
  studyLocalLocation: string;
  studyMakeupOrOther: boolean;
  studyMakeupTime: string;
  studyMakeupLocation: string;
}

interface HomeViewProps {
  settings: ReportSettings;
  schools?: PartySchoolUnit[];
  branches?: PartyBranchConfig[];
  contests: Contest[];
  selectedContest: Contest;
  onSelectContest: (contestId: string) => void;
  initialRegistration: ExamRegistrationInfo;
  mySubmission: EvaluationSubmission | null;
  hasActiveTimer: boolean;
  onStartExam: (
    info: ExamRegistrationInfo,
    contest: Contest
  ) => Promise<{
    allowed: boolean;
    blockedSubmission?: EvaluationSubmission;
    message?: string;
  }>;
  onResumeExam: () => void;
  onOpenExistingSubmission: (sub: EvaluationSubmission) => void;
  onLookupResult: (keyword: string) => void;
  onGoMine: () => void;
}

export function HomeView({
  settings,
  schools = [],
  branches: branchConfigs = [],
  contests,
  selectedContest,
  onSelectContest,
  initialRegistration,
  mySubmission,
  hasActiveTimer,
  onStartExam,
  onResumeExam,
  onOpenExistingSubmission,
  onLookupResult,
  onGoMine,
}: HomeViewProps) {
  const activeSchools = useMemo(
    () => schools.filter((s) => s.isActive !== false),
    [schools]
  );

  const fallbackBranchNames = useMemo(() => parseBranchList(settings), [settings]);
  const initialSchoolId =
    initialRegistration.schoolId || activeSchools[0]?.id || DEFAULT_SCHOOL_ID;
  const initialSchool =
    activeSchools.find((s) => s.id === initialSchoolId) || activeSchools[0];

  const getBranchesForSchool = (sId: string) => {
    const matched = branchConfigs.filter(
      (b) => b.schoolId === sId && b.isActive !== false
    );
    return matched;
  };

  const [info, setInfo] = useState<ExamRegistrationInfo>(() => {
    const initSchoolBranches = getBranchesForSchool(initialSchoolId);
    const matchedBranch = initSchoolBranches.find(
      (b) => b.id === initialRegistration.branchId || b.name === initialRegistration.partyCell
    ) || initSchoolBranches[0];
    return {
      ...initialRegistration,
      schoolId: initialSchool?.id || DEFAULT_SCHOOL_ID,
      schoolName: initialSchool?.name || settings.parentCommitteeName || '',
      branchId: matchedBranch?.id || initialRegistration.branchId || '',
      partyCell:
        initialRegistration.partyCell ||
        matchedBranch?.name ||
        fallbackBranchNames[0] ||
        settings.branchName ||
        'Chi bộ 1',
    };
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [blockedSubmission, setBlockedSubmission] = useState<EvaluationSubmission | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [lookupText, setLookupText] = useState('');

  const selectedSchoolId = info.schoolId || activeSchools[0]?.id || DEFAULT_SCHOOL_ID;
  const selectedSchoolObj = useMemo(
    () => activeSchools.find((s) => s.id === selectedSchoolId) || activeSchools[0] || null,
    [activeSchools, selectedSchoolId]
  );

  const selectedSchoolBranchConfigs = useMemo(
    () => branchConfigs.filter((b) => b.schoolId === selectedSchoolId && b.isActive !== false),
    [branchConfigs, selectedSchoolId]
  );

  const branchOptionNames = useMemo(() => {
    if (selectedSchoolBranchConfigs.length > 0) {
      return selectedSchoolBranchConfigs.map((b) => b.name);
    }
    return fallbackBranchNames;
  }, [selectedSchoolBranchConfigs, fallbackBranchNames]);

  const deadlineStatus = useMemo(
    () => getDeadlineStatus(settings, Date.now()),
    [settings]
  );

  useEffect(() => {
    const firstBranchCfg = selectedSchoolBranchConfigs[0];
    setInfo((prev) => {
      const nextSchoolId = prev.schoolId || selectedSchoolObj?.id || DEFAULT_SCHOOL_ID;
      const nextSchoolName = prev.schoolName || selectedSchoolObj?.name || settings.parentCommitteeName || '';
      const validBranch =
        selectedSchoolBranchConfigs.find(
          (b) => b.id === prev.branchId || b.name === prev.partyCell
        ) || firstBranchCfg;
      return {
        ...prev,
        fullName: prev.fullName || initialRegistration.fullName,
        positionUnit: prev.positionUnit || initialRegistration.positionUnit,
        schoolId: nextSchoolId,
        schoolName: nextSchoolName,
        branchId: prev.branchId || validBranch?.id || '',
        partyCell:
          prev.partyCell ||
          initialRegistration.partyCell ||
          validBranch?.name ||
          fallbackBranchNames[0] ||
          settings.branchName ||
          'Chi bộ 1',
        email: prev.email || initialRegistration.email,
        studyProvincialLocation:
          prev.studyProvincialLocation || initialRegistration.studyProvincialLocation,
      };
    });
  }, [
    initialRegistration,
    selectedSchoolObj,
    selectedSchoolBranchConfigs,
    fallbackBranchNames,
    settings.parentCommitteeName,
    settings.branchName,
  ]);

  useEffect(() => {
    setFormError(null);
    setBlockedSubmission(null);
  }, [selectedContest.id]);

  const isParty36 = selectedContest.formTemplate === 'party_awareness_36';
  const isContestOpen =
    selectedContest.id === 'default_party_36'
      ? settings.isExamOpen !== false && selectedContest.isOpen
      : selectedContest.isOpen;
  const durationMinutes = selectedContest.durationMinutes || settings.examDurationMinutes || 60;

  const visibleContests = useMemo(
    () => contests.filter((c) => !c.isArchived),
    [contests]
  );

  const sectionSummary = useMemo(() => {
    return (selectedContest.sections || []).map((sec) => {
      const totalPts = sec.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0);
      const types = Array.from(new Set(sec.questions.map((q) => q.type)));
      return {
        id: sec.id,
        title: sec.title,
        description: sec.description,
        count: sec.questions.length,
        totalPts: Number(totalPts.toFixed(1)),
        types,
      };
    });
  }, [selectedContest.sections]);

  const docLines = useMemo(
    () =>
      (selectedContest.documentRefs || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [selectedContest.documentRefs]
  );

  const ruleLines = useMemo(
    () =>
      (selectedContest.rulesText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [selectedContest.rulesText]
  );

  const handleStartClick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingDuplicate) return;
    setFormError(null);
    setBlockedSubmission(null);
    if (!isContestOpen) {
      setFormError('Cuộc thi hiện đã tạm khóa tiếp nhận bài thi.');
      return;
    }
    if (!info.fullName.trim()) {
      setFormError('Vui lòng nhập đầy đủ họ và tên trước khi vào thi.');
      return;
    }
    if (!info.partyCell.trim()) {
      setFormError('Vui lòng chọn hoặc nhập tên chi bộ / đơn vị đang sinh hoạt.');
      return;
    }
    if (
      isParty36 &&
      !info.studyProvincialConf &&
      !info.studyLocalConf &&
      !info.studyMakeupOrOther
    ) {
      setFormError('Vui lòng đánh dấu ít nhất một hình thức tham gia học tập, quán triệt.');
      return;
    }
    setCheckingDuplicate(true);
    try {
      const matchedBranchCfg = selectedSchoolBranchConfigs.find(
        (b) => b.name.trim().toLowerCase() === info.partyCell.trim().toLowerCase()
      );
      const result = await onStartExam(
        {
          ...info,
          schoolId: selectedSchoolObj?.id || info.schoolId || DEFAULT_SCHOOL_ID,
          schoolName: selectedSchoolObj?.name || info.schoolName || settings.parentCommitteeName || '',
          branchId: matchedBranchCfg?.id || info.branchId || '',
        },
        selectedContest
      );
      if (!result.allowed) {
        setFormError(
          result.message || 'Họ và tên này đã hoàn thành bài thi, không thể thi lại lần mới.'
        );
        setBlockedSubmission(result.blockedSubmission || null);
      }
    } finally {
      setCheckingDuplicate(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupText.trim()) {
      onGoMine();
      return;
    }
    onLookupResult(lookupText.trim());
  };

  return (
    <div className="bg-[#FAF8F5]">
      {/* HERO SECTION WITH INTEGRATED PRE-EXAM REGISTRATION */}
      <section className="relative bg-[#2C0508] text-white overflow-hidden">
        <img
          src={partyPortalHero}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#2E0407]/92 via-[#52080D]/82 to-[#220306]/90"
        />
        <div
          aria-hidden="true"
          className="relative h-[3px] w-full bg-gradient-to-r from-[#B8860B] via-[#FDE047] to-[#B8860B]"
        />

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-[72px]">
          <div className="grid grid-cols-1 lg:grid-cols-[1.12fr_0.88fr] gap-10 lg:gap-12 items-start">
            {/* Left: Campaign Launch Editorial */}
            <div className="space-y-6 lg:pt-4">
              <div className="flex flex-wrap items-center gap-2 text-xs tracking-[0.06em] uppercase text-[#FDE68A]">
                <span className="font-semibold">
                  {activeSchools.length > 1
                    ? selectedSchoolObj?.name || settings.parentCommitteeName
                    : settings.branchName || selectedSchoolObj?.name || settings.parentCommitteeName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedContest.code || 'ĐỢT THI TRỰC TUYẾN'}</span>
                <span aria-hidden="true">·</span>
                <span className={isContestOpen ? 'text-[#86EFAC] font-semibold' : 'text-[#FCA5A5] font-semibold'}>
                  {isContestOpen ? 'Đang mở đăng ký & thi' : 'Đã tạm khóa cổng thi'}
                </span>
              </div>

              <h1
                className="text-[28px] sm:text-[36px] lg:text-[42px] font-bold leading-[1.2] tracking-[-0.02em] text-white text-balance"
                style={{ fontFamily: 'var(--font-roboto)' }}
              >
                {selectedContest.title}
              </h1>

              <p className="text-[15px] sm:text-base text-[#F5EFE6]/90 leading-relaxed max-w-[62ch]">
                {selectedContest.launchSummary || selectedContest.subtitle}
              </p>

              {/* Key contest metrics */}
              <div className="grid grid-cols-3 gap-4 sm:gap-6 pt-5 border-t border-[#FDE047]/25 max-w-[540px]">
                <div>
                  <div className="text-[24px] sm:text-[28px] font-bold font-mono tabular-nums text-[#FDE047] leading-none">
                    {selectedContest.totalQuestions}
                  </div>
                  <div className="text-xs text-[#F5EFE6]/80 mt-1.5">Câu hỏi đánh giá</div>
                </div>
                <div>
                  <div className="text-[24px] sm:text-[28px] font-bold font-mono tabular-nums text-[#FDE047] leading-none">
                    {durationMinutes}p
                  </div>
                  <div className="text-xs text-[#F5EFE6]/80 mt-1.5">Tính giờ khi vào thi</div>
                </div>
                <div>
                  <div className="text-[24px] sm:text-[28px] font-bold font-mono tabular-nums text-[#FDE047] leading-none">
                    {selectedContest.maxScore}
                  </div>
                  <div className="text-xs text-[#F5EFE6]/80 mt-1.5">Thang điểm tối đa</div>
                </div>
              </div>

              {/* Date window & secondary CTAs */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2 text-xs text-[#F5EFE6]/85">
                {(selectedContest.startDateLabel || selectedContest.endDateLabel) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#FDE047]" />
                    <span>
                      Thời gian triển khai:{' '}
                      <strong className="text-white">
                        {[selectedContest.startDateLabel, selectedContest.endDateLabel]
                          .filter(Boolean)
                          .join(' – ')}
                      </strong>
                    </span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#FDE047]" />
                  <span>{FORM_TEMPLATE_LABELS[selectedContest.formTemplate]}</span>
                </span>
                {deadlineStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      deadlineStatus.level === 'overdue'
                        ? 'text-[#FCA5A5]'
                        : 'text-[#FDE047]'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>
                      {deadlineStatus.level === 'overdue'
                        ? `Đã quá hạn cuối: ${deadlineStatus.formatted}`
                        : `Hạn cuối nộp bài: ${deadlineStatus.formatted}`}
                    </span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#noi-dung-trien-khai"
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#FDE68A] border border-[#FDE047]/45 hover:bg-white/10 rounded-lg transition-colors"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Xem nội dung triển khai</span>
                </a>
                <button
                  type="button"
                  onClick={onGoMine}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Tra cứu & In phiếu dự thi</span>
                </button>
              </div>
            </div>

            {/* Right: Integrated Registration & Start Exam Panel */}
            <div
              id="vao-thi"
              className="bg-white text-[#1C1917] rounded-xl border border-[#E5E0D8] shadow-[0_20px_50px_rgba(0,0,0,0.35)] overflow-hidden scroll-mt-20"
            >
              <div className="h-1 bg-gradient-to-r from-[#8F1519] via-[#D4AF37] to-[#8F1519]" />
              <div className="p-6 sm:p-7">
                <div className="flex items-start justify-between gap-3 mb-5">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519]">
                      Đăng ký dự thi trực tuyến
                    </div>
                    <h2 className="text-lg font-bold text-[#1C1917] mt-0.5">
                      Điền thông tin để vào thi
                    </h2>
                    <p className="text-xs text-[#57534E] mt-1">
                      Thời gian đếm ngược <strong>{durationMinutes} phút</strong> chỉ bắt đầu khi bạn
                      nhấn <strong>Bắt đầu vào thi</strong>.
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0">
                    {isContestOpen ? (
                      <Clock className="w-5 h-5 text-[#8F1519]" />
                    ) : (
                      <Lock className="w-5 h-5 text-[#8F1519]" />
                    )}
                  </div>
                </div>

                {hasActiveTimer && isContestOpen && (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                    <span>Bạn đang có một lượt làm bài đang tính giờ.</span>
                    <button
                      type="button"
                      onClick={onResumeExam}
                      className="font-semibold underline shrink-0 cursor-pointer"
                    >
                      Tiếp tục làm bài
                    </button>
                  </div>
                )}

                {!isContestOpen ? (
                  <div className="space-y-4 py-4">
                    <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] leading-relaxed">
                      <div className="font-semibold mb-1">Cổng thi hiện đang tạm khóa</div>
                      <p className="text-xs">
                        {selectedContest.lockMessage ||
                          settings.examLockMessage ||
                          'Đợt tổ chức thi hiện đã kết thúc hoặc chưa mở tiếp nhận.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onGoMine}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg transition-colors cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Kiểm tra kết quả & In phiếu dự thi</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleStartClick} className="space-y-4">
                    {deadlineStatus && (
                      <div
                        className={`flex items-start gap-2 text-xs rounded-lg border px-3.5 py-2.5 leading-relaxed ${
                          deadlineStatus.level === 'overdue'
                            ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                            : deadlineStatus.level === 'urgent'
                              ? 'bg-[#FFF7ED] border-[#FDBA74] text-[#9A3412]'
                              : 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
                        }`}
                      >
                        <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          {deadlineStatus.level === 'overdue'
                            ? `Đã quá hạn cuối nộp bài (${deadlineStatus.formatted}).`
                            : `Hạn cuối nộp bài: ${deadlineStatus.formatted} (còn ${deadlineStatus.remainingLabel}).`}
                        </span>
                      </div>
                    )}

                    {formError && (
                      <div className="space-y-2 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-3">
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span className="leading-relaxed">{formError}</span>
                        </div>
                        {blockedSubmission && (
                          <button
                            type="button"
                            onClick={() => onOpenExistingSubmission(blockedSubmission)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Xem kết quả & In phiếu của đồng chí</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                        Họ và tên <span className="text-[#8F1519]">*</span>
                      </label>
                      <input
                        type="text"
                        value={info.fullName}
                        onChange={(e) => {
                          setInfo((p) => ({ ...p, fullName: e.target.value }));
                          if (blockedSubmission) {
                            setBlockedSubmission(null);
                            setFormError(null);
                          }
                        }}
                        placeholder="Ví dụ: Nguyễn Văn An"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519]"
                      />
                    </div>

                    {activeSchools.length > 1 && (
                      <div>
                        <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                          Trường / Đảng bộ <span className="text-[#8F1519]">*</span>
                        </label>
                        <select
                          value={selectedSchoolId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const nextSchool = activeSchools.find((s) => s.id === nextId);
                            const nextBranches = branchConfigs.filter(
                              (b) => b.schoolId === nextId && b.isActive !== false
                            );
                            const firstBr = nextBranches[0];
                            setInfo((p) => ({
                              ...p,
                              schoolId: nextId,
                              schoolName: nextSchool?.name || '',
                              branchId: firstBr?.id || '',
                              partyCell: firstBr?.name || '',
                            }));
                            setBlockedSubmission(null);
                            setFormError(null);
                          }}
                          className="w-full px-3 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519]"
                        >
                          {activeSchools.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                          Chức vụ, đơn vị công tác
                        </label>
                        <input
                          type="text"
                          value={info.positionUnit}
                          onChange={(e) => setInfo((p) => ({ ...p, positionUnit: e.target.value }))}
                          placeholder="Giáo viên / Cán bộ"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1C1917] mb-1">
                          Chi bộ / Đơn vị <span className="text-[#8F1519]">*</span>
                        </label>
                        {branchOptionNames.length > 0 ? (
                          <select
                            value={
                              branchOptionNames.includes(info.partyCell)
                                ? info.partyCell
                                : '__custom__'
                            }
                            onChange={(e) => {
                              if (e.target.value !== '__custom__') {
                                const foundCfg = selectedSchoolBranchConfigs.find(
                                  (b) => b.name === e.target.value
                                );
                                setInfo((p) => ({
                                  ...p,
                                  partyCell: e.target.value,
                                  branchId: foundCfg?.id || '',
                                }));
                              } else {
                                setInfo((p) => ({ ...p, partyCell: '', branchId: '' }));
                              }
                            }}
                            className="w-full px-3 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519]"
                          >
                            {branchOptionNames.map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                            <option value="__custom__">Đơn vị khác...</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={info.partyCell}
                            onChange={(e) =>
                              setInfo((p) => ({ ...p, partyCell: e.target.value, branchId: '' }))
                            }
                            className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D0C6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8F1519]/20 focus:border-[#8F1519]"
                          />
                        )}
                      </div>
                    </div>

                    {branchOptionNames.length > 0 && !branchOptionNames.includes(info.partyCell) && (
                      <input
                        type="text"
                        value={info.partyCell}
                        onChange={(e) =>
                          setInfo((p) => ({ ...p, partyCell: e.target.value, branchId: '' }))
                        }
                        placeholder="Nhập tên chi bộ / đơn vị..."
                        className="w-full px-3.5 py-2 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519]"
                      />
                    )}

                    {isParty36 && (
                      <div className="pt-2 border-t border-[#F0ECE4] space-y-2.5">
                        <div className="text-xs font-semibold text-[#1C1917]">
                          Hình thức tham gia học tập, quán triệt{' '}
                          <span className="text-[#8F1519]">*</span>
                        </div>

                        <label className="flex items-start gap-2.5 text-xs text-[#292524] cursor-pointer leading-relaxed">
                          <input
                            type="checkbox"
                            checked={info.studyProvincialConf}
                            onChange={(e) =>
                              setInfo((p) => ({ ...p, studyProvincialConf: e.target.checked }))
                            }
                            className="mt-0.5 w-4 h-4 accent-[#8F1519]"
                          />
                          <span>
                            Hội nghị trực tiếp/trực tuyến của Ban Thường vụ Tỉnh ủy ngày 24/12/2026
                          </span>
                        </label>
                        {info.studyProvincialConf && (
                          <input
                            type="text"
                            value={info.studyProvincialLocation}
                            onChange={(e) =>
                              setInfo((p) => ({ ...p, studyProvincialLocation: e.target.value }))
                            }
                            placeholder={`Điểm cầu tham dự (vd: Hội trường ${settings.reportPlace})`}
                            className="w-full px-3 py-2 text-xs border border-[#D6D0C6] rounded-md focus:outline-none focus:border-[#8F1519]"
                          />
                        )}

                        <label className="flex items-start gap-2.5 text-xs text-[#292524] cursor-pointer leading-relaxed">
                          <input
                            type="checkbox"
                            checked={info.studyLocalConf}
                            onChange={(e) =>
                              setInfo((p) => ({ ...p, studyLocalConf: e.target.checked }))
                            }
                            className="mt-0.5 w-4 h-4 accent-[#8F1519]"
                          />
                          <span>Hội nghị của cấp ủy địa phương, cơ quan</span>
                        </label>
                        {info.studyLocalConf && (
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={info.studyLocalTime}
                              onChange={(e) =>
                                setInfo((p) => ({ ...p, studyLocalTime: e.target.value }))
                              }
                              placeholder="Thời gian học"
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded-md"
                            />
                            <input
                              type="text"
                              value={info.studyLocalLocation}
                              onChange={(e) =>
                                setInfo((p) => ({ ...p, studyLocalLocation: e.target.value }))
                              }
                              placeholder="Địa điểm"
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded-md"
                            />
                          </div>
                        )}

                        <label className="flex items-start gap-2.5 text-xs text-[#292524] cursor-pointer leading-relaxed">
                          <input
                            type="checkbox"
                            checked={info.studyMakeupOrOther}
                            onChange={(e) =>
                              setInfo((p) => ({ ...p, studyMakeupOrOther: e.target.checked }))
                            }
                            className="mt-0.5 w-4 h-4 accent-[#8F1519]"
                          />
                          <span>Hình thức khác / học bù do chi bộ, đảng ủy tổ chức</span>
                        </label>
                        {info.studyMakeupOrOther && (
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={info.studyMakeupTime}
                              onChange={(e) =>
                                setInfo((p) => ({ ...p, studyMakeupTime: e.target.value }))
                              }
                              placeholder="Thời gian học"
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded-md"
                            />
                            <input
                              type="text"
                              value={info.studyMakeupLocation}
                              onChange={(e) =>
                                setInfo((p) => ({ ...p, studyMakeupLocation: e.target.value }))
                              }
                              placeholder="Địa điểm"
                              className="w-full px-2.5 py-1.5 text-xs border border-[#D6D0C6] rounded-md"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={checkingDuplicate}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <span>
                        {checkingDuplicate
                          ? 'Đang kiểm tra hồ sơ dự thi...'
                          : `Bắt đầu vào thi (${durationMinutes} phút)`}
                      </span>
                      {!checkingDuplicate && <ArrowRight className="w-4 h-4" />}
                    </button>

                    <p className="text-[11px] text-center text-[#78716C] leading-relaxed">
                      Mỗi đảng viên chỉ thi 01 lần cho mỗi đợt; chỉ được sửa bài khi quản trị viên
                      / Chi ủy trả lại yêu cầu bổ sung.
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MULTI-CONTEST SELECTOR (when > 1 contest exists) */}
      {visibleContests.length > 1 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519]">
                Các đợt thi đang triển khai
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#1C1917] mt-0.5">
                Chọn cuộc thi tham gia
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleContests.map((c) => {
              const active = c.id === selectedContest.id;
              const open =
                c.id === 'default_party_36' ? settings.isExamOpen !== false && c.isOpen : c.isOpen;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectContest(c.id)}
                  className={`text-left p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-white border-[#8F1519] shadow-[0_6px_20px_rgba(143,21,25,0.08)]'
                      : 'bg-white border-[#E5E0D8] hover:border-[#C7BFAF]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#78716C] mb-1.5">
                      <span className="font-mono">{c.code || 'CUỘC THI'}</span>
                      <span className={open ? 'text-[#166534] font-semibold' : 'text-[#991B1B] font-semibold'}>
                        {open ? 'Đang mở' : 'Đã khóa'}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#1C1917] leading-snug line-clamp-2">
                      {c.title}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#57534E] pt-2 border-t border-[#F0ECE4] tabular-nums">
                    <span>
                      {c.totalQuestions} câu · {c.durationMinutes} phút
                    </span>
                    <span className={active ? 'text-[#8F1519] font-semibold' : ''}>
                      {active ? 'Đang chọn' : 'Chọn thi →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* NỘI DUNG TRIỂN KHAI CUỘC THI */}
      <section
        id="noi-dung-trien-khai"
        className="max-w-[1280px] mx-auto px-4 sm:px-6 py-14 sm:py-16 scroll-mt-16"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-10 lg:gap-14 items-start">
          {/* Left: Implementation plan & rules */}
          <div className="space-y-8">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519] mb-1.5">
                Nội dung triển khai
              </p>
              <h2 className="text-2xl sm:text-[28px] font-bold text-[#1C1917] leading-snug">
                Mục đích, căn cứ và thể lệ cuộc thi
              </h2>
              <p className="text-sm text-[#44403C] leading-relaxed mt-3 max-w-[65ch]">
                {selectedContest.launchSummary}
              </p>
            </div>

            {docLines.length > 0 && (
              <div className="border-t border-[#E5E0D8] pt-6">
                <h3 className="text-base font-bold text-[#1C1917] mb-3.5 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#8F1519]" />
                  <span>Căn cứ văn bản chỉ đạo</span>
                </h3>
                <ul className="space-y-2.5">
                  {docLines.map((line, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3 text-sm text-[#292524] leading-relaxed"
                    >
                      <span className="font-mono text-xs font-bold text-[#8F1519] mt-1 shrink-0 tabular-nums">
                        {String(i + 1).padStart(2, '0')}.
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {ruleLines.length > 0 && (
              <div className="border-t border-[#E5E0D8] pt-6">
                <h3 className="text-base font-bold text-[#1C1917] mb-3.5 flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#8F1519]" />
                  <span>Thể lệ & hướng dẫn làm bài</span>
                </h3>
                <div className="space-y-2.5">
                  {ruleLines.map((line, i) => (
                    <p key={i} className="text-sm text-[#292524] leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Exam Structure & Scoring Rubric */}
          <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D8] bg-[#FAF8F5]">
              <h3 className="text-base font-bold text-[#1C1917]">
                Cấu trúc đề thi & biểu mẫu áp dụng
              </h3>
              <p className="text-xs text-[#57534E] mt-0.5">
                {FORM_TEMPLATE_LABELS[selectedContest.formTemplate]}
              </p>
            </div>
            <div className="divide-y divide-[#F0ECE4]">
              {sectionSummary.map((sec, idx) => (
                <div key={sec.id} className="px-6 py-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1C1917] leading-snug">
                      {idx + 1}. {sec.title}
                    </div>
                    <div className="text-xs text-[#78716C] mt-1">
                      {sec.types.map((t) => QUESTION_TYPE_LABELS[t]).join(' · ')}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-sm font-bold text-[#8F1519]">{sec.count} câu</div>
                    {!isParty36 && (
                      <div className="text-[11px] text-[#78716C]">{sec.totalPts} điểm</div>
                    )}
                  </div>
                </div>
              ))}
              {isParty36 && (
                <div className="px-6 py-4 bg-[#FAF8F5]/60 text-xs text-[#44403C] space-y-1.5">
                  <div className="font-semibold text-[#1C1917] flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#8F1519]" />
                    <span>Barem đánh giá 100 điểm (theo QĐ 353-QĐ/TU):</span>
                  </div>
                  <div className="flex justify-between tabular-nums">
                    <span>• Tham gia học tập, quán triệt</span>
                    <strong>50 điểm</strong>
                  </div>
                  <div className="flex justify-between tabular-nums">
                    <span>• Nhận thức (Trắc nghiệm & Liên hệ vận dụng)</span>
                    <strong>40 điểm</strong>
                  </div>
                  <div className="flex justify-between tabular-nums">
                    <span>• Tuyên truyền văn bản của Đảng cho Nhân dân</span>
                    <strong>10 điểm</strong>
                  </div>
                </div>
              )}
              {!isParty36 && (
                <div className="px-6 py-4 bg-[#FAF8F5]/60 flex items-center justify-between text-xs text-[#44403C] tabular-nums">
                  <span>
                    Điểm đạt: <strong>{selectedContest.passScore}</strong> · Xếp loại Tốt:{' '}
                    <strong>{selectedContest.goodScore}+</strong>
                  </span>
                  <span>
                    Tổng: <strong className="text-[#8F1519]">{selectedContest.maxScore} điểm</strong>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4-STEP PARTICIPATION TIMELINE */}
      <section className="border-y border-[#E5E0D8] bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 sm:py-14">
          <div className="mb-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8F1519] mb-1">
              Quy trình thực hiện
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#1C1917]">
              4 bước hoàn thành và in phiếu dự thi
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01',
                title: 'Đăng ký thông tin',
                desc: 'Điền đầy đủ họ tên, chi bộ/đơn vị và hình thức học tập ngay tại khung đăng ký trên Trang chủ.',
              },
              {
                num: '02',
                title: 'Vào thi & tính giờ',
                desc: `Nhấn “Bắt đầu vào thi” để mở đề thi riêng biệt. Đồng hồ ${durationMinutes} phút bắt đầu đếm ngược từ thời điểm này.`,
              },
              {
                num: '03',
                title: 'Nộp bài & chấm điểm',
                desc: 'Hệ thống chấm tự động phần trắc nghiệm ngay sau khi nộp và chuyển Cấp ủy chấm điểm, xác nhận.',
              },
              {
                num: '04',
                title: 'Tra cứu & in phiếu',
                desc: 'Xem điểm chi tiết, đối chiếu đáp án và in trực tiếp phiếu dự thi đã chấm ra khổ A4 hoặc tải file Word.',
              },
            ].map((step) => (
              <div key={step.num} className="space-y-2 border-t-2 border-[#8F1519]/80 pt-4">
                <div className="text-2xl font-bold font-mono tabular-nums text-[#8F1519]">
                  {step.num}
                </div>
                <h3 className="text-base font-bold text-[#1C1917]">{step.title}</h3>
                <p className="text-sm text-[#57534E] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* QUICK RESULT LOOKUP & PRINT GRADED FORM */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-lg sm:text-xl font-bold text-[#1C1917]">
              Tra cứu kết quả bài thi & in phiếu dự thi đã chấm
            </h2>
            <p className="text-sm text-[#57534E]">
              Nhập họ tên hoặc mã phiếu dự thi để xem điểm chi tiết, đối chiếu đáp án và in phiếu
              A4 hoặc tải file Word.
            </p>
            {mySubmission && (
              <div className="pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#166534]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Bài gần nhất trên thiết bị: <strong>{mySubmission.fullName}</strong> —{' '}
                  {mySubmission.status === 'returned'
                    ? 'Chi ủy trả lại yêu cầu bổ sung'
                    : mySubmission.isGraded
                      ? `Chi ủy đã chấm: ${mySubmission.totalScore}/${selectedContest.maxScore} điểm`
                      : 'Chờ Chi ủy chấm'}
                </span>
                {mySubmission.isGraded && mySubmission.status !== 'returned' && (
                  <button
                    type="button"
                    onClick={onGoMine}
                    className="inline-flex items-center gap-1 font-semibold text-[#8F1519] underline cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>In phiếu đánh giá</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <form
            onSubmit={handleLookupSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto lg:min-w-[440px]"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lookupText}
                onChange={(e) => setLookupText(e.target.value)}
                placeholder="Nhập họ tên hoặc mã phiếu..."
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519]"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Tra cứu & In phiếu</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
