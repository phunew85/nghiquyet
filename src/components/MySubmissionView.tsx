import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileText,
  Lock,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { gradeAnswers, QUESTION_GROUPS, QUESTIONS, TOTAL_QUESTIONS } from '../data/questions';
import { formatTimestampVi, getClassificationLabel } from '../lib/stats';
import { EvaluationSubmission, ReportSettings } from '../types';

interface MySubmissionViewProps {
  settings: ReportSettings;
  submission: EvaluationSubmission | null;
  loading: boolean;
  onEdit: () => void;
  onStartNew: () => void;
  onRequestAdminPrint: () => void;
}

export function MySubmissionView({
  settings,
  submission,
  loading,
  onEdit,
  onStartNew,
  onRequestAdminPrint,
}: MySubmissionViewProps) {
  if (loading) {
    return (
      <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#57534E]">
        Đang tải dữ liệu phiếu đánh giá...
      </div>
    );
  }

  if (!submission) {
    return (
      <div className="max-w-[680px] mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-10">
          <FileText className="w-10 h-10 mx-auto text-[#8F1519] mb-4" />
          <h1 className="text-xl font-bold text-[#1C1917] mb-2">Chưa có phiếu đánh giá nào</h1>
          <p className="text-sm text-[#57534E] mb-6">
            Đồng chí chưa nộp Phiếu đánh giá nhận thức trên thiết bị này cho{' '}
            {settings.studyBatchLabel}.
          </p>
          <button
            type="button"
            onClick={onEdit}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors cursor-pointer"
          >
            Bắt đầu làm bài ngay
          </button>
        </div>
      </div>
    );
  }

  const summary = gradeAnswers(submission.answers || {});
  const isReturned = submission.status === 'returned';
  const isResubmitted =
    submission.status === 'submitted' && !submission.isGraded && (submission.returnCount ?? 0) > 0;
  const returnedAtText = formatTimestampVi(submission.returnedAt);

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E0D8] pb-5">
        <div>
          <div className="text-xs text-[#57534E] mb-1">
            {submission.partyCell} · {settings.parentCommitteeName}
          </div>
          <h1 className="text-2xl font-bold text-[#1C1917]">{submission.fullName}</h1>
          <p className="text-sm text-[#57534E] mt-0.5">{submission.positionUnit || 'Đảng viên'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {submission.status !== 'confirmed' && (
            <button
              type="button"
              onClick={onEdit}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md cursor-pointer ${
                isReturned
                  ? 'text-white bg-[#B45309] hover:bg-[#92400E]'
                  : 'text-[#1C1917] bg-white border border-[#D6D0C6] hover:bg-[#F5F2ED]'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>{isReturned ? 'Bổ sung & nộp lại' : 'Chỉnh sửa'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onStartNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#57534E] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-md cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Bài mới</span>
          </button>
          <button
            type="button"
            onClick={onRequestAdminPrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>In phiếu (Quản trị)</span>
          </button>
        </div>
      </div>

      {isReturned && (
        <div className="bg-[#FFFBEB] border border-[#F59E0B] rounded-lg p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
            <div className="space-y-1.5 min-w-0">
              <div className="text-sm font-bold text-[#92400E]">
                Phiếu bị trả lại — Yêu cầu bổ sung và nộp lại
                {(submission.returnCount ?? 0) > 1 ? ` (Lần ${submission.returnCount})` : ''}
              </div>
              {returnedAtText && (
                <div className="text-xs text-[#A16207]">Thời điểm trả lại: {returnedAtText}</div>
              )}
              <div className="text-sm text-[#78350F] leading-relaxed whitespace-pre-wrap">
                <strong className="font-semibold">Lý do / Yêu cầu từ Cấp ủy:</strong>{' '}
                {submission.returnReason || 'Phiếu chưa đạt yêu cầu quy định, đề nghị kiểm tra và bổ sung.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onEdit}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-md cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Bổ sung & nộp lại ngay</span>
          </button>
        </div>
      )}

      {isResubmitted && (
        <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-4 py-3 flex items-start gap-2.5 text-sm text-[#1E40AF]">
          <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <span>
            Đồng chí đã bổ sung và nộp lại phiếu sau yêu cầu trước đó. Phiếu đang chờ Cấp ủy kiểm
            tra, chấm điểm lại.
          </span>
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
          <div className="text-xs text-[#57534E] mb-1">Trắc nghiệm</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
            {summary.totalCorrect}/{TOTAL_QUESTIONS}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums mt-0.5">
            Đạt {summary.accuracyPercent}%
          </div>
        </div>
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
          <div className="text-xs text-[#57534E] mb-1">Tổng điểm Phần 3</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#8F1519]">
            {isReturned
              ? 'Cần bổ sung'
              : submission.isGraded
                ? `${submission.totalScore}/100`
                : 'Chờ chấm'}
          </div>
          <div className="text-xs text-[#78716C] mt-0.5">
            {isReturned
              ? 'Vui lòng sửa và nộp lại'
              : submission.isGraded
                ? `HT: ${submission.scoreStudy} · NT: ${submission.scoreAwareness} · TT: ${submission.scorePropaganda}`
                : 'Cấp ủy đang tổng hợp'}
          </div>
        </div>
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
          <div className="text-xs text-[#57534E] mb-1">Xếp loại</div>
          <div className="text-lg font-bold text-[#1C1917] mt-1">
            {isReturned
              ? 'Chờ bổ sung'
              : submission.isGraded
                ? getClassificationLabel(submission.classification)
                : 'Chưa xếp loại'}
          </div>
        </div>
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-5">
          <div className="text-xs text-[#57534E] mb-1">Trạng thái phiếu</div>
          <div
            className={`text-lg font-bold mt-1 ${
              isReturned
                ? 'text-[#B45309]'
                : submission.isConfirmed
                  ? 'text-[#166534]'
                  : isResubmitted
                    ? 'text-[#1D4ED8]'
                    : 'text-[#1C1917]'
            }`}
          >
            {isReturned
              ? 'Trả lại bổ sung'
              : submission.isConfirmed
                ? 'Đã xác nhận'
                : isResubmitted
                  ? 'Đã nộp lại'
                  : 'Chưa xác nhận'}
          </div>
        </div>
      </div>

      {/* Breakdown by document group */}
      <div className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E0D8]">
          <h2 className="text-base font-semibold text-[#1C1917]">
            Kết quả kiểm tra trắc nghiệm theo từng nhóm văn bản
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#FAF8F5] text-left text-xs text-[#57534E] border-b border-[#E5E0D8]">
                <th className="py-3 px-6 font-medium">Nhóm văn bản</th>
                <th className="py-3 px-4 font-medium text-right">Số câu</th>
                <th className="py-3 px-4 font-medium text-right">Trả lời đúng</th>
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

      {/* Review answers */}
      <div className="bg-white border border-[#E5E0D8] rounded-lg overflow-hidden">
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
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#57534E]">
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
    </div>
  );
}
