import { useLayoutEffect, useRef, useState } from 'react';
import { QUESTION_GROUPS } from '../../data/questions';
import { AggregatedReport } from '../../lib/stats';
import { ReportSettings } from '../../types';
import {
  MeasureHost,
  measureOuterHeight,
  renderFormattedInline,
  SheetFrame,
} from './printUtils';

interface ReportAndAppendixPrintProps {
  report: AggregatedReport;
  settings: ReportSettings;
}

export function ReportAndAppendixPrint({ report, settings }: ReportAndAppendixPrintProps) {
  const numCell = (n: number, cellStyle?: React.CSSProperties) => (
    <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums', ...cellStyle }}>{n}</td>
  );

  const renderAppendixTable = (groupId: number) => {
    const group = QUESTION_GROUPS.find((g) => g.id === groupId)!;
    const rows = report.questionStats.filter((q) => q.groupId === groupId);
    return (
      <div key={groupId} className="doc-keep-together" style={{ marginBottom: '12px' }}>
        <div
          style={{
            fontWeight: 700,
            fontSize: '11.5pt',
            marginBottom: '3px',
            paddingLeft: '4mm',
            lineHeight: 1.25,
          }}
        >
          {group.appendixTitle}
        </div>
        <table style={{ fontSize: '10.5pt', lineHeight: 1.18 }}>
          <colgroup>
            <col style={{ width: '15%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '21.5%' }} />
            <col style={{ width: '21.5%' }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ padding: '3px 4px' }}>Câu hỏi</th>
              <th style={{ padding: '3px 4px' }}>Chọn A</th>
              <th style={{ padding: '3px 4px' }}>Chọn B</th>
              <th style={{ padding: '3px 4px' }}>Chọn C</th>
              <th style={{ padding: '3px 4px' }}>Tổng số trả lời</th>
              <th style={{ padding: '3px 4px' }}>Số trả lời đúng</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={{ textAlign: 'center', padding: '2.2px 4px', height: '5.5mm' }}>
                  Câu {r.number}
                </td>
                {numCell(r.countA, { padding: '2.2px 4px', height: '5.5mm' })}
                {numCell(r.countB, { padding: '2.2px 4px', height: '5.5mm' })}
                {numCell(r.countC, { padding: '2.2px 4px', height: '5.5mm' })}
                {numCell(r.totalAnswered, { padding: '2.2px 4px', height: '5.5mm' })}
                {numCell(r.correctCount, { padding: '2.2px 4px', height: '5.5mm' })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const recipientsLines = (settings.recipients || '- Ban Xây dựng Đảng;\n- Lưu Chi bộ.')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  const partIIBlock = (
    <div>
      <div style={{ fontWeight: 700, fontSize: '12pt', marginBottom: '5px' }}>
        II- KẾT QUẢ KIỂM TRA NHẬN THỨC, LIÊN HỆ, VẬN DỤNG VÀ TUYÊN TRUYỀN
      </div>

      <div
        style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '4px', paddingLeft: '6mm' }}
      >
        1. Kết quả kiểm tra trắc nghiệm
      </div>
      <table style={{ fontSize: '11.2pt', lineHeight: 1.2, marginBottom: '10px' }}>
        <colgroup>
          <col style={{ width: '9%' }} />
          <col style={{ width: '44%' }} />
          <col style={{ width: '13%' }} />
          <col style={{ width: '17%' }} />
          <col style={{ width: '17%' }} />
        </colgroup>
        <thead>
          <tr>
            <th style={{ padding: '3.5px 4px' }}>STT</th>
            <th style={{ padding: '3.5px 6px' }}>Nhóm văn bản</th>
            <th style={{ padding: '3.5px 4px' }}>
              Số câu
              <br />
              hỏi
            </th>
            <th style={{ padding: '3.5px 4px' }}>
              Số lượt
              <br />
              trả lời đúng
            </th>
            <th style={{ padding: '3.5px 4px' }}>
              Tỷ lệ đúng
              <br />
              (%)
            </th>
          </tr>
        </thead>
        <tbody>
          {report.groupSummaries.map((g, idx) => (
            <tr key={g.groupId}>
              <td style={{ textAlign: 'center' }}>{idx + 1}</td>
              <td style={{ paddingLeft: '6px' }}>{g.shortTitle}</td>
              {numCell(g.questionCount)}
              {numCell(g.correctResponses)}
              <td style={{ textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                {g.percentCorrect.toFixed(1)}%
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={2} style={{ textAlign: 'center', fontWeight: 700 }}>
              Tổng cộng
            </td>
            <td style={{ textAlign: 'center', fontWeight: 700 }}>{report.totalQuizQuestions}</td>
            <td style={{ textAlign: 'center', fontWeight: 700 }}>{report.totalQuizCorrect}</td>
            <td style={{ textAlign: 'center', fontWeight: 700 }}>
              {report.overallQuizPercent.toFixed(1)}%
            </td>
          </tr>
        </tbody>
      </table>

      <div
        style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '4px', paddingLeft: '6mm' }}
      >
        2. Kết quả liên hệ, vận dụng và tham gia tuyên truyền
      </div>
      <table style={{ fontSize: '11.2pt', lineHeight: 1.2, marginBottom: '8px' }}>
        <colgroup>
          <col style={{ width: '9%' }} />
          <col style={{ width: '71%' }} />
          <col style={{ width: '20%' }} />
        </colgroup>
        <thead>
          <tr>
            <th style={{ padding: '3.5px 4px' }}>STT</th>
            <th style={{ padding: '3.5px 6px' }}>Nội dung</th>
            <th style={{ padding: '3.5px 4px' }}>
              Số lượng
              <br />
              (người)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ textAlign: 'center' }}>1</td>
            <td style={{ paddingLeft: '6px' }}>Liên hệ, vận dụng sát với chức trách, nhiệm vụ</td>
            {numCell(report.reflectionRelevantCount)}
          </tr>
          <tr>
            <td style={{ textAlign: 'center' }}>2</td>
            <td style={{ paddingLeft: '6px' }}>
              Liên hệ, vận dụng chưa sát hoặc chưa thực hiện
            </td>
            {numCell(report.reflectionNotRelevantCount)}
          </tr>
          <tr>
            <td style={{ textAlign: 'center' }}>3</td>
            <td style={{ paddingLeft: '6px' }}>Đã tham gia tuyên truyền, có minh chứng</td>
            {numCell(report.propagandaYesCount)}
          </tr>
          <tr>
            <td style={{ textAlign: 'center' }}>4</td>
            <td style={{ paddingLeft: '6px' }}>
              Chưa tham gia tuyên truyền hoặc chưa có minh chứng
            </td>
            {numCell(report.propagandaNoCount)}
          </tr>
        </tbody>
      </table>

      <div style={{ marginBottom: '10px', fontSize: '11.5pt', lineHeight: 1.38 }}>
        {settings.propagandaSummary ? (
          <p style={{ textAlign: 'justify', textIndent: '10mm' }}>
            Khái quát hình thức, đối tượng và kết quả tuyên truyền:{' '}
            {renderFormattedInline(settings.propagandaSummary)}
          </p>
        ) : (
          <div>
            <div style={{ textIndent: '10mm' }}>
              Khái quát hình thức, đối tượng và kết quả tuyên truyền:
            </div>
            <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
            <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
          </div>
        )}
      </div>
    </div>
  );

  const partIIIBlock = (
    <div>
      <div style={{ fontWeight: 700, fontSize: '12pt', marginBottom: '5px' }}>
        III- ĐÁNH GIÁ CHUNG
      </div>

      <div style={{ fontSize: '11.2pt', lineHeight: 1.36, textAlign: 'justify' }}>
        <div style={{ paddingLeft: '6mm', marginBottom: '7px' }}>
          <div style={{ fontWeight: 700 }}>1. Kết quả đạt được:</div>
          {settings.achievements ? (
            <div style={{ whiteSpace: 'pre-wrap', textIndent: '8mm' }}>
              {renderFormattedInline(settings.achievements)}
            </div>
          ) : (
            <div>
              <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
              <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
            </div>
          )}
        </div>

        <div style={{ paddingLeft: '6mm', marginBottom: '7px' }}>
          <div style={{ fontWeight: 700 }}>
            2. Hạn chế, khó khăn, vướng mắc; nguyên nhân chưa hoàn thành:
          </div>
          {settings.limitations ? (
            <div style={{ whiteSpace: 'pre-wrap', textIndent: '8mm' }}>
              {renderFormattedInline(settings.limitations)}
            </div>
          ) : (
            <div>
              <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
              <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
            </div>
          )}
        </div>

        <div style={{ paddingLeft: '6mm', marginBottom: '10px' }}>
          <div style={{ fontWeight: 700 }}>3. Kiến nghị, đề xuất (nếu có):</div>
          {settings.recommendations ? (
            <div style={{ whiteSpace: 'pre-wrap', textIndent: '8mm' }}>
              {renderFormattedInline(settings.recommendations)}
            </div>
          ) : (
            <div className="doc-dotted-line" style={{ height: '6.2mm' }} />
          )}
        </div>
      </div>

      <p style={{ textIndent: '10mm', fontSize: '11.2pt', marginBottom: '12px' }}>
        Trên đây là Báo cáo kết quả thực hiện của {settings.reportAuthorLabel}.
      </p>

      <div
        className="doc-keep-together"
        style={{
          display: 'grid',
          gridTemplateColumns: '48% 52%',
          alignItems: 'start',
        }}
      >
        <div style={{ fontSize: '11pt', lineHeight: 1.38 }}>
          <div style={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '2px' }}>
            Nơi nhận:
          </div>
          {recipientsLines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
        <div style={{ textAlign: 'center', fontSize: '12pt', lineHeight: 1.28 }}>
          <div style={{ fontWeight: 700 }}>T/M {settings.branchName}</div>
          <div style={{ fontWeight: 700 }}>BÍ THƯ</div>
          <div style={{ height: '22mm' }} />
          <div style={{ fontWeight: 700 }}>{settings.secretaryName || ''}</div>
        </div>
      </div>
    </div>
  );

  // Measure real rendered heights of Part II & Part III to avoid unnecessary split OR clipping
  const measureHostRef = useRef<HTMLDivElement | null>(null);
  const [splitPartIII, setSplitPartIII] = useState(false);

  useLayoutEffect(() => {
    const checkFit = () => {
      const host = measureHostRef.current;
      if (!host) return;
      const ruler = host.parentElement?.querySelector<HTMLElement>('[data-measure-ruler="true"]');
      const p2 = host.querySelector<HTMLElement>('[data-m-r-part2="true"]');
      const p3 = host.querySelector<HTMLElement>('[data-m-r-part3="true"]');
      if (!ruler || !p2 || !p3) return;
      const safePagePx = ruler.getBoundingClientRect().height - 10;
      const combined = measureOuterHeight(p2) + measureOuterHeight(p3);
      setSplitPartIII(combined > safePagePx);
    };
    checkFit();
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) checkFit();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [settings, report]);

  const totalPages = splitPartIII ? 5 : 4;
  const appendixPage1 = splitPartIII ? 4 : 3;
  const appendixPage2 = splitPartIII ? 5 : 4;

  return (
    <div>
      {/* Off-screen exact DOM measurer */}
      <MeasureHost hostRef={measureHostRef}>
        <div data-m-r-part2="true" style={{ display: 'flow-root' }}>{partIIBlock}</div>
        <div data-m-r-part3="true" style={{ display: 'flow-root' }}>{partIIIBlock}</div>
      </MeasureHost>

      {/* =================== TRANG 1: BÁO CÁO (MỤC I) =================== */}
      <SheetFrame page={1} total={totalPages} label="Báo cáo kết quả · Mục I">
        <div className="doc-header-grid">
          <div style={{ fontSize: '11.5pt', lineHeight: 1.28 }}>
            <div>{settings.parentCommitteeName}</div>
            <div style={{ fontWeight: 700 }}>{settings.branchName}</div>
            <div style={{ fontWeight: 700, lineHeight: 1, marginTop: '1px' }}>*</div>
            <div style={{ marginTop: '3px' }}>
              Số: {settings.reportNumber || '......-BC/......'}
            </div>
          </div>
          <div style={{ fontSize: '11.5pt', lineHeight: 1.32 }}>
            <div className="doc-party-motto">ĐẢNG CỘNG SẢN VIỆT NAM</div>
            <div style={{ fontStyle: 'italic', marginTop: '10px' }}>
              {settings.reportPlace}, ngày {settings.reportDay || '...'} tháng{' '}
              {settings.reportMonth || '01'} năm {settings.reportYear || '2027'}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: '12px' }}>
          <div style={{ fontSize: '14pt', fontWeight: 700, marginBottom: '2px' }}>BÁO CÁO</div>
          <div style={{ fontSize: '12.5pt', fontWeight: 700, lineHeight: 1.28 }}>
            Kết quả đánh giá chất lượng, hiệu quả công tác nghiên cứu, học tập,
            <br />
            quán triệt và tuyên truyền các văn bản của Đảng
          </div>
          <div style={{ fontStyle: 'italic', fontSize: '12pt', marginTop: '2px' }}>
            ({settings.studyBatchLabel})
          </div>
          <div className="doc-title-rule" />
        </div>

        <p
          style={{
            textAlign: 'justify',
            textIndent: '10mm',
            fontSize: '12pt',
            lineHeight: 1.38,
            marginBottom: '10px',
          }}
        >
          Thực hiện {settings.dispatchRef}, {settings.reportAuthorLabel} báo cáo kết quả thực hiện
          như sau:
        </p>

        <div
          style={{
            fontWeight: 700,
            fontSize: '12pt',
            marginBottom: '5px',
            paddingLeft: '6mm',
          }}
        >
          I- KẾT QUẢ HỌC TẬP, QUÁN TRIỆT VÀ ĐÁNH GIÁ
        </div>

        <table style={{ fontSize: '11.2pt', lineHeight: 1.2 }}>
          <colgroup>
            <col style={{ width: '9%' }} />
            <col style={{ width: '71%' }} />
            <col style={{ width: '20%' }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ padding: '3.5px 4px' }}>STT</th>
              <th style={{ padding: '3.5px 6px' }}>Nội dung</th>
              <th style={{ padding: '3.5px 4px' }}>
                Số lượng
                <br />
                (người)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700 }}>A</td>
              <td colSpan={2} style={{ fontWeight: 700, paddingLeft: '6px' }}>
                Đối tượng học tập, đánh giá
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>1</td>
              <td style={{ paddingLeft: '6px' }}>Tổng số đảng viên của đảng bộ, chi bộ</td>
              {numCell(report.totalMembers)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>2</td>
              <td style={{ paddingLeft: '6px' }}>Cán bộ, đảng viên thuộc diện học tập, đánh giá</td>
              {numCell(report.eligibleMembers)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>3</td>
              <td style={{ paddingLeft: '6px' }}>Số được miễn học tập, đánh giá (nếu có)</td>
              {numCell(report.exemptMembers)}
            </tr>

            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700 }}>B</td>
              <td colSpan={2} style={{ fontWeight: 700, paddingLeft: '6px' }}>
                Kết quả học tập, quán triệt
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>4</td>
              <td style={{ paddingLeft: '6px' }}>Tham gia Hội nghị ngày 24/12/2026</td>
              {numCell(report.participatedProvincial)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>5</td>
              <td style={{ paddingLeft: '6px' }}>
                Tham gia hội nghị do cấp ủy cơ quan, địa phương tổ chức
              </td>
              {numCell(report.participatedLocal)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>6</td>
              <td style={{ paddingLeft: '6px' }}>
                Tham gia học bù, học bổ sung hoặc hình thức khác
              </td>
              {numCell(report.participatedMakeup)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>7</td>
              <td style={{ paddingLeft: '6px' }}>Tổng số đã học tập đầy đủ (không tính trùng)</td>
              {numCell(report.fullyStudiedCount)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>8</td>
              <td style={{ paddingLeft: '6px' }}>Số chưa học tập hoặc học tập chưa đầy đủ</td>
              {numCell(report.notFullyStudiedCount)}
            </tr>

            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700 }}>C</td>
              <td colSpan={2} style={{ fontWeight: 700, paddingLeft: '6px' }}>
                Kết quả kiểm tra, đánh giá và xếp loại
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>9</td>
              <td style={{ paddingLeft: '6px' }}>Số đã kiểm tra, đánh giá nhận thức</td>
              {numCell(report.evaluatedCount)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>10</td>
              <td style={{ paddingLeft: '6px' }}>Số chưa kiểm tra, đánh giá nhận thức</td>
              {numCell(report.notEvaluatedCount)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>11</td>
              <td style={{ paddingLeft: '6px' }}>Tốt (80–100 điểm)</td>
              {numCell(report.ratedGood)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>12</td>
              <td style={{ paddingLeft: '6px' }}>Đạt yêu cầu (70 đến dưới 80 điểm)</td>
              {numCell(report.ratedPass)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>13</td>
              <td style={{ paddingLeft: '6px' }}>Chưa đạt yêu cầu (dưới 70 điểm)</td>
              {numCell(report.ratedFail)}
            </tr>

            <tr>
              <td style={{ textAlign: 'center', fontWeight: 700 }}>D</td>
              <td colSpan={2} style={{ fontWeight: 700, paddingLeft: '6px' }}>
                Kết quả xác nhận hoàn thành
              </td>
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>14</td>
              <td style={{ paddingLeft: '6px' }}>Số được xác nhận hoàn thành</td>
              {numCell(report.confirmedCount)}
            </tr>
            <tr>
              <td style={{ textAlign: 'center' }}>15</td>
              <td style={{ paddingLeft: '6px' }}>Số chưa được xác nhận hoàn thành</td>
              {numCell(report.notConfirmedCount)}
            </tr>
          </tbody>
        </table>

        <p
          style={{
            marginTop: '10px',
            textAlign: 'justify',
            textIndent: '10mm',
            fontStyle: 'italic',
            fontSize: '11.5pt',
            lineHeight: 1.38,
          }}
        >
          <strong>
            <u>Lưu ý:</u>
          </strong>{' '}
          Tổng số đã học tập đầy đủ thống kê theo người, không cộng trùng các hình thức học tập.
          Xếp loại theo tổng điểm và minh chứng; không xác nhận hoàn thành nếu chưa học tập đầy
          đủ. Ghi 0 nếu không phát sinh.
        </p>
      </SheetFrame>

      {/* =================== TRANG 2: MỤC II (+ MỤC III NẾU VỪA) =================== */}
      <SheetFrame
        page={2}
        total={totalPages}
        label={
          splitPartIII ? 'Báo cáo kết quả · Mục II' : 'Báo cáo kết quả · Mục II, III & Chữ ký'
        }
      >
        {partIIBlock}
        {!splitPartIII && partIIIBlock}
      </SheetFrame>

      {splitPartIII && (
        <SheetFrame page={3} total={totalPages} label="Báo cáo kết quả · Mục III & Chữ ký">
          {partIIIBlock}
        </SheetFrame>
      )}

      {/* =================== PHỤ LỤC (BẢNG 1, 2, 3) =================== */}
      <SheetFrame page={appendixPage1} total={totalPages} label="Phụ lục thống kê · Nhóm 1, 2, 3">
        <div style={{ textAlign: 'center', marginBottom: '8px' }}>
          <div style={{ fontWeight: 700, fontSize: '13pt', lineHeight: 1.25 }}>PHỤ LỤC</div>
          <div style={{ fontWeight: 700, fontSize: '12.5pt', lineHeight: 1.25 }}>
            THỐNG KÊ CHI TIẾT KẾT QUẢ TRẢ LỜI CÂU HỎI TRẮC NGHIỆM
          </div>
          <div style={{ fontStyle: 'italic', fontSize: '11.5pt', marginTop: '2px' }}>
            (Kèm theo Báo cáo số {settings.reportNumber || '...-BC/...'} ngày{' '}
            {settings.reportDay || '...'}/{settings.reportMonth || '01'}/
            {settings.reportYear || '2027'})
          </div>
        </div>

        <p
          style={{
            textIndent: '10mm',
            textAlign: 'justify',
            fontSize: '11pt',
            lineHeight: 1.3,
            marginBottom: '10px',
          }}
        >
          Ghi số lượng người lựa chọn từng phương án; tổng số trả lời đúng căn cứ đáp án do Ban
          Tuyên giáo Tỉnh ủy cung cấp.
        </p>

        {renderAppendixTable(1)}
        {renderAppendixTable(2)}
        {renderAppendixTable(3)}
      </SheetFrame>

      {/* =================== PHỤ LỤC (BẢNG 4, 5) =================== */}
      <SheetFrame page={appendixPage2} total={totalPages} label="Phụ lục thống kê · Nhóm 4, 5">
        <div style={{ marginTop: '2px' }}>
          {renderAppendixTable(4)}
          {renderAppendixTable(5)}
        </div>
      </SheetFrame>
    </div>
  );
}
