import { FileDown, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { aggregateReportData } from '../lib/stats';
import {
  exportEvaluationFormDocx,
  exportMemberSummaryDocx,
  exportQuestionBankDocx,
  exportReportAndAppendixDocx,
} from '../lib/wordExport';
import { Contest, EvaluationSubmission, parseBranchList, ReportSettings } from '../types';
import { EvaluationFormPrint } from './print/EvaluationFormPrint';
import { GenericExamFormPrint } from './print/GenericExamFormPrint';
import { MemberSummaryPrint, RosterSortMode } from './print/MemberSummaryPrint';
import { QuestionBankPrint } from './print/QuestionBankPrint';
import { ReportAndAppendixPrint } from './print/ReportAndAppendixPrint';

export type PrintDocType = 'evaluation' | 'report' | 'roster' | 'questions';

interface PrintCenterViewProps {
  submissions: EvaluationSubmission[];
  settings: ReportSettings;
  contests?: Contest[];
  initialDocType?: PrintDocType;
  initialSubmissionId?: string | null;
}

export function PrintCenterView({
  submissions,
  settings,
  contests = [],
  initialDocType = 'evaluation',
  initialSubmissionId = null,
}: PrintCenterViewProps) {
  const [docType, setDocType] = useState<PrintDocType>(initialDocType);
  const [selectedSubId, setSelectedSubId] = useState<string>(
    initialSubmissionId || '__blank__'
  );
  const [branchFilter, setBranchFilter] = useState<string>('__all__');
  const [sortMode, setSortMode] = useState<RosterSortMode>('name');
  const [showAnswers, setShowAnswers] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [wordError, setWordError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDocType) setDocType(initialDocType);
  }, [initialDocType]);

  useEffect(() => {
    if (initialSubmissionId) {
      setSelectedSubId(initialSubmissionId);
      setDocType('evaluation');
    }
  }, [initialSubmissionId]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>(parseBranchList(settings));
    for (const s of submissions) {
      if (s.partyCell?.trim()) set.add(s.partyCell.trim());
    }
    return Array.from(set);
  }, [settings, submissions]);

  const filteredSubs = useMemo(() => {
    if (branchFilter === '__all__') return submissions;
    return submissions.filter(
      (s) => (s.partyCell || '').trim().toLowerCase() === branchFilter.toLowerCase()
    );
  }, [submissions, branchFilter]);

  const reportSettingsForPrint = useMemo<ReportSettings>(() => {
    if (branchFilter === '__all__') return settings;
    return {
      ...settings,
      branchName: branchFilter.toUpperCase(),
      reportAuthorLabel: `${branchFilter} – ${settings.parentCommitteeName}`,
    };
  }, [settings, branchFilter]);

  const reportData = useMemo(
    () => aggregateReportData(filteredSubs, reportSettingsForPrint),
    [filteredSubs, reportSettingsForPrint]
  );

  const chosenSubmission =
    selectedSubId === '__blank__'
      ? null
      : submissions.find((s) => s.id === selectedSubId) || null;

  const handleExportWord = async () => {
    setWordError(null);
    setExportingWord(true);
    try {
      if (docType === 'evaluation') {
        await exportEvaluationFormDocx(chosenSubmission, settings);
      } else if (docType === 'report') {
        await exportReportAndAppendixDocx(reportData, reportSettingsForPrint);
      } else if (docType === 'roster') {
        await exportMemberSummaryDocx(filteredSubs, reportData, reportSettingsForPrint, {
          showBranchColumnNote: branchFilter === '__all__' && branchOptions.length > 1,
          sortMode,
        });
      } else {
        await exportQuestionBankDocx(showAnswers);
      }
    } catch {
      setWordError('Không thể tạo file Word. Vui lòng thử lại.');
    } finally {
      setExportingWord(false);
    }
  };

  return (
    <div className="print-section-root py-6">
      {/* Control bar - hidden on print */}
      <div className="no-print max-w-[1160px] mx-auto px-4 sm:px-6 mb-6">
        <div className="bg-white border border-[#E5E0D8] rounded-lg p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDocType('evaluation')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                docType === 'evaluation'
                  ? 'bg-[#8F1519] text-white'
                  : 'bg-[#F5F2ED] text-[#44403C] hover:bg-[#EAE5DC]'
              }`}
            >
              Phiếu đánh giá (5 trang A4)
            </button>
            <button
              type="button"
              onClick={() => setDocType('report')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                docType === 'report'
                  ? 'bg-[#8F1519] text-white'
                  : 'bg-[#F5F2ED] text-[#44403C] hover:bg-[#EAE5DC]'
              }`}
            >
              Báo cáo & Phụ lục (A4)
            </button>
            <button
              type="button"
              onClick={() => setDocType('roster')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                docType === 'roster'
                  ? 'bg-[#8F1519] text-white'
                  : 'bg-[#F5F2ED] text-[#44403C] hover:bg-[#EAE5DC]'
              }`}
            >
              Danh sách xếp loại (A4)
            </button>
            <button
              type="button"
              onClick={() => setDocType('questions')}
              className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                docType === 'questions'
                  ? 'bg-[#8F1519] text-white'
                  : 'bg-[#F5F2ED] text-[#44403C] hover:bg-[#EAE5DC]'
              }`}
            >
              Bộ câu hỏi (36 câu)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {docType === 'evaluation' && (
              <select
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-md bg-white text-[#1C1917] max-w-[280px]"
              >
                <option value="__blank__">Mẫu trắng ({settings.branchName})</option>
                {submissions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {s.partyCell} ({s.correctCount}/36)
                  </option>
                ))}
              </select>
            )}

            {(docType === 'report' || docType === 'roster') && branchOptions.length > 1 && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-md bg-white text-[#1C1917]"
              >
                <option value="__all__">Toàn bộ ({settings.branchName})</option>
                {branchOptions.map((b) => (
                  <option key={b} value={b}>
                    Riêng {b}
                  </option>
                ))}
              </select>
            )}

            {docType === 'roster' && (
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as RosterSortMode)}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-md bg-white text-[#1C1917]"
              >
                <option value="name">Sắp xếp: Tên (A → Z)</option>
                <option value="score_desc">Sắp xếp: Tổng điểm (cao → thấp)</option>
                <option value="classification">Sắp xếp: Xếp loại (Tốt → CĐ)</option>
              </select>
            )}

            {docType === 'questions' && (
              <label className="inline-flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAnswers}
                  onChange={(e) => setShowAnswers(e.target.checked)}
                  className="accent-[#8F1519]"
                />
                <span>Kèm đáp án đúng</span>
              </label>
            )}

            <button
              type="button"
              onClick={handleExportWord}
              disabled={exportingWord}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-4 h-4" />
              <span>{exportingWord ? 'Đang tạo...' : 'Xuất Word (.docx)'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>In / Xuất PDF (A4)</span>
            </button>
          </div>
        </div>
        {wordError && (
          <p className="text-xs text-[#B91C1C] mt-2">{wordError}</p>
        )}
        <p className="text-xs text-[#78716C] mt-2">
          Có thể tải file <strong>Word (.docx)</strong> để chỉnh sửa thêm trên Microsoft Word, hoặc
          bấm <strong>In / Xuất PDF</strong> (chọn khổ <strong>A4</strong>, tỷ lệ{' '}
          <strong>100%</strong>, lề <strong>Không (None)</strong> và tắt{' '}
          <strong>Headers and footers</strong>).
        </p>
      </div>

      {/* Actual printable A4 sheets */}
      <div className="print-only-container doc-sheet-wrapper max-w-[960px] mx-auto px-2 sm:px-4">
        <div className="doc-preview-desk">
          {docType === 'evaluation' && (() => {
            const isCustom =
              chosenSubmission?.formTemplate === 'standard_exam' ||
              chosenSubmission?.formTemplate === 'survey_assessment';
            const matchedContest = chosenSubmission
              ? contests.find((c) => c.id === (chosenSubmission.contestId || 'default_party_36'))
              : undefined;
            if (isCustom && chosenSubmission && matchedContest) {
              return (
                <GenericExamFormPrint
                  submission={chosenSubmission}
                  contest={matchedContest}
                  settings={settings}
                />
              );
            }
            return <EvaluationFormPrint submission={chosenSubmission} settings={settings} />;
          })()}
          {docType === 'report' && (
            <ReportAndAppendixPrint report={reportData} settings={reportSettingsForPrint} />
          )}
          {docType === 'roster' && (
            <MemberSummaryPrint
              submissions={filteredSubs}
              report={reportData}
              settings={reportSettingsForPrint}
              showBranchColumnNote={branchFilter === '__all__' && branchOptions.length > 1}
              sortMode={sortMode}
            />
          )}
          {docType === 'questions' && <QuestionBankPrint showAnswers={showAnswers} />}
        </div>
      </div>
    </div>
  );
}
