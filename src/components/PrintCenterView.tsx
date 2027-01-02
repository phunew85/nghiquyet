import { FileDown, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  buildDefaultSchoolFromSettings,
  buildEffectiveReportSettings,
  submissionMatchesBranch,
  submissionMatchesSchool,
} from '../lib/orgUtils';
import { aggregateReportData } from '../lib/stats';
import {
  exportEvaluationFormDocx,
  exportMemberSummaryDocx,
  exportQuestionBankDocx,
  exportReportAndAppendixDocx,
} from '../lib/wordExport';
import {
  AdminSession,
  Contest,
  DEFAULT_SCHOOL_ID,
  EvaluationSubmission,
  PartyBranchConfig,
  PartySchoolUnit,
  ReportSettings,
} from '../types';
import { EvaluationFormPrint } from './print/EvaluationFormPrint';
import { GenericExamFormPrint } from './print/GenericExamFormPrint';
import { MemberSummaryPrint, RosterSortMode } from './print/MemberSummaryPrint';
import { QuestionBankPrint } from './print/QuestionBankPrint';
import { ReportAndAppendixPrint } from './print/ReportAndAppendixPrint';

export type PrintDocType = 'evaluation' | 'report' | 'roster' | 'questions';

interface PrintCenterViewProps {
  submissions: EvaluationSubmission[];
  settings: ReportSettings;
  adminSession: AdminSession | null;
  schools: PartySchoolUnit[];
  branches: PartyBranchConfig[];
  contests?: Contest[];
  initialDocType?: PrintDocType;
  initialSubmissionId?: string | null;
  initialSchoolId?: string;
  initialBranchId?: string;
}

