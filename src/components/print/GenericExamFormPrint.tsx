import { QUESTION_TYPE_LABELS } from '../../lib/contests';
import { getClassificationLabel } from '../../lib/stats';
import { Contest, EvaluationSubmission, ReportSettings } from '../../types';

interface GenericExamFormPrintProps {
  submission: EvaluationSubmission;
  contest: Contest;
  settings: ReportSettings;
}

export function GenericExamFormPrint({
  submission,
  contest,
  settings,
}: GenericExamFormPrintProps) {
  const customAnswers = submission.customAnswers || {};
  const isGraded = submission.isGraded;
  const maxScore = contest.maxScore || 100;

  return (
    <div className="doc-sheet doc-page-standard" style={{ fontFamily: 'Times New Roman, serif' }}>
      <div className="doc-header-grid flex justify-between items-start gap-4 mb-5">
        <div className="text-center flex-1">
          <div className="text-[11pt] uppercase">{settings.parentCommitteeName}</div>
          <div className="text-[11.5pt] font-bold uppercase">{settings.branchName}</div>
          <div className="text-[10pt] mt-0.5">*</div>
          <div className="text-[10.5pt] mt-1">Mã phiếu: {submission.id}</div>
        </div>
        <div className="text-center flex-1">
          <div className="text-[11.5pt] font-bold uppercase border-b border-black inline-block pb-0.5">
            ĐẢNG CỘNG SẢN VIỆT NAM
          </div>
          <div className="text-[10.5pt] italic mt-1">
            {settings.reportPlace}, ngày {submission.confirmDay || settings.reportDay || '...'}{' '}
            tháng {submission.confirmMonth || settings.reportMonth || '...'}{' '}
            năm {submission.confirmYear || settings.reportYear || '2027'}
          </div>
        </div>
      </div>

      <div className="text-center mb-5">
        <h1 className="text-[14pt] font-bold uppercase leading-snug">
          PHIẾU DỰ THI VÀ KẾT QUẢ CHẤM ĐIỂM
        </h1>
        <div className="text-[12pt] font-bold mt-1">{contest.title}</div>
        {contest.code && (
          <div className="text-[10.5pt] italic mt-0.5">Mã cuộc thi: {contest.code}</div>
        )}
      </div>

      <div className="border border-black p-3 mb-4 text-[11.5pt] space-y-1.5">
        <div>
          <strong>1. Họ và tên thí sinh:</strong>{' '}
          <span className="uppercase font-bold">{submission.fullName}</span>
        </div>
        <div>
          <strong>2. Chức vụ, đơn vị công tác:</strong> {submission.positionUnit || '........................'}
        </div>
        <div>
          <strong>3. Chi bộ / Đơn vị sinh hoạt:</strong> {submission.partyCell || settings.branchName}
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1 border-t border-dashed border-gray-400">
          <div>
            <strong>Trả lời:</strong> {submission.answeredCount}/{contest.totalQuestions} câu
            {' · '}
            <strong>Đúng tự động:</strong> {submission.correctCount} câu
          </div>
          <div>
            <strong>Điểm tự động:</strong> {submission.autoScore ?? submission.correctCount}/
            {submission.maxAutoScore ?? contest.maxScore} điểm
          </div>
        </div>
      </div>

      <div className="space-y-4 text-[11pt]">
        {(contest.sections || []).map((sec, sIdx) => (
          <div key={sec.id}>
            <div className="font-bold uppercase mb-1.5">
              {sIdx + 1}. {sec.title}
            </div>
            <table className="w-full border-collapse border border-black text-[10.5pt]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-black p-1.5 w-12 text-center">Câu</th>
                  <th className="border border-black p-1.5 text-left">Nội dung câu hỏi & trả lời</th>
                  <th className="border border-black p-1.5 w-24 text-center">Dạng</th>
                  <th className="border border-black p-1.5 w-16 text-center">Điểm</th>
                </tr>
              </thead>
              <tbody>
                {(sec.questions || []).map((q) => {
                  const ans = customAnswers[q.id] || '';
                  return (
                    <tr key={q.id}>
                      <td className="border border-black p-1.5 text-center font-bold">{q.number}</td>
                      <td className="border border-black p-1.5 align-top">
                        <div className="font-medium">{q.prompt}</div>
                        <div className="mt-1">
                          <em>Bài làm:</em> <strong>{ans || '(Bỏ trống)'}</strong>
                        </div>
                        {q.type !== 'essay' && q.correctAnswer && (
                          <div className="text-[9.5pt] text-gray-700 mt-0.5">
                            Đáp án chuẩn: {q.correctAnswer}
                          </div>
                        )}
                      </td>
                      <td className="border border-black p-1.5 text-center text-[9.5pt]">
                        {QUESTION_TYPE_LABELS[q.type]}
                      </td>
                      <td className="border border-black p-1.5 text-center">{q.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      <div className="mt-5 border border-black p-3.5 text-[11.5pt]">
        <div className="font-bold uppercase mb-2">KẾT QUẢ CHẤM ĐIỂM & XÁC NHẬN CỦA BAN TỔ CHỨC</div>
        <div className="grid grid-cols-3 gap-3 mb-2">
          <div>
            Tổng điểm:{' '}
            <strong>{isGraded ? `${submission.totalScore}/${maxScore}` : 'Chờ chấm'}</strong>
          </div>
          <div>
            Xếp loại:{' '}
            <strong>
              {isGraded ? getClassificationLabel(submission.classification) : 'Chưa xếp loại'}
            </strong>
          </div>
          <div>
            Trạng thái:{' '}
            <strong>
              {submission.isConfirmed
                ? 'Đã xác nhận'
                : submission.status === 'returned'
                  ? 'Trả lại bổ sung'
                  : 'Chờ xác nhận'}
            </strong>
          </div>
        </div>
        {submission.reflectionRemark && (
          <div className="text-[10.5pt] mt-1">
            <strong>Nhận xét:</strong> {submission.reflectionRemark}
          </div>
        )}
      </div>

      <div className="mt-8 grid grid-cols-2 gap-8 text-center text-[11.5pt]">
        <div>
          <div className="font-bold uppercase">THÍ SINH DỰ THI</div>
          <div className="text-[10pt] italic">(Ký, ghi rõ họ tên)</div>
          <div className="h-16" />
          <div className="font-bold uppercase">{submission.fullName}</div>
        </div>
        <div>
          <div className="font-bold uppercase">XÁC NHẬN CỦA CẤP ỦY / BAN TỔ CHỨC</div>
          <div className="text-[10pt] italic">(Ký tên, đóng dấu)</div>
          <div className="h-16" />
          <div className="font-bold uppercase">{settings.secretaryName || ''}</div>
        </div>
      </div>
    </div>
  );
}
