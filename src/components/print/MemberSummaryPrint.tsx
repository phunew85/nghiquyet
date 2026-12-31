import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TOTAL_QUESTIONS } from '../../data/questions';
import { AggregatedReport, getClassificationLabel } from '../../lib/stats';
import { EvaluationSubmission, ReportSettings } from '../../types';
import { MeasureHost, measureOuterHeight, SheetFrame } from './printUtils';

export type RosterSortMode = 'name' | 'score_desc' | 'classification';

interface MemberSummaryPrintProps {
  submissions: EvaluationSubmission[];
  report: AggregatedReport;
  settings: ReportSettings;
  showBranchColumnNote?: boolean;
  sortMode?: RosterSortMode;
}

interface PageChunk {
  rows: EvaluationSubmission[];
  includeClosing: boolean;
  isFirst: boolean;
  startIndex: number;
}

function getClassRank(s: EvaluationSubmission): number {
  if (s.isExempt) return 5;
  if (s.status === 'returned') return 4;
  if (!s.isGraded) return 3;
  if (s.classification === 'tot') return 0;
  if (s.classification === 'dat') return 1;
  if (s.classification === 'chua_dat') return 2;
  return 3;
}

function formatScore(val: number | undefined, isGraded: boolean, isExempt?: boolean): string {
  if (isExempt) return '—';
  if (!isGraded || typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

function getShortClassification(s: EvaluationSubmission): string {
  if (s.isExempt) return 'Miễn ĐG';
  if (s.status === 'returned') return 'Trả lại BS';
  if (!s.isGraded) return 'Chưa chấm';
  return getClassificationLabel(s.classification);
}

function getConfirmationLabel(s: EvaluationSubmission): string {
  if (s.isExempt) return 'Miễn đánh giá';
  if (s.status === 'returned') return 'Yêu cầu BS';
  if (s.isConfirmed && s.status === 'confirmed') return 'Đã xác nhận';
  if (s.isGraded) return 'Chờ xác nhận';
  if ((s.returnCount ?? 0) > 0) return 'Đã nộp lại';
  return 'Chờ chấm';
}

export function MemberSummaryPrint({
  submissions,
  report,
  settings,
  showBranchColumnNote = false,
  sortMode = 'name',
}: MemberSummaryPrintProps) {
  const sortedRows = useMemo(() => {
    const copy = [...submissions];
    copy.sort((a, b) => {
      if (sortMode === 'score_desc') {
        const aExempt = a.isExempt ? 1 : 0;
        const bExempt = b.isExempt ? 1 : 0;
        if (aExempt !== bExempt) return aExempt - bExempt;
        const aGraded = a.isGraded ? 1 : 0;
        const bGraded = b.isGraded ? 1 : 0;
        if (aGraded !== bGraded) return bGraded - aGraded;
        if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
        if (a.correctCount !== b.correctCount) return b.correctCount - a.correctCount;
        return a.fullName.localeCompare(b.fullName, 'vi');
      }
      if (sortMode === 'classification') {
        const rankDiff = getClassRank(a) - getClassRank(b);
        if (rankDiff !== 0) return rankDiff;
        if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
        return a.fullName.localeCompare(b.fullName, 'vi');
      }
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
    return copy;
  }, [submissions, sortMode]);

  const statsSummary = useMemo(() => {
    const nonExempt = sortedRows.filter((s) => !s.isExempt);
    const exemptCount = sortedRows.filter((s) => s.isExempt).length;
    const graded = nonExempt.filter((s) => s.isGraded && s.status !== 'returned');
    const avgCorrect =
      nonExempt.length > 0
        ? (nonExempt.reduce((sum, s) => sum + (s.correctCount || 0), 0) / nonExempt.length).toFixed(
            1
          )
        : '0.0';
    const avgTotal =
      graded.length > 0
        ? (graded.reduce((sum, s) => sum + (s.totalScore || 0), 0) / graded.length).toFixed(1)
        : '—';
    const pendingCount = nonExempt.filter(
      (s) => !s.isGraded && s.status !== 'returned'
    ).length;
    return {
      totalRows: sortedRows.length,
      nonExemptCount: nonExempt.length,
      exemptCount,
      pendingCount,
      avgCorrect,
      avgTotal,
    };
  }, [sortedRows]);

  const colgroup = (
    <colgroup>
      <col style={{ width: '5.5%' }} />
      <col style={{ width: '22%' }} />
      <col style={{ width: '14.5%' }} />
      <col style={{ width: '7%' }} />
      <col style={{ width: '6.5%' }} />
      <col style={{ width: '6.5%' }} />
      <col style={{ width: '6.5%' }} />
      <col style={{ width: '7.5%' }} />
      <col style={{ width: '12%' }} />
      <col style={{ width: '12%' }} />
    </colgroup>
  );

  const tableHead = (
    <thead>
      <tr style={{ fontSize: '8.5pt', lineHeight: 1.18, backgroundColor: '#f5f5f5' }}>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>STT</th>
        <th style={{ padding: '4px 4px', textAlign: 'center' }}>Họ và tên</th>
        <th style={{ padding: '4px 3px', textAlign: 'center' }}>Chức vụ, đơn vị</th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>
          TN
          <br />
          (/{TOTAL_QUESTIONS})
        </th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>
          HT
          <br />
          (/50)
        </th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>
          NT
          <br />
          (/40)
        </th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>
          TT
          <br />
          (/10)
        </th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>
          Tổng
          <br />
          (/100)
        </th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>Xếp loại</th>
        <th style={{ padding: '4px 2px', textAlign: 'center' }}>
          Xác nhận /
          <br />
          Ghi chú
        </th>
      </tr>
    </thead>
  );

  const renderRow = (s: EvaluationSubmission, index: number) => {
    const upperName = (s.fullName || '').trim().toLocaleUpperCase('vi-VN');
    const unitParts = [s.positionUnit?.trim(), showBranchColumnNote ? s.partyCell?.trim() : '']
      .filter(Boolean)
      .join(' · ');
    return (
      <tr key={s.id} style={{ fontSize: '8.8pt', lineHeight: 1.22 }}>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {index + 1}
        </td>
        <td
          style={{
            padding: '3.5px 4px',
            fontWeight: 700,
            textAlign: 'left',
          }}
        >
          {upperName || '—'}
        </td>
        <td
          style={{
            padding: '3.5px 3px',
            textAlign: 'left',
            fontSize: '8.3pt',
            lineHeight: 1.18,
          }}
        >
          {unitParts || '—'}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {s.isExempt ? '—' : `${s.correctCount}/${TOTAL_QUESTIONS}`}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatScore(s.scoreStudy, s.isGraded, s.isExempt)}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatScore(s.scoreAwareness, s.isGraded, s.isExempt)}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatScore(s.scorePropaganda, s.isGraded, s.isExempt)}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontWeight: s.isGraded && !s.isExempt ? 700 : 400,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatScore(s.totalScore, s.isGraded, s.isExempt)}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontSize: '8.3pt',
            fontWeight: s.isGraded && !s.isExempt ? 600 : 400,
          }}
        >
          {getShortClassification(s)}
        </td>
        <td
          style={{
            textAlign: 'center',
            padding: '3.5px 2px',
            fontSize: '8.2pt',
          }}
        >
          {getConfirmationLabel(s)}
        </td>
      </tr>
    );
  };

  const summaryFooterRow = (
    <tr style={{ fontSize: '8.6pt', fontWeight: 700, backgroundColor: '#f8f8f8' }}>
      <td colSpan={3} style={{ textAlign: 'center', padding: '4px 4px' }}>
        CỘNG / TRUNG BÌNH ({statsSummary.totalRows} đồng chí)
      </td>
      <td style={{ textAlign: 'center', padding: '4px 2px', fontVariantNumeric: 'tabular-nums' }}>
        {statsSummary.nonExemptCount > 0 ? statsSummary.avgCorrect : '—'}
      </td>
      <td colSpan={3} style={{ textAlign: 'center', padding: '4px 2px', fontSize: '8pt', fontWeight: 400 }}>
        Đã xác nhận: <strong>{report.confirmedCount}</strong>
      </td>
      <td style={{ textAlign: 'center', padding: '4px 2px', fontVariantNumeric: 'tabular-nums' }}>
        {statsSummary.avgTotal}
      </td>
      <td colSpan={2} style={{ textAlign: 'center', padding: '4px 2px', fontSize: '8pt', fontWeight: 400 }}>
        Tốt: <strong>{report.ratedGood}</strong> · Đạt: <strong>{report.ratedPass}</strong> · CĐ:{' '}
        <strong>{report.ratedFail}</strong>
      </td>
    </tr>
  );

  const page1Header = (
    <div>
      <div className="doc-header-grid" style={{ marginBottom: '10px' }}>
        <div style={{ fontSize: '11pt', lineHeight: 1.28 }}>
          <div>{settings.parentCommitteeName}</div>
          <div style={{ fontWeight: 700 }}>{settings.branchName}</div>
          <div style={{ fontWeight: 700, lineHeight: 1, marginTop: '1px' }}>*</div>
          <div style={{ marginTop: '3px', fontSize: '10.5pt', fontStyle: 'italic' }}>
            (Kèm theo BC số {settings.reportNumber || '......-BC/......'})
          </div>
        </div>
        <div style={{ fontSize: '11pt', lineHeight: 1.32 }}>
          <div className="doc-party-motto">ĐẢNG CỘNG SẢN VIỆT NAM</div>
          <div style={{ fontStyle: 'italic', marginTop: '9px' }}>
            {settings.reportPlace}, ngày {settings.reportDay || '...'} tháng{' '}
            {settings.reportMonth || '01'} năm {settings.reportYear || '2027'}
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginBottom: '10px' }}>
        <div style={{ fontSize: '13.5pt', fontWeight: 700, lineHeight: 1.22 }}>
          BẢNG TỔNG HỢP
        </div>
        <div style={{ fontSize: '12pt', fontWeight: 700, lineHeight: 1.25 }}>
          DANH SÁCH VÀ KẾT QUẢ XẾP LOẠI ĐẢNG VIÊN
        </div>
        <div style={{ fontStyle: 'italic', fontSize: '11pt', marginTop: '2px' }}>
          ({settings.studyBatchLabel})
        </div>
        <div className="doc-title-rule" />
      </div>

      {/* Compact official statistics strip */}
      <table style={{ fontSize: '9pt', lineHeight: 1.2, marginBottom: '8px' }}>
        <colgroup>
          <col style={{ width: '15%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '12%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '16%' }} />
        </colgroup>
        <thead>
          <tr style={{ backgroundColor: '#f5f5f5', fontSize: '8.3pt' }}>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Tổng số ĐV</th>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Thuộc diện / Miễn</th>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Đã nộp phiếu</th>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Tốt (80–100)</th>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Đạt (70–&lt;80)</th>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Chưa đạt (&lt;70)</th>
            <th style={{ padding: '3px 2px', textAlign: 'center' }}>Đã xác nhận</th>
          </tr>
        </thead>
        <tbody>
          <tr style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>{report.totalMembers}</td>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>
              {report.eligibleMembers} / {report.exemptMembers}
            </td>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>{report.evaluatedCount}</td>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>{report.ratedGood}</td>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>{report.ratedPass}</td>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>{report.ratedFail}</td>
            <td style={{ textAlign: 'center', padding: '3.5px 2px' }}>{report.confirmedCount}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const contHeader = (
    <div
      style={{
        fontStyle: 'italic',
        fontSize: '10pt',
        textAlign: 'right',
        marginBottom: '6px',
      }}
    >
      (Tiếp theo bảng tổng hợp danh sách và kết quả xếp loại đảng viên — {settings.branchName})
    </div>
  );

  const closingBlock = (
    <div className="doc-keep-together" style={{ marginTop: '8px' }}>
      <p
        style={{
          fontSize: '10pt',
          lineHeight: 1.32,
          textAlign: 'justify',
          textIndent: '8mm',
          marginBottom: '4px',
        }}
      >
        Danh sách tổng hợp gồm có <strong>{statsSummary.totalRows}</strong> đồng chí
        {statsSummary.totalRows > 0 && (
          <>
            {' '}
            (xếp loại Tốt: <strong>{report.ratedGood}</strong>; Đạt yêu cầu:{' '}
            <strong>{report.ratedPass}</strong>; Chưa đạt yêu cầu:{' '}
            <strong>{report.ratedFail}</strong>
            {statsSummary.pendingCount > 0 ? (
              <>
                ; chờ chấm: <strong>{statsSummary.pendingCount}</strong>
              </>
            ) : null}
            {report.returnedCount > 0 ? (
              <>
                ; trả lại bổ sung: <strong>{report.returnedCount}</strong>
              </>
            ) : null}
            {statsSummary.exemptCount > 0 ? (
              <>
                ; miễn đánh giá: <strong>{statsSummary.exemptCount}</strong>
              </>
            ) : null}
            ; đã xác nhận hoàn thành: <strong>{report.confirmedCount}</strong>).
          </>
        )}
      </p>

      <div
        style={{
          fontSize: '8.5pt',
          fontStyle: 'italic',
          lineHeight: 1.28,
          marginBottom: '12px',
          textAlign: 'justify',
        }}
      >
        <strong>Ghi chú ký hiệu:</strong> TN: Trắc nghiệm ({TOTAL_QUESTIONS} câu); HT: Điểm học tập
        (tối đa 50); NT: Điểm nhận thức gồm trắc nghiệm và liên hệ vận dụng (tối đa 40); TT: Điểm
        tuyên truyền (tối đa 10); CĐ: Chưa đạt yêu cầu; Miễn ĐG: Miễn học tập, đánh giá; Trả lại BS
        / Yêu cầu BS: Phiếu trả lại yêu cầu bổ sung và nộp lại.
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '48% 52%',
          alignItems: 'start',
          textAlign: 'center',
          fontSize: '11pt',
          lineHeight: 1.28,
        }}
      >
        <div>
          <div style={{ fontWeight: 700 }}>NGƯỜI LẬP BẢNG</div>
          <div style={{ fontStyle: 'italic', fontSize: '9.5pt' }}>(Ký, ghi rõ họ tên)</div>
          <div style={{ height: '20mm' }} />
        </div>
        <div>
          <div style={{ fontWeight: 700 }}>T/M {settings.branchName}</div>
          <div style={{ fontWeight: 700 }}>BÍ THƯ</div>
          <div style={{ height: '20mm' }} />
          <div style={{ fontWeight: 700 }}>
            {(settings.secretaryName || '').trim().toLocaleUpperCase('vi-VN')}
          </div>
        </div>
      </div>
    </div>
  );

  const measureHostRef = useRef<HTMLDivElement | null>(null);
  const [pages, setPages] = useState<PageChunk[]>([
    {
      rows: sortedRows,
      includeClosing: true,
      isFirst: true,
      startIndex: 0,
    },
  ]);

  useLayoutEffect(() => {
    const paginate = () => {
      const host = measureHostRef.current;
      if (!host) return;
      const ruler = host.parentElement?.querySelector<HTMLElement>('[data-measure-ruler="true"]');
      const p1HeadEl = host.querySelector<HTMLElement>('[data-m-roster-p1="true"]');
      const contHeadEl = host.querySelector<HTMLElement>('[data-m-roster-cont="true"]');
      const tHeadEl = host.querySelector<HTMLElement>('[data-m-roster-thead="true"]');
      const tFootEl = host.querySelector<HTMLElement>('[data-m-roster-tfoot="true"]');
      const closingEl = host.querySelector<HTMLElement>('[data-m-roster-closing="true"]');
      const rowEls = Array.from(
        host.querySelectorAll<HTMLElement>('[data-m-roster-row]')
      );

      if (!ruler || !p1HeadEl || !contHeadEl || !tHeadEl || !closingEl) return;

      const safePagePx = ruler.getBoundingClientRect().height - 10;
      const p1HeadH = measureOuterHeight(p1HeadEl);
      const contHeadH = measureOuterHeight(contHeadEl);
      const tHeadH = tHeadEl.getBoundingClientRect().height;
      const tFootH = tFootEl ? tFootEl.getBoundingClientRect().height : 0;
      const closingH = measureOuterHeight(closingEl);
      const rowHeights = rowEls.map((el) => el.getBoundingClientRect().height);

      if (sortedRows.length === 0) {
        setPages([
          {
            rows: [],
            includeClosing: true,
            isFirst: true,
            startIndex: 0,
          },
        ]);
        return;
      }

      const chunks: PageChunk[] = [];
      let idx = 0;

      while (idx < sortedRows.length) {
        const isFirst = chunks.length === 0;
        const headerH = (isFirst ? p1HeadH : contHeadH) + tHeadH;
        const startIndex = idx;
        let used = headerH;
        const pageRows: EvaluationSubmission[] = [];

        while (idx < sortedRows.length) {
          const rH = rowHeights[idx] || 24;
          const isLastRow = idx === sortedRows.length - 1;
          const extra = isLastRow ? tFootH : 0;

          if (pageRows.length > 0 && used + rH + extra > safePagePx) {
            break;
          }
          pageRows.push(sortedRows[idx]);
          used += rH;
          idx += 1;
        }

        const isAllDone = idx >= sortedRows.length;
        if (isAllDone) {
          if (used + tFootH + closingH <= safePagePx) {
            chunks.push({
              rows: pageRows,
              includeClosing: true,
              isFirst,
              startIndex,
            });
          } else {
            // Pull 1-2 rows to the signature page so it never looks bare
            const moveCount =
              pageRows.length > 3 ? 2 : pageRows.length > 2 ? 1 : 0;
            if (moveCount > 0) {
              const kept = pageRows.slice(0, pageRows.length - moveCount);
              const moved = pageRows.slice(pageRows.length - moveCount);
              chunks.push({
                rows: kept,
                includeClosing: false,
                isFirst,
                startIndex,
              });
              chunks.push({
                rows: moved,
                includeClosing: true,
                isFirst: false,
                startIndex: startIndex + kept.length,
              });
            } else {
              chunks.push({
                rows: pageRows,
                includeClosing: false,
                isFirst,
                startIndex,
              });
              chunks.push({
                rows: [],
                includeClosing: true,
                isFirst: false,
                startIndex: idx,
              });
            }
          }
        } else {
          chunks.push({
            rows: pageRows,
            includeClosing: false,
            isFirst,
            startIndex,
          });
        }
      }

      setPages(chunks);
    };

    paginate();
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) paginate();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [sortedRows, report, settings, showBranchColumnNote]);

  const totalPages = pages.length;

  return (
    <div>
      {/* Off-screen live DOM height measurer */}
      <MeasureHost hostRef={measureHostRef}>
        <div data-m-roster-p1="true" style={{ display: 'flow-root' }}>
          {page1Header}
        </div>
        <div data-m-roster-cont="true" style={{ display: 'flow-root' }}>
          {contHeader}
        </div>
        <table>
          {colgroup}
          <thead data-m-roster-thead="true">{tableHead.props.children}</thead>
          <tbody>
            {sortedRows.map((s, i) => (
              <tr
                key={s.id}
                data-m-roster-row={i}
                style={{ fontSize: '8.8pt', lineHeight: 1.22 }}
              >
                {renderRow(s, i).props.children}
              </tr>
            ))}
          </tbody>
          <tfoot data-m-roster-tfoot="true">{summaryFooterRow}</tfoot>
        </table>
        <div data-m-roster-closing="true" style={{ display: 'flow-root' }}>
          {closingBlock}
        </div>
      </MeasureHost>

      {pages.map((chunk, pIdx) => {
        const isLastPage = pIdx === pages.length - 1;
        const nextChunkEmpty = !isLastPage && pages[pIdx + 1].rows.length === 0;
        const showTable = chunk.rows.length > 0 || sortedRows.length === 0;
        const showFooter = sortedRows.length > 0 && (isLastPage || nextChunkEmpty);
        return (
          <SheetFrame
            key={pIdx}
            page={pIdx + 1}
            total={totalPages}
            label={
              chunk.isFirst
                ? 'Bảng tổng hợp & xếp loại đảng viên'
                : chunk.rows.length === 0
                  ? 'Bảng tổng hợp · Xác nhận & Chữ ký'
                  : 'Bảng tổng hợp & xếp loại (tiếp)'
            }
          >
            {chunk.isFirst ? page1Header : contHeader}

            {showTable && (
              <table>
                {colgroup}
                {tableHead}
                <tbody>
                  {sortedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        style={{
                          textAlign: 'center',
                          padding: '16px 8px',
                          fontStyle: 'italic',
                          fontSize: '10pt',
                        }}
                      >
                        Chưa có dữ liệu phiếu đánh giá nào thuộc phạm vi đã chọn.
                      </td>
                    </tr>
                  ) : (
                    chunk.rows.map((s, localIdx) =>
                      renderRow(s, chunk.startIndex + localIdx)
                    )
                  )}
                  {showFooter && summaryFooterRow}
                </tbody>
              </table>
            )}

            {chunk.includeClosing && closingBlock}
          </SheetFrame>
        );
      })}
    </div>
  );
}