export function PrintCenterView({
  submissions,
  settings,
  adminSession,
  schools,
  branches,
  contests = [],
  initialDocType = 'evaluation',
  initialSubmissionId = null,
  initialSchoolId,
  initialBranchId,
}: PrintCenterViewProps) {
  const isSuper = !adminSession || adminSession.role === 'super_admin';
  const isSchoolAdmin = adminSession?.role === 'school_admin';
  const isBranchAdmin = adminSession?.role === 'branch_admin';

  const fallbackSchool = useMemo(
    () => buildDefaultSchoolFromSettings(settings),
    [settings]
  );
  const allSchools = schools.length > 0 ? schools : [fallbackSchool];

  const allowedSchools = useMemo(() => {
    if (isSuper) return allSchools;
    return allSchools.filter((s) => s.id === adminSession?.schoolId);
  }, [allSchools, isSuper, adminSession?.schoolId]);

  const [docType, setDocType] = useState<PrintDocType>(initialDocType);
  const [selectedSubId, setSelectedSubId] = useState<string>(
    initialSubmissionId || '__blank__'
  );

  const [schoolFilter, setSchoolFilter] = useState<string>(() => {
    if (!isSuper && adminSession?.schoolId) return adminSession.schoolId;
    if (initialSchoolId && allSchools.some((s) => s.id === initialSchoolId)) {
      return initialSchoolId;
    }
    return allowedSchools[0]?.id || DEFAULT_SCHOOL_ID;
  });

  const [branchFilter, setBranchFilter] = useState<string>(() => {
    if (isBranchAdmin && adminSession?.branchId) return adminSession.branchId;
    if (initialBranchId) return initialBranchId;
    return '__all__';
  });

  const [sortMode, setSortMode] = useState<RosterSortMode>('name');
  const [showAnswers, setShowAnswers] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [wordError, setWordError] = useState<string | null>(null);

  useEffect(() => {
    if (initialDocType) setDocType(initialDocType);
  }, [initialDocType]);

  useEffect(() => {
    if (!isSuper && adminSession?.schoolId) {
      setSchoolFilter(adminSession.schoolId);
    } else if (initialSchoolId && allSchools.some((s) => s.id === initialSchoolId)) {
      setSchoolFilter(initialSchoolId);
    }
  }, [isSuper, adminSession?.schoolId, initialSchoolId, allSchools]);

  useEffect(() => {
    if (isBranchAdmin && adminSession?.branchId) {
      setBranchFilter(adminSession.branchId);
    } else if (initialBranchId !== undefined) {
      setBranchFilter(initialBranchId || '__all__');
    }
  }, [isBranchAdmin, adminSession?.branchId, initialBranchId]);

  useEffect(() => {
    if (initialSubmissionId) {
      setSelectedSubId(initialSubmissionId);
      setDocType('evaluation');
    }
  }, [initialSubmissionId]);

  const activeSchool = useMemo(
    () =>
      allowedSchools.find((s) => s.id === schoolFilter) ||
      allowedSchools[0] ||
      fallbackSchool,
    [allowedSchools, schoolFilter, fallbackSchool]
  );

  const schoolBranches = useMemo(
    () => branches.filter((b) => b.schoolId === activeSchool.id),
    [branches, activeSchool.id]
  );

  const allowedBranches = useMemo(() => {
    if (isBranchAdmin) {
      return schoolBranches.filter((b) => b.id === adminSession?.branchId);
    }
    return schoolBranches;
  }, [schoolBranches, isBranchAdmin, adminSession?.branchId]);

  const activeBranch = useMemo<PartyBranchConfig | null>(() => {
    if (isBranchAdmin) {
      return allowedBranches[0] || null;
    }
    if (branchFilter === '__all__') return null;
    return (
      schoolBranches.find(
        (b) =>
          b.id === branchFilter ||
          b.name.trim().toLowerCase() === branchFilter.trim().toLowerCase()
      ) || null
    );
  }, [isBranchAdmin, allowedBranches, branchFilter, schoolBranches]);

  const schoolSubmissions = useMemo(
    () => submissions.filter((s) => submissionMatchesSchool(s, activeSchool.id)),
    [submissions, activeSchool.id]
  );

  const branchScopedSubmissions = useMemo(() => {
    if (activeBranch) {
      return schoolSubmissions.filter((s) =>
        submissionMatchesBranch(s, activeBranch, activeSchool.id)
      );
    }
    return schoolSubmissions;
  }, [schoolSubmissions, activeBranch, activeSchool.id]);

  const reportSettingsForPrint = useMemo<ReportSettings>(
    () =>
      buildEffectiveReportSettings(
        settings,
        activeSchool,
        activeBranch,
        schoolBranches
      ),
    [settings, activeSchool, activeBranch, schoolBranches]
  );

  const reportData = useMemo(
    () => aggregateReportData(branchScopedSubmissions, reportSettingsForPrint),
    [branchScopedSubmissions, reportSettingsForPrint]
  );

  const evaluationSubmissionsPool = isBranchAdmin
    ? branchScopedSubmissions
    : schoolSubmissions;

  const chosenSubmission = useMemo(() => {
    if (selectedSubId === '__blank__') return null;
    return evaluationSubmissionsPool.find((s) => s.id === selectedSubId) || null;
  }, [selectedSubId, evaluationSubmissionsPool]);

  // Compute exact school/branch settings for individual evaluation form printing too
  const evalSettingsForPrint = useMemo<ReportSettings>(() => {
    if (!chosenSubmission) return reportSettingsForPrint;
    const subSchool =
      allSchools.find((s) => s.id === (chosenSubmission.schoolId || DEFAULT_SCHOOL_ID)) ||
      activeSchool;
    const subSchoolBranches = branches.filter((b) => b.schoolId === subSchool.id);
    const subBranch =
      subSchoolBranches.find(
        (b) =>
          (chosenSubmission.branchId && b.id === chosenSubmission.branchId) ||
          b.name.trim().toLowerCase() === (chosenSubmission.partyCell || '').trim().toLowerCase()
      ) || null;
    return buildEffectiveReportSettings(settings, subSchool, subBranch, subSchoolBranches);
  }, [chosenSubmission, reportSettingsForPrint, allSchools, activeSchool, branches, settings]);

  const handleExportWord = async () => {
    setWordError(null);
    setExportingWord(true);
    try {
      if (docType === 'evaluation') {
        await exportEvaluationFormDocx(chosenSubmission, evalSettingsForPrint);
      } else if (docType === 'report') {
        await exportReportAndAppendixDocx(reportData, reportSettingsForPrint);
      } else if (docType === 'roster') {
        await exportMemberSummaryDocx(
          branchScopedSubmissions,
          reportData,
          reportSettingsForPrint,
          {
            showBranchColumnNote: !activeBranch && schoolBranches.length > 1,
            sortMode,
          }
        );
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
      <div className="no-print max-w-[1160px] mx-auto px-4 sm:px-6 mb-6 space-y-2.5">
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

          <div className="flex flex-wrap items-center gap-2.5">
            {isSuper && allowedSchools.length > 1 && (
              <select
                value={activeSchool.id}
                onChange={(e) => {
                  setSchoolFilter(e.target.value);
                  setBranchFilter('__all__');
                  setSelectedSubId('__blank__');
                }}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-md bg-white text-[#1C1917] max-w-[260px]"
              >
                {allowedSchools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {(docType === 'report' || docType === 'roster') &&
              !isBranchAdmin &&
              schoolBranches.length > 0 && (
                <select
                  value={activeBranch?.id || '__all__'}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-md bg-white text-[#1C1917]"
                >
                  <option value="__all__">
                    Toàn Đảng bộ ({activeSchool.reportHeaderTitle || 'ĐẢNG ỦY'})
                  </option>
                  {schoolBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      Riêng {b.name}
                    </option>
                  ))}
                </select>
              )}

            {docType === 'evaluation' && (
              <select
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                className="px-3 py-2 text-xs border border-[#D6D0C6] rounded-md bg-white text-[#1C1917] max-w-[280px]"
              >
                <option value="__blank__">
                  Mẫu trắng ({activeBranch ? activeBranch.name : activeSchool.name})
                </option>
                {evaluationSubmissionsPool.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} — {s.partyCell} ({s.correctCount}/36)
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

        {(docType === 'report' || docType === 'roster') && (
          <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-md px-4 py-2 text-xs text-[#44403C] flex flex-wrap items-center justify-between gap-2">
            <span>
              Phạm vi báo cáo:{' '}
              <strong className="text-[#8F1519]">
                {activeBranch
                  ? `${activeBranch.name} (${activeSchool.name})`
                  : `Toàn ${activeSchool.name}`}
              </strong>
              {isSchoolAdmin ? ' · Tài khoản Bí thư Đảng ủy trường' : ''}
              {isBranchAdmin ? ' · Tài khoản Bí thư Chi bộ' : ''}
            </span>
            <span className="font-mono tabular-nums">
              Quân số: <strong>{reportData.totalMembers}</strong> · Miễn:{' '}
              <strong>{reportData.exemptMembers}</strong> · Đã nộp:{' '}
              <strong>{reportData.evaluatedCount}</strong> · Đã xác nhận:{' '}
              <strong>{reportData.confirmedCount}</strong>
            </span>
          </div>
        )}

        {wordError && <p className="text-xs text-[#B91C1C]">{wordError}</p>}
        <p className="text-xs text-[#78716C]">
          Có thể tải file <strong>Word (.docx)</strong> để chỉnh sửa thêm trên Microsoft Word, hoặc
          bấm <strong>In / Xuất PDF</strong> (chọn khổ <strong>A4</strong>, tỷ lệ{' '}
          <strong>100%</strong>, lề <strong>Không (None)</strong> và tắt{' '}
          <strong>Headers and footers</strong>).
        </p>
      </div>

      {/* Actual printable A4 sheets */}
      <div className="print-only-container doc-sheet-wrapper max-w-[960px] mx-auto px-2 sm:px-4">
        <div className="doc-preview-desk">
          {docType === 'evaluation' &&
            (() => {
              const isCustom =
                chosenSubmission?.formTemplate === 'standard_exam' ||
                chosenSubmission?.formTemplate === 'survey_assessment';
              const matchedContest = chosenSubmission
                ? contests.find(
                    (c) => c.id === (chosenSubmission.contestId || 'default_party_36')
                  )
                : undefined;
              if (isCustom && chosenSubmission && matchedContest) {
                return (
                  <GenericExamFormPrint
                    submission={chosenSubmission}
                    contest={matchedContest}
                    settings={evalSettingsForPrint}
                  />
                );
              }
              return (
                <EvaluationFormPrint
                  submission={chosenSubmission}
                  settings={evalSettingsForPrint}
                />
              );
            })()}
          {docType === 'report' && (
            <ReportAndAppendixPrint report={reportData} settings={reportSettingsForPrint} />
          )}
          {docType === 'roster' && (
            <MemberSummaryPrint
              submissions={branchScopedSubmissions}
              report={reportData}
              settings={reportSettingsForPrint}
              showBranchColumnNote={!activeBranch && schoolBranches.length > 1}
              sortMode={sortMode}
            />
          )}
          {docType === 'questions' && <QuestionBankPrint showAnswers={showAnswers} />}
        </div>
      </div>
    </div>
  );
}
