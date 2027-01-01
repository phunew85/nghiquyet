import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Edit3,
  FileDown,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { gradeAnswers, QUESTION_GROUPS, QUESTIONS, TOTAL_QUESTIONS } from '../data/questions';
import { QUESTION_TYPE_LABELS } from '../lib/contests';
import { searchSubmissionsPublic } from '../lib/firestoreService';
import { formatTimestampVi, getClassificationLabel } from '../lib/stats';
import { exportEvaluationFormDocx } from '../lib/wordExport';
import { Contest, EvaluationSubmission, ReportSettings } from '../types';
import { EvaluationFormPrint } from './print/EvaluationFormPrint';
import { GenericExamFormPrint } from './print/GenericExamFormPrint';

interface MySubmissionViewProps {
  settings: ReportSettings;
  contests: Contest[];
  submission: EvaluationSubmission | null;
  loading: boolean;
  initialSearchKeyword?: string;
  onSelectSubmission: (sub: EvaluationSubmission) => void;
  onRefresh: () => void;
  onEdit: () => void;
  onGoHome: () => void;
  onStartNew: () => void;
}

export function MySubmissionView({
  settings,
  contests,
  submission,
  loading,
  initialSearchKeyword = '',
  onSelectSubmission,
  onRefresh,
  onEdit,
  onGoHome,
  onStartNew,
}: MySubmissionViewProps) {
  const [searchInput, setSearchInput] = useState(initialSearchKeyword);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<EvaluationSubmission[] | null>(null);
  const [previewPrint, setPreviewPrint] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [wordError, setWordError] = useState<string | null>(null);

  const runSearch = async (kw: string) => {
    const cleaned = kw.trim();
    if (!cleaned) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const found = await searchSubmissionsPublic(cleaned);
      setSearchResults(found);
      if (found.length === 1) {
        onSelectSubmission(found[0]);
      }
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (initialSearchKeyword.trim()) {
      setSearchInput(initialSearchKeyword);
      void runSearch(initialSearchKeyword);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearchKeyword]);

  const handleExportWord = async () => {
    if (!submission) return;
    setWordError(null);
    setExportingWord(true);
    try {
      await exportEvaluationFormDocx(submission, settings);
    } catch {
      setWordError('Không thể tạo file Word (.docx). Vui lòng thử lại hoặc dùng nút In / Lưu PDF (A4).');
    } finally {
      setExportingWord(false);
    }
  };

  const matchedContest = submission
    ? contests.find((c) => c.id === (submission.contestId || 'default_party_36')) || contests[0]
    : contests[0];
  const isCustomContest =
    submission?.formTemplate === 'standard_exam' ||
    submission?.formTemplate === 'survey_assessment';

  // Inline printable A4 view for the contestant's own graded exam sheet!
  if (previewPrint && submission) {
    return (
      <div className="print-section-root py-6">
        <div className="no-print max-w-[960px] mx-auto px-4 mb-5">
          <div className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPreviewPrint(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại kết quả</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              {!isCustomContest && (
                <button
                  type="button"
                  disabled={exportingWord}
                  onClick={handleExportWord}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{exportingWord ? 'Đang tạo...' : 'Tải file Word (.docx)'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>In / Lưu PDF (A4)</span>
              </button>
            </div>
          </div>
          {wordError && (
            <p className="text-xs text-[#B91C1C] mt-2">{wordError}</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] mt-2">
            <span>
              {submission.isGraded
                ? 'Đang xem phiếu đánh giá đã có điểm, nhận xét và xác nhận của Chi ủy.'
                : 'Bản lưu phiếu (Chi ủy chưa chấm điểm — phần chấm điểm để trống).'}
            </span>
            <span>
              Khi in chọn khổ <strong>A4</strong>, tỷ lệ <strong>100%</strong>, lề{' '}
              <strong>Không (None)</strong> và tắt <strong>Headers and footers</strong>.
            </span>
          </div>
        </div>

        <div className="print-only-container doc-sheet-wrapper max-w-[960px] mx-auto px-2 sm:px-4">
          <div className="doc-preview-desk">
            {isCustomContest && matchedContest ? (
              <GenericExamFormPrint
                submission={submission}
                contest={matchedContest}
                settings={settings}
              />
            ) : (
              <EvaluationFormPrint submission={submission} settings={settings} />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Public lookup bar for checking results on any device */}
      <section className="bg-white border border-[#E5E0D8] rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#1C1917]">
              Tra cứu kết quả bài thi & in phiếu dự thi đã chấm
            </h2>
            <p className="text-xs text-[#57534E]">
              Nhập họ tên thí sinh, tên chi bộ hoặc mã phiếu dự thi để kiểm tra điểm và in A4.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(searchInput);
            }}
            className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[360px]"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Họ tên hoặc mã phiếu..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#D6D0C6] rounded-lg focus:outline-none focus:border-[#8F1519]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {searching ? 'Đang tìm...' : 'Tra cứu'}
            </button>
          </form>
        </div>

        {searchResults && (
          <div className="pt-2 border-t border-[#F0ECE4]">
            {searchResults.length === 0 ? (
              <div className="text-xs text-[#991B1B]">
                Không tìm thấy bài thi phù hợp với từ khóa “{searchInput}”.
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#57534E]">
                  Tìm thấy {searchResults.length} phiếu:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {searchResults.map((r) => {
                    const rReturned = r.status === 'returned';
                    const rGraded = r.isGraded && !rReturned;
                    return (
                      <div
                        key={r.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-xs transition-colors ${
                          submission?.id === r.id
                            ? 'bg-[#FEF2F2] border-[#8F1519]'
                            : 'bg-[#FAF8F5] border-[#E5E0D8] hover:border-[#C7BFAF]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectSubmission(r)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-bold text-[#1C1917] truncate">{r.fullName}</div>
                          <div className="text-[#57534E] mt-0.5 tabular-nums flex flex-wrap items-center gap-x-1.5">
                            <span>{r.partyCell}</span>
                            <span>·</span>
                            {rReturned ? (
                              <span className="font-semibold text-[#B45309]">Trả lại bổ sung</span>
                            ) : rGraded ? (
                              <span className="font-semibold text-[#166534]">
                                {r.totalScore} điểm ({getClassificationLabel(r.classification)})
                                {r.isConfirmed ? ' · Đã xác nhận' : ''}
                              </span>
                            ) : (
                              <span>Chờ Chi ủy chấm</span>
                            )}
                          </div>
                        </button>
                        {rGraded && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectSubmission(r);
                              setPreviewPrint(true);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-md cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>In phiếu</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {loading && (
        <div className="text-center py-12 text-sm text-[#57534E]">
          Đang tải dữ liệu phiếu dự thi...
        </div>
      )}

      {!loading && !submission && (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-10 text-center max-w-[680px] mx-auto">
          <FileText className="w-10 h-10 mx-auto text-[#8F1519] mb-4" />
          <h1 className="text-xl font-bold text-[#1C1917] mb-2">Chưa có phiếu dự thi nào</h1>
          <p className="text-sm text-[#57534E] mb-6">
            Hãy nhập họ tên/mã phiếu ở khung tra cứu phía trên, hoặc quay về Trang chủ để đăng ký
            và bắt đầu làm bài thi.
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-lg cursor-pointer"
          >
            Về Trang chủ vào thi
          </button>
        </div>
      )}

      {!loading && submission && (() => {
        const summary = gradeAnswers(submission.answers || {});
        const isReturned = submission.status === 'returned';
        const isResubmitted =
          submission.status === 'submitted' &&
          !submission.isGraded &&
          (submission.returnCount ?? 0) > 0;
        const returnedAtText = formatTimestampVi(submission.returnedAt);
        const maxPts = isCustomContest && matchedContest ? matchedContest.maxScore : 100;

        return (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E0D8] pb-5">
              <div>
                <div className="text-xs text-[#57534E] mb-1">
                  {submission.partyCell} · {settings.parentCommitteeName}
                  {submission.contestTitle ? ` · ${submission.contestTitle}` : ''}
                </div>
                <h1 className="text-2xl font-bold text-[#1C1917]">{submission.fullName}</h1>
                <p className="text-xs text-[#78716C] mt-1 font-mono">
                  Mã phiếu: {submission.id}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isReturned && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer text-white bg-[#B45309] hover:bg-[#92400E]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Bổ sung & nộp lại</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] bg-white border border-[#D6D0C6] hover:bg-[#F5F2ED] rounded-lg cursor-pointer"
                  title="Tải lại kết quả chấm mới nhất từ Chi ủy"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Làm mới</span>
                </button>
                <button
                  type="button"
                  onClick={onStartNew}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#57534E] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Bài mới</span>
                </button>
                {!isCustomContest && (
                  <button
                    type="button"
                    disabled={exportingWord}
                    onClick={handleExportWord}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>{exportingWord ? 'Đang tạo...' : 'Tải Word'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreviewPrint(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                    submission.isGraded && !isReturned
                      ? 'text-white bg-[#8F1519] hover:bg-[#6E0B0F]'
                      : 'text-[#1C1917] bg-white border border-[#D6D0C6] hover:bg-[#F5F2ED]'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>
                    {submission.isGraded && !isReturned
                      ? 'In phiếu đánh giá (A4)'
                      : 'Xem & In bản lưu'}
                  </span>
                </button>
              </div>
            </div>

            {wordError && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs px-4 py-2.5 rounded-lg">
                {wordError}
              </div>
            )}

            {submission.isGraded && !isReturned && (
              <div className="bg-[#F0FDF4] border border-[#86EFAC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-sm text-[#14532D]">
                    <div className="font-bold">
                      {submission.isConfirmed
                        ? 'Chi ủy đã chấm điểm và xác nhận phiếu đánh giá'
                        : 'Chi ủy đã chấm điểm phiếu đánh giá'}
                    </div>
                    <p className="text-xs text-[#166534]">
                      Tổng điểm:{' '}
                      <strong className="font-mono tabular-nums">
                        {submission.totalScore}/{maxPts} điểm
                      </strong>{' '}
                      · Xếp loại: <strong>{getClassificationLabel(submission.classification)}</strong>.
                      Đồng chí có thể in phiếu đánh giá A4 có đầy đủ nhận xét và điểm chấm của Chi ủy.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isCustomContest && (
                    <button
                      type="button"
                      disabled={exportingWord}
                      onClick={handleExportWord}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1E40AF] bg-white border border-[#BFDBFE] hover:bg-[#EFF6FF] rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>{exportingWord ? 'Đang tạo...' : 'Tải Word'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewPrint(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>In phiếu đánh giá (A4)</span>
                  </button>
                </div>
              </div>
            )}

            {!submission.isGraded && !isReturned && (
              <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-[#57534E]">
                  <Clock className="w-4 h-4 text-[#78716C] shrink-0 mt-0.5" />
                  <span>
                    Phiếu đã nộp và đang chờ <strong>Chi ủy chấm điểm</strong>. Đảng viên chỉ được
                    sửa lại bài thi khi quản trị viên / Chi ủy trả lại yêu cầu bổ sung.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D0C6] hover:bg-[#F5F2ED] rounded-md cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Kiểm tra kết quả</span>
                </button>
              </div>
            )}

            {isReturned && (
              <div className="bg-[#FFFBEB] border border-[#F59E0B] rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div className="space-y-1 text-sm text-[#78350F]">
                    <div className="font-bold text-[#92400E]">
                      Phiếu bị trả lại — Yêu cầu bổ sung và nộp lại
                      {returnedAtText ? ` (${returnedAtText})` : ''}
                    </div>
                    <p>{submission.returnReason || 'Đề nghị kiểm tra và bổ sung nội dung.'}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onEdit}
                  className="shrink-0 px-4 py-2 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg cursor-pointer"
                >
                  Bổ sung ngay
                </button>
              </div>
            )}

            {isResubmitted && (
              <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-4 py-3 text-sm text-[#1E40AF]">
                Đồng chí đã nộp lại phiếu sau yêu cầu bổ sung. Phiếu đang chờ Cấp ủy chấm lại.
              </div>
            )}

            {/* Metrics */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
                <div className="text-xs text-[#57534E] mb-1">
                  {isCustomContest ? 'Đã trả lời' : 'Trắc nghiệm'}
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
                  {isCustomContest
                    ? `${submission.answeredCount}/${matchedContest?.totalQuestions ?? 0}`
                    : `${summary.totalCorrect}/${TOTAL_QUESTIONS}`}
                </div>
                <div className="text-xs text-[#78716C] tabular-nums mt-0.5">
                  {isCustomContest
                    ? `Điểm tự động: ${submission.autoScore ?? 0}/${submission.maxAutoScore ?? maxPts}`
                    : `Đạt ${summary.accuracyPercent}%`}
                </div>
              </div>
              <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
                <div className="text-xs text-[#57534E] mb-1">Tổng điểm</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#8F1519]">
                  {isReturned
                    ? 'Cần BS'
                    : submission.isGraded
                      ? `${submission.totalScore}/${maxPts}`
                      : 'Chờ chấm'}
                </div>
                <div className="text-xs text-[#78716C] mt-0.5 tabular-nums">
                  {!isCustomContest && submission.isGraded
                    ? `HT: ${submission.scoreStudy} · NT: ${submission.scoreAwareness} · TT: ${submission.scorePropaganda}`
                    : submission.isGraded
                      ? 'Đã chấm hoàn tất'
                      : 'Chờ Cấp ủy chấm'}
                </div>
              </div>
              <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
                <div className="text-xs text-[#57534E] mb-1">Xếp loại</div>
                <div className="text-lg font-bold text-[#1C1917] mt-1">
                  {isReturned
                    ? 'Chờ bổ sung'
                    : submission.isGraded
                      ? getClassificationLabel(submission.classification)
                      : 'Chưa xếp loại'}
                </div>
              </div>
              <div className="bg-white border border-[#E5E0D8] rounded-xl p-5">
                <div className="text-xs text-[#57534E] mb-1">Trạng thái</div>
                <div
                  className={`text-lg font-bold mt-1 ${
                    isReturned
                      ? 'text-[#B45309]'
                      : submission.isConfirmed
                        ? 'text-[#166534]'
                        : 'text-[#1C1917]'
                  }`}
                >
                  {isReturned
                    ? 'Trả lại bổ sung'
                    : submission.isConfirmed
                      ? 'Đã xác nhận'
                      : submission.isGraded
                        ? 'Đã chấm'
                        : 'Chờ chấm'}
                </div>
              </div>
            </div>

            {!isCustomContest && (
              <>
                <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E5E0D8]">
                    <h2 className="text-base font-semibold text-[#1C1917]">
                      Kết quả trắc nghiệm theo từng nhóm văn bản
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-[#FAF8F5] text-left text-xs text-[#57534E] border-b border-[#E5E0D8]">
                          <th className="py-3 px-6 font-medium">Nhóm văn bản</th>
                          <th className="py-3 px-4 font-medium text-right">Số câu</th>
                          <th className="py-3 px-4 font-medium text-right">Đúng</th>
                          <th className="py-3 px-6 font-medium text-right">Tỷ lệ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E0D8]">
                        {QUESTION_GROUPS.map((g) => {
                          const gs = summary.byGroup[g.id];
                          const pct = ((gs.correct / gs.total) * 100).toFixed(1);
                          return (
                            <tr key={g.id}>
                              <td className="py-3 px-6 text-[#1C1917]">{g.shortTitle}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">{gs.total}</td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                                {gs.correct}
                              </td>
                              <td className="py-3 px-6 text-right font-mono tabular-nums">{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#E5E0D8]">
                    <h2 className="text-base font-semibold text-[#1C1917]">
                      Đối chiếu chi tiết bài làm với đáp án chuẩn
                    </h2>
                  </div>
                  <div className="divide-y divide-[#E5E0D8]">
                    {QUESTIONS.map((q) => {
                      const chosen = submission.answers?.[q.id] || '';
                      const isRight = chosen === q.correct;
                      return (
                        <div key={q.id} className="px-6 py-4 flex items-start gap-3">
                          {isRight ? (
                            <CheckCircle2 className="w-4 h-4 text-[#166534] mt-1 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#991B1B] mt-1 shrink-0" />
                          )}
                          <div className="min-w-0 flex-1 text-sm">
                            <div className="text-[#1C1917] leading-relaxed">
                              <span className="font-semibold">
                                Bảng {q.groupId} · Câu {q.number}:
                              </span>{' '}
                              {q.prompt}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-[#57534E]">
                              <span>
                                Đã chọn:{' '}
                                <strong className={isRight ? 'text-[#166534]' : 'text-[#991B1B]'}>
                                  {chosen || 'Bỏ trống'}
                                </strong>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Đáp án đúng: <strong className="text-[#1C1917]">{q.correct}</strong>
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {isCustomContest && matchedContest && (
              <div className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E5E0D8]">
                  <h2 className="text-base font-semibold text-[#1C1917]">
                    Chi tiết bài làm ({matchedContest.title})
                  </h2>
                </div>
                <div className="divide-y divide-[#E5E0D8]">
                  {matchedContest.sections.flatMap((sec) =>
                    sec.questions.map((q) => {
                      const ans = submission.customAnswers?.[q.id] || '';
                      return (
                        <div key={q.id} className="px-6 py-4 text-sm space-y-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="font-medium text-[#1C1917]">
                              Câu {q.number}. {q.prompt}
                            </div>
                            <span className="text-[11px] text-[#78716C] shrink-0">
                              {QUESTION_TYPE_LABELS[q.type]} · {q.points}đ
                            </span>
                          </div>
                          <div className="text-xs text-[#44403C]">
                            Bài làm: <strong>{ans || '(Bỏ trống)'}</strong>
                            {q.type !== 'essay' && q.correctAnswer && (
                              <span className="ml-3 text-[#78716C]">
                                · Đáp án chuẩn: <strong>{q.correctAnswer}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
