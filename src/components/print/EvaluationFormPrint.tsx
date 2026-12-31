import { useMemo } from 'react';
import { getQuestionsByGroup, QUESTION_GROUPS, TOTAL_QUESTIONS } from '../../data/questions';
import { isFullyStudied } from '../../lib/stats';
import { EvaluationSubmission, ReportSettings } from '../../types';

interface EvaluationFormPrintProps {
  submission: EvaluationSubmission | null; // null = blank printable form
  settings: ReportSettings;
}

function SheetFrame({
  page,
  total,
  label,
  children,
}: {
  page: number;
  total: number;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="doc-sheet-item">
      <div className="doc-sheet-label no-print">
        <span>{label}</span>
        <span>
          Trang {page} / {total} · Khổ A4
        </span>
      </div>
      <section className="doc-sheet">
        {page > 1 && <div className="doc-page-num">{page}</div>}
        <div className="doc-sheet-body">{children}</div>
      </section>
    </div>
  );
}

function DottedLines({ count }: { count: number }) {
  return (
    <div style={{ marginTop: '2px', marginBottom: '2px' }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="doc-dotted-line" />
      ))}
    </div>
  );
}

function CheckBox({ checked }: { checked: boolean }) {
  return <span className="doc-checkbox">{checked ? '×' : ''}</span>;
}

function InlineDots({ width }: { width: string }) {
  return <span className="doc-inline-dots" style={{ width }} />;
}

function AnswerTableColGroup() {
  return (
    <colgroup>
      <col style={{ width: '18%' }} />
      <col style={{ width: '27.33%' }} />
      <col style={{ width: '27.33%' }} />
      <col style={{ width: '27.34%' }} />
    </colgroup>
  );
}

function AnswerRow({ label, chosen }: { label: string; chosen?: string }) {
  return (
    <tr>
      <td style={{ textAlign: 'left', paddingLeft: '10px', height: '6.5mm' }}>{label}</td>
      {(['A', 'B', 'C'] as const).map((opt) => (
        <td key={opt} style={{ textAlign: 'center', height: '6.5mm' }}>
          {chosen === opt ? <span className="doc-circle">{opt}</span> : opt}
        </td>
      ))}
    </tr>
  );
}

function normalizePartyNameForSentence(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'Đảng ủy trường Tiểu học và THCS Nguyễn Khuyến';
  return trimmed
    .replace(/^ĐẢNG BỘ\s+/i, 'Đảng bộ ')
    .replace(/^ĐẢNG ỦY\s+/i, 'Đảng ủy ');
}

/**
 * Safely renders simple Markdown bold (**...**) into React <strong> nodes
 * and strips any stray unmatched asterisks so official printouts stay clean.
 */
function renderFormattedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part.replace(/\*\*/g, '')}</span>;
  });
}

function plainTextLength(text: string): number {
  return text.replace(/\*\*/g, '').trim().length;
}

function isLikelySubheading(para: string): boolean {
  const stripped = para.replace(/\*\*/g, '').trim();
  if (stripped.length === 0 || stripped.length > 130) return false;
  // Whole paragraph wrapped in **...**
  if (/^\*\*[^*]+\*\*[:.]?$/.test(para.trim())) return true;
  // Numbered short section title like "1. Đối với..." or "a) ..."
  if (/^(\d+\.|[IVX]+\.|[a-z]\))\s+/.test(stripped) && !/[.!?]$/.test(stripped)) return true;
  return false;
}

// Conservative height calculation for 12pt Times New Roman, line-height 1.38 inside 165mm x 257mm.
// Real rendered line height ~= 16.6pt ~= 5.85mm.
// Real avg Vietnamese chars/line at 12pt in 165mm ~= 82–88; we budget 70 to guarantee safety cushion!
const CHARS_PER_LINE_12PT = 70;
const PAGE3_ESSAY_LINE_BUDGET = 6.5; // ~38mm under Bảng 3/4/5 + heading II, leaving generous bottom whitespace
const CONTINUATION_LINE_BUDGET = 33; // ~193–215mm inside 257mm box, always leaving >= 25mm clean bottom margin

interface EssayParagraph {
  text: string;
  isHeading: boolean;
  isContinuation?: boolean;
}

interface EssayPagePlan {
  page3Paras: EssayParagraph[];
  continuationPages: EssayParagraph[][];
  muc3OnSeparatePage: boolean;
}

function estimateParaLines(p: EssayParagraph): number {
  const len = plainTextLength(p.text);
  if (len === 0) return 0;
  // First line of body paragraph loses ~4 chars due to 10mm indent
  const effectiveChars = p.isHeading ? CHARS_PER_LINE_12PT - 2 : CHARS_PER_LINE_12PT;
  const adjustedLen = p.isHeading || p.isContinuation ? len : len + 5;
  const rawLines = Math.max(1, Math.ceil(adjustedLen / effectiveChars));
  return rawLines + (p.isHeading ? 0.5 : 0.45);
}

/**
 * Splits a single paragraph cleanly at sentence/clause boundaries (. ! ? ;),
 * falling back to word boundaries only if a single clause exceeds capacity.
 */
function splitParagraphToFit(
  para: EssayParagraph,
  maxLines: number
): [EssayParagraph | null, EssayParagraph | null] {
  if (maxLines < 1.8) return [null, para];

  const approxCharBudget = Math.floor((maxLines - 0.5) * CHARS_PER_LINE_12PT) - 6;
  const raw = para.text.trim();
  const minCleanBreak = Math.floor(approxCharBudget * 0.45);

  if (approxCharBudget < 35) return [null, para];

  // 1. Prefer full sentence end (. ! ?)
  let breakIdx = -1;
  for (let i = Math.min(approxCharBudget, raw.length - 1); i >= minCleanBreak; i--) {
    const ch = raw[i];
    const next = raw[i + 1];
    if ((ch === '.' || ch === '!' || ch === '?') && (!next || next === ' ')) {
      breakIdx = i + 1;
      break;
    }
  }

  // 2. Next prefer clause boundary (; or :)
  if (breakIdx === -1) {
    for (let i = Math.min(approxCharBudget, raw.length - 1); i >= minCleanBreak; i--) {
      const ch = raw[i];
      const next = raw[i + 1];
      if ((ch === ';' || ch === ':') && (!next || next === ' ')) {
        breakIdx = i + 1;
        break;
      }
    }
  }

  // 3. Fallback to word boundary (never chop a word or **bold** pair)
  if (breakIdx === -1) {
    const spaceIdx = raw.lastIndexOf(' ', approxCharBudget);
    if (spaceIdx > 20) {
      breakIdx = spaceIdx;
    } else {
      return [null, para];
    }
  }

  let headText = raw.slice(0, breakIdx).trimEnd();
  let tailText = raw.slice(breakIdx).trimStart();

  // Avoid splitting inside an unclosed **bold** marker
  const headBoldCount = (headText.match(/\*\*/g) || []).length;
  if (headBoldCount % 2 === 1) {
    const lastBoldOpen = headText.lastIndexOf('**');
    if (lastBoldOpen > 15) {
      tailText = headText.slice(lastBoldOpen) + ' ' + tailText;
      headText = headText.slice(0, lastBoldOpen).trimEnd();
    } else {
      return [null, para];
    }
  }

  if (!headText || !tailText) return [null, para];

  return [
    { text: headText, isHeading: para.isHeading, isContinuation: para.isContinuation },
    { text: tailText, isHeading: false, isContinuation: true },
  ];
}

function estimateMuc3Lines(s: EvaluationSubmission): number {
  const methodLines = s.propMethod
    ? Math.max(1.5, Math.ceil(plainTextLength(s.propMethod) / (CHARS_PER_LINE_12PT - 4)))
    : 2.6;
  const placeLines = s.propTimePlaceAudience
    ? Math.max(
        1.5,
        Math.ceil(plainTextLength(s.propTimePlaceAudience) / (CHARS_PER_LINE_12PT - 4))
      )
    : 2.6;
  // Heading (1.5) + Item 1 (3.8) + Item 2 label (1.3) + method + Item 3 label (1.3) + place + Signature block (8.0) + gaps (1.5)
  return 18.7 + methodLines + placeLines;
}

function buildEssayPlan(submission: EvaluationSubmission): EssayPagePlan {
  const rawLines = submission.practiceReflection
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const queue: EssayParagraph[] = rawLines.map((line) => ({
    text: line,
    isHeading: isLikelySubheading(line),
  }));

  const page3Paras: EssayParagraph[] = [];
  let usedPage3 = 0;

  while (queue.length > 0) {
    const next = queue[0];
    const needed = estimateParaLines(next);
    const remaining = PAGE3_ESSAY_LINE_BUDGET - usedPage3;

    // Never orphan a subheading at the very bottom of page 3
    if (next.isHeading && remaining < needed + 2.2) {
      break;
    }

    if (needed <= remaining) {
      page3Paras.push(queue.shift()!);
      usedPage3 += needed;
    } else {
      const [head, tail] = splitParagraphToFit(next, remaining);
      if (head && tail && !next.isHeading) {
        page3Paras.push(head);
        queue[0] = tail;
      }
      break;
    }
  }

  // If page 3 ended on a heading without any body line beneath it, move it to page 4
  if (page3Paras.length > 0 && page3Paras[page3Paras.length - 1].isHeading) {
    queue.unshift(page3Paras.pop()!);
  }

  const continuationPages: EssayParagraph[][] = [];
  let current: EssayParagraph[] = [];
  let used = 0;

  const flushPage = () => {
    if (current.length > 0) {
      continuationPages.push(current);
      current = [];
      used = 0;
    }
  };

  while (queue.length > 0) {
    const next = queue[0];
    const needed = estimateParaLines(next);
    const remaining = CONTINUATION_LINE_BUDGET - used;

    // Avoid leaving a heading alone at the bottom of a continuation page
    if (next.isHeading && current.length > 0 && remaining < needed + 2.8) {
      flushPage();
      continue;
    }

    if (needed <= remaining) {
      current.push(queue.shift()!);
      used += needed;
    } else if (current.length === 0 && needed > CONTINUATION_LINE_BUDGET) {
      // Single giant paragraph taller than an entire A4 page — split cleanly
      const [head, tail] = splitParagraphToFit(next, CONTINUATION_LINE_BUDGET);
      if (head && tail) {
        current.push(head);
        queue[0] = tail;
        flushPage();
      } else {
        current.push(queue.shift()!);
        flushPage();
      }
    } else {
      const [head, tail] = splitParagraphToFit(next, remaining);
      if (head && tail && !next.isHeading) {
        current.push(head);
        queue[0] = tail;
        flushPage();
      } else {
        flushPage();
      }
    }
  }

  if (current.length > 0) {
    continuationPages.push(current);
  }

  // Decide if Mục III + Signature fits cleanly at the bottom of the last continuation page
  const muc3Units = estimateMuc3Lines(submission);
  let muc3OnSeparatePage = false;

  if (continuationPages.length === 0) {
    muc3OnSeparatePage = true;
  } else {
    const lastPage = continuationPages[continuationPages.length - 1];
    const lastPageUsed = lastPage.reduce((sum, p) => sum + estimateParaLines(p), 0);
    if (lastPageUsed + muc3Units > CONTINUATION_LINE_BUDGET) {
      muc3OnSeparatePage = true;
    }
  }

  return {
    page3Paras,
    continuationPages,
    muc3OnSeparatePage,
  };
}

function renderEssayParagraphs(paras: EssayParagraph[]) {
  return (
    <div>
      {paras.map((p, i) => (
        <p
          key={i}
          style={{
            textAlign: p.isHeading ? 'left' : 'justify',
            textIndent: p.isHeading || p.isContinuation ? '0' : '10mm',
            fontWeight: p.isHeading ? 700 : 400,
            fontSize: '12pt',
            lineHeight: 1.38,
            marginTop: p.isHeading && i > 0 ? '7px' : '0',
            marginBottom: p.isHeading ? '3px' : '5px',
          }}
        >
          {renderFormattedInline(p.text)}
        </p>
      ))}
    </div>
  );
}

function Muc3AndSignature({ submission }: { submission: EvaluationSubmission | null }) {
  const s = submission;
  return (
    <div style={{ marginTop: '14px' }}>
      <div
        style={{
          fontWeight: 700,
          fontSize: '12pt',
          textIndent: '10mm',
          marginBottom: '6px',
        }}
      >
        III. THAM GIA TUYÊN TRUYỀN CÁC VĂN BẢN CỦA ĐẢNG CHO NHÂN DÂN
      </div>

      <div style={{ fontSize: '12pt', lineHeight: 1.48 }}>
        <div style={{ textIndent: '10mm', marginBottom: '4px' }}>
          <strong>1. Cách tham gia</strong> <i>(đánh dấu chéo vào ô phù hợp)</i>:
        </div>
        <div className="doc-check-item" style={{ paddingLeft: '14mm', marginBottom: '4px' }}>
          <CheckBox checked={Boolean(s?.propWithOrg)} />
          <span>Cùng cấp ủy, tổ chức đảng, cơ quan, đơn vị tuyên truyền;</span>
        </div>
        <div className="doc-check-item" style={{ paddingLeft: '14mm', marginBottom: '8px' }}>
          <CheckBox checked={Boolean(s?.propSelf)} />
          <span>Tự tuyên truyền.</span>
        </div>

        <div style={{ textIndent: '10mm', marginBottom: '2px' }}>
          <strong>2. Hình thức tuyên truyền</strong>{' '}
          <i>(trực tiếp, trên báo chí, nền tảng số, mạng xã hội...)</i>:
        </div>
        {s?.propMethod ? (
          <div
            style={{
              paddingLeft: '10mm',
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              fontSize: '12pt',
              lineHeight: 1.4,
              marginBottom: '8px',
            }}
          >
            {renderFormattedInline(s.propMethod)}
          </div>
        ) : (
          <DottedLines count={2} />
        )}

        <div style={{ textIndent: '10mm', marginTop: '6px', marginBottom: '2px' }}>
          <strong>3. Thời gian, địa điểm, đối tượng tuyên truyền:</strong>
        </div>
        {s?.propTimePlaceAudience ? (
          <div
            style={{
              paddingLeft: '10mm',
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              fontSize: '12pt',
              lineHeight: 1.4,
            }}
          >
            {renderFormattedInline(s.propTimePlaceAudience)}
          </div>
        ) : (
          <DottedLines count={2} />
        )}
      </div>

      <div
        className="doc-keep-together"
        style={{
          marginTop: '24px',
          display: 'flex',
          justifyContent: 'flex-end',
          paddingRight: '10mm',
        }}
      >
        <div style={{ textAlign: 'center', minWidth: '62mm', fontSize: '12.5pt' }}>
          <div style={{ fontWeight: 700 }}>Đảng viên thực hiện</div>
          <div style={{ fontStyle: 'italic', fontSize: '11.5pt' }}>(Ký, ghi rõ họ và tên)</div>
          <div style={{ height: '24mm' }} />
          <div style={{ fontWeight: 700 }}>{s?.fullName || ''}</div>
        </div>
      </div>
    </div>
  );
}

export function EvaluationFormPrint({ submission, settings }: EvaluationFormPrintProps) {
  const s = submission;
  const g1 = QUESTION_GROUPS[0];
  const g2 = QUESTION_GROUPS[1];
  const g3 = QUESTION_GROUPS[2];
  const g4 = QUESTION_GROUPS[3];
  const g5 = QUESTION_GROUPS[4];

  const g1Qs = getQuestionsByGroup(1);
  const g2Qs = getQuestionsByGroup(2);
  const g3Qs = getQuestionsByGroup(3);
  const g4Qs = getQuestionsByGroup(4);
  const g5Qs = getQuestionsByGroup(5);

  const branchDisplayUpper = (s?.partyCell || settings.branchName || 'CHI BỘ 1').toUpperCase();
  const branchShortLabel = s?.partyCell
    ? s.partyCell.replace(/^chi bộ\s*/i, '').trim()
    : (settings.branchName || 'CHI BỘ 1').replace(/^chi bộ\s*/i, '').trim();

  const dayText = s?.confirmDay || settings.reportDay || '......';
  const monthText = s?.confirmMonth || settings.reportMonth || '01';
  const yearText = s?.confirmYear || settings.reportYear || '2027';

  const accuracyPct =
    s && s.answeredCount > 0
      ? ((s.correctCount / TOTAL_QUESTIONS) * 100).toFixed(1)
      : '............';

  const hasEssay = Boolean(s?.practiceReflection?.trim());
  const essayPlan = useMemo(
    () => (s && hasEssay ? buildEssayPlan(s) : null),
    [s, hasEssay]
  );

  // Compute exact dynamic total pages
  const extraEssayPageCount = essayPlan
    ? essayPlan.continuationPages.length + (essayPlan.muc3OnSeparatePage ? 1 : 0)
    : 1; // Blank template has 1 page (Trang 4) for dotted lines + Mục III + Signature

  // Pages: 1 (Phần 1) + 2 (Bảng 1,2) + 3 (Bảng 3,4,5 + start of II) + extraEssayPageCount + 1 (Phần 3)
  const totalPages = 3 + extraEssayPageCount + 1;
  const part3PageNum = totalPages;

  return (
    <div>
      {/* =================== TRANG 1: THÔNG TIN CHUNG =================== */}
      <SheetFrame page={1} total={totalPages} label="Phiếu đánh giá · Phần 1">
        <div className="doc-header-grid">
          <div style={{ fontSize: '12pt', lineHeight: 1.3 }}>
            <div style={{ fontWeight: 400 }}>{settings.parentCommitteeName}</div>
            <div style={{ fontWeight: 700 }}>{branchDisplayUpper}</div>
            <div style={{ fontWeight: 700, marginTop: '2px', lineHeight: 1 }}>*</div>
          </div>
          <div style={{ fontSize: '12pt', lineHeight: 1.35 }}>
            <div className="doc-party-motto">ĐẢNG CỘNG SẢN VIỆT NAM</div>
            <div style={{ fontStyle: 'italic', marginTop: '10px' }}>
              {settings.reportPlace}, ngày {settings.reportDay || '......'} tháng{' '}
              {settings.reportMonth || '01'} năm {settings.reportYear || '2027'}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', margin: '14px 0 16px 0' }}>
          <div style={{ fontSize: '14pt', fontWeight: 700, marginBottom: '4px' }}>
            PHIẾU ĐÁNH GIÁ NHẬN THỨC
          </div>
          <div
            style={{
              fontSize: '12.5pt',
              fontWeight: 700,
              lineHeight: 1.35,
              maxWidth: '158mm',
              margin: '0 auto',
            }}
          >
            nghiên cứu, học tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy, Ban Thường
            vụ Tỉnh ủy triển khai các nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban
            Bí thư ({settings.studyBatchLabel})
          </div>
          <div className="doc-title-rule" />
        </div>

        <p
          style={{
            textAlign: 'justify',
            textIndent: '10mm',
            fontSize: '12.5pt',
            lineHeight: 1.42,
            marginBottom: '18px',
          }}
        >
          Thực hiện {settings.planRef1} và {settings.planRef2}; Cấp ủy{' '}
          <strong>{branchShortLabel ? `Chi bộ ${branchShortLabel}` : branchDisplayUpper}</strong>{' '}
          thuộc {normalizePartyNameForSentence(settings.parentCommitteeName)} triển khai phiếu đánh
          giá nhận thức học tập các nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban
          Bí thư ({settings.studyBatchLabel}), cụ thể như sau:
        </p>

        <div
          style={{
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '13pt',
            lineHeight: 1.35,
            margin: '16px 0 14px 0',
          }}
        >
          <div>PHẦN 1</div>
          <div>THÔNG TIN CHUNG CỦA ĐẢNG VIÊN</div>
        </div>

        <div style={{ fontSize: '12.5pt', lineHeight: 1.75 }}>
          <div className="doc-fill-row" style={{ marginBottom: '6px' }}>
            <strong className="doc-fill-label">1. Họ và tên:</strong>
            <span className="doc-fill-line">{s?.fullName || '\u00A0'}</span>
          </div>

          <div className="doc-fill-row" style={{ marginBottom: '6px' }}>
            <strong className="doc-fill-label">2. Chức vụ, đơn vị công tác:</strong>
            <span className="doc-fill-line">{s?.positionUnit || '\u00A0'}</span>
          </div>

          <div className="doc-fill-row" style={{ marginBottom: '10px' }}>
            <strong className="doc-fill-label">3. Sinh hoạt tại chi bộ:</strong>
            <span className="doc-fill-line">{s?.partyCell || '\u00A0'}</span>
          </div>

          <div style={{ marginTop: '8px', marginBottom: '8px' }}>
            <strong>4. THAM GIA HỌC TẬP, QUÁN TRIỆT</strong>{' '}
            <i>(đánh dấu chéo vào ô hội nghị đã tham gia học tập):</i>
          </div>

          <div className="doc-check-item" style={{ lineHeight: 1.5, marginBottom: '10px' }}>
            <CheckBox checked={Boolean(s?.studyProvincialConf)} />
            <div>
              Hội nghị trực tiếp kết hợp trực tuyến của Ban Thường vụ Tỉnh ủy về nghiên cứu, học
              tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy, Ban Thường vụ Tỉnh ủy
              triển khai một số nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban Bí
              thư; tổ chức ngày 24/12/2026, tham dự tại điểm cầu:
              <div className="doc-fill-row" style={{ marginTop: '2px' }}>
                <span className="doc-fill-line">{s?.studyProvincialLocation || '\u00A0'}</span>
              </div>
            </div>
          </div>

          <div className="doc-check-item" style={{ lineHeight: 1.48, marginBottom: '10px' }}>
            <CheckBox checked={Boolean(s?.studyLocalConf)} />
            <div>
              Học tập tại hội nghị của cấp ủy địa phương, cơ quan; thời gian học tập:{' '}
              {s?.studyLocalTime ? <span>{s.studyLocalTime}</span> : <InlineDots width="26mm" />};
              địa điểm:{' '}
              {s?.studyLocalLocation ? (
                <span>{s.studyLocalLocation}</span>
              ) : (
                <InlineDots width="44mm" />
              )}
            </div>
          </div>

          <div className="doc-check-item" style={{ lineHeight: 1.48 }}>
            <CheckBox checked={Boolean(s?.studyMakeupOrOther)} />
            <div>
              Tham gia hình thức khác (hoặc học bù) do chi bộ/đảng ủy tổ chức; thời gian học tập:{' '}
              {s?.studyMakeupTime ? (
                <span>{s.studyMakeupTime}</span>
              ) : (
                <InlineDots width="26mm" />
              )}
              ; địa điểm:{' '}
              {s?.studyMakeupLocation ? (
                <span>{s.studyMakeupLocation}</span>
              ) : (
                <InlineDots width="44mm" />
              )}
            </div>
          </div>
        </div>
      </SheetFrame>

      {/* =================== TRANG 2: PHẦN 2 (BẢNG 1 & BẢNG 2 TRỌN VẸN) =================== */}
      <SheetFrame page={2} total={totalPages} label="Phiếu đánh giá · Phần 2 (Bảng 1 & 2)">
        <div
          style={{
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '12.5pt',
            lineHeight: 1.3,
            marginBottom: '8px',
          }}
        >
          <div>PHẦN 2</div>
          <div>VỀ KIỂM TRA NHẬN THỨC VÀ THAM GIA TUYÊN TRUYỀN</div>
        </div>

        <div style={{ fontWeight: 700, fontSize: '12pt', marginBottom: '4px' }}>
          I. TRẢ LỜI CÂU HỎI TRẮC NGHIỆM
        </div>
        <p
          style={{
            textAlign: 'justify',
            textIndent: '10mm',
            fontSize: '12pt',
            lineHeight: 1.35,
            marginBottom: '10px',
          }}
        >
          Căn cứ bộ câu hỏi về nghiên cứu, học tập, quán triệt các văn bản nêu tại từng bảng dưới
          đây do chi bộ cung cấp, đồng chí khoanh tròn vào 01 phương án trả lời đúng nhất cho từng
          câu hỏi.
        </p>

        <div className="doc-keep-together" style={{ marginBottom: '11px' }}>
          <div style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '3px', paddingLeft: '6mm' }}>
            Bảng số 1
          </div>
          <table style={{ fontSize: '11pt', lineHeight: 1.24 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'left', fontWeight: 700, padding: '4px 7px' }}>
                  {g1.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g1Qs.map((q) => (
                <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={s?.answers?.[q.id]} />
              ))}
            </tbody>
          </table>
        </div>

        <div className="doc-keep-together">
          <div style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '3px', paddingLeft: '6mm' }}>
            Bảng số 2
          </div>
          <table style={{ fontSize: '11pt', lineHeight: 1.24 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'left', fontWeight: 700, padding: '4px 7px' }}>
                  {g2.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g2Qs.map((q) => (
                <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={s?.answers?.[q.id]} />
              ))}
            </tbody>
          </table>
        </div>
      </SheetFrame>

      {/* =================== TRANG 3: BẢNG 3, 4, 5 & MỞ ĐẦU MỤC II =================== */}
      <SheetFrame page={3} total={totalPages} label="Phiếu đánh giá · Bảng 3, 4, 5 & Mục II">
        <div className="doc-keep-together" style={{ marginBottom: '8px' }}>
          <div style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '2px', paddingLeft: '6mm' }}>
            Bảng số 3
          </div>
          <table style={{ fontSize: '11pt', lineHeight: 1.22 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'center', fontWeight: 700, padding: '4px 7px' }}>
                  {g3.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g3Qs.map((q) => (
                <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={s?.answers?.[q.id]} />
              ))}
            </tbody>
          </table>
        </div>

        <div className="doc-keep-together" style={{ marginBottom: '8px' }}>
          <div style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '2px', paddingLeft: '6mm' }}>
            Bảng số 4
          </div>
          <table style={{ fontSize: '11pt', lineHeight: 1.22 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'left', fontWeight: 700, padding: '4px 7px' }}>
                  {g4.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g4Qs.map((q) => (
                <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={s?.answers?.[q.id]} />
              ))}
            </tbody>
          </table>
        </div>

        <div className="doc-keep-together" style={{ marginBottom: '10px' }}>
          <div style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '2px', paddingLeft: '6mm' }}>
            Bảng số 5
          </div>
          <table style={{ fontSize: '11pt', lineHeight: 1.22 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'left', fontWeight: 700, padding: '4px 7px' }}>
                  {g5.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g5Qs.map((q) => (
                <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={s?.answers?.[q.id]} />
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ fontWeight: 700, fontSize: '12pt', lineHeight: 1.32, marginBottom: '5px' }}>
          II. LIÊN HỆ, CỤ THỂ HÓA VÀ VẬN DỤNG NỘI DUNG ĐÃ HỌC VÀO VỊ TRÍ VIỆC LÀM, CHỨC TRÁCH,
          NHIỆM VỤ CỦA BẢN THÂN
        </div>

        {essayPlan ? (
          essayPlan.page3Paras.length > 0 ? (
            renderEssayParagraphs(essayPlan.page3Paras)
          ) : (
            <div style={{ fontStyle: 'italic', fontSize: '11.5pt', color: '#444' }}>
              (Trình bày tiếp ở trang 4)
            </div>
          )
        ) : (
          <DottedLines count={4} />
        )}
      </SheetFrame>

      {/* =================== TRANG 4..N-1: TIẾP MỤC II, MỤC III & CHỮ KÝ =================== */}
      {essayPlan ? (
        <>
          {essayPlan.continuationPages.map((paras, idx) => {
            const pageNum = 4 + idx;
            const isLastContinuation = idx === essayPlan.continuationPages.length - 1;
            const showMuc3Here = isLastContinuation && !essayPlan.muc3OnSeparatePage;
            return (
              <SheetFrame
                key={`essay-${pageNum}`}
                page={pageNum}
                total={totalPages}
                label={
                  showMuc3Here
                    ? 'Phiếu đánh giá · Mục II (tiếp), Mục III & Chữ ký'
                    : 'Phiếu đánh giá · Mục II (tiếp)'
                }
              >
                {renderEssayParagraphs(paras)}
                {showMuc3Here && <Muc3AndSignature submission={s} />}
              </SheetFrame>
            );
          })}

          {essayPlan.muc3OnSeparatePage && (
            <SheetFrame
              page={4 + essayPlan.continuationPages.length}
              total={totalPages}
              label="Phiếu đánh giá · Mục III & Chữ ký"
            >
              <Muc3AndSignature submission={s} />
            </SheetFrame>
          )}
        </>
      ) : (
        <SheetFrame
          page={4}
          total={totalPages}
          label="Phiếu đánh giá · Mục II (tiếp), Mục III & Chữ ký"
        >
          <div style={{ marginBottom: '12px' }}>
            <DottedLines count={15} />
          </div>
          <Muc3AndSignature submission={null} />
        </SheetFrame>
      )}

      {/* =================== TRANG CUỐI: PHẦN 3 (XÁC NHẬN CẤP ỦY) =================== */}
      <SheetFrame
        page={part3PageNum}
        total={totalPages}
        label="Phiếu đánh giá · Phần 3 (Chấm điểm & Xác nhận)"
      >
        <div
          style={{
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '13pt',
            lineHeight: 1.35,
            marginBottom: '18px',
          }}
        >
          <div>PHẦN 3</div>
          <div>CHẤM ĐIỂM, NHẬN XÉT ĐÁNH GIÁ, XÁC NHẬN</div>
          <div>CỦA CẤP ỦY {branchDisplayUpper}</div>
        </div>

        <div style={{ fontSize: '12.5pt', lineHeight: 1.62, textAlign: 'justify' }}>
          <p style={{ textIndent: '10mm', marginBottom: '11px' }}>
            <strong>1. Tham gia nghiên cứu, học tập, quán triệt (tối đa 50 điểm):</strong> Đồng chí{' '}
            {s?.fullName ? <strong>{s.fullName}</strong> : <InlineDots width="42mm" />} đã tham gia
            nghiên cứu, học tập, quán triệt các văn bản đợt{' '}
            {s?.studyRemark || settings.studyBatchLabel || <InlineDots width="36mm" />}; điểm:{' '}
            <strong>{s?.isGraded ? `${s.scoreStudy}` : '......'}/50 điểm</strong>{' '}
            <i>
              (vắng có lý do chính đáng nhưng hoàn thành học bù và được xác nhận thì tính như tham
              gia đầy đủ).
            </i>
          </p>

          <p style={{ textIndent: '10mm', marginBottom: '6px' }}>
            <strong>2. Kết quả nhận thức qua học tập, quán triệt (tối đa 40 điểm):</strong>
          </p>
          <div style={{ paddingLeft: '10mm', marginBottom: '6px' }}>
            + Kiểm tra nhận thức có (câu trả lời đúng):{' '}
            <strong>{s ? s.correctCount : '...'}</strong>/{TOTAL_QUESTIONS} câu; đạt{' '}
            <strong>{accuracyPct}</strong>%;
          </div>
          <div style={{ paddingLeft: '10mm', marginBottom: '6px' }}>
            + Về liên hệ, cụ thể hóa, vận dụng thực tiễn nội dung đã học vào vị trí việc làm, chức
            trách, nhiệm vụ của bản thân: Đồng chí có liên hệ, vận dụng{' '}
            {s?.isGraded
              ? s.reflectionQuality === 'relevant'
                ? 'sát'
                : 'chưa sát'
              : 'sát (hoặc chưa sát)'}{' '}
            thực tiễn{' '}
            {s?.reflectionRemark ? <span>{s.reflectionRemark}</span> : <InlineDots width="46mm" />}
            ;
          </div>
          <div style={{ paddingLeft: '14mm', marginBottom: '11px' }}>
            - Điểm nhận thức:{' '}
            <strong>{s?.isGraded ? `${s.scoreAwareness}` : '......'}/40 điểm</strong>{' '}
            <i>(bằng điểm trắc nghiệm cộng điểm liên hệ, vận dụng).</i>
          </div>

          <p style={{ textIndent: '10mm', marginBottom: '11px' }}>
            <strong>3. Tham gia tuyên truyền các văn bản của Đảng (tối đa 10 điểm):</strong> Đồng
            chí <CheckBox checked={Boolean(s?.isGraded && s.hasPropaganda)} /> có{' '}
            <CheckBox checked={Boolean(s?.isGraded && !s.hasPropaganda)} /> chưa tham gia tuyên
            truyền nội dung đã học cho Nhân dân; minh chứng:{' '}
            {s?.propagandaEvidence ? (
              <span>{s.propagandaEvidence}</span>
            ) : (
              <InlineDots width="38mm" />
            )}
            ; điểm: <strong>{s?.isGraded ? `${s.scorePropaganda}` : '......'}/10 điểm</strong>{' '}
            <i>(chưa tham gia thì 0 điểm).</i>
          </p>

          <p style={{ textIndent: '10mm', marginBottom: '11px' }}>
            <strong>4. Tổng điểm:</strong>{' '}
            <strong>{s?.isGraded ? `${s.totalScore}` : '......'}/100 điểm.</strong> Xếp loại căn cứ
            đồng thời vào tổng điểm và minh chứng của từng tiêu chí:{' '}
            <CheckBox checked={Boolean(s?.isGraded && s.classification === 'tot')} /> Tốt{' '}
            <i>(từ 80 đến 100 điểm)</i>;{' '}
            <CheckBox checked={Boolean(s?.isGraded && s.classification === 'dat')} /> Đạt yêu cầu{' '}
            <i>(từ 70 đến dưới 80 điểm)</i>;{' '}
            <CheckBox checked={Boolean(s?.isGraded && s.classification === 'chua_dat')} /> Chưa đạt
            yêu cầu <i>(dưới 70 điểm)</i>.
          </p>

          <p style={{ textIndent: '10mm', marginBottom: '22px' }}>
            <strong>5. Xác nhận:</strong> Đồng chí{' '}
            {s?.fullName ? <strong>{s.fullName}</strong> : <InlineDots width="44mm" />}{' '}
            {s?.isConfirmed && isFullyStudied(s)
              ? 'đã hoàn thành'
              : s?.isGraded
                ? 'chưa hoàn thành'
                : 'hoàn thành'}{' '}
            đợt nghiên cứu, học tập, quán triệt và tuyên truyền các văn bản của Đảng.
          </p>
        </div>

        <div
          className="doc-keep-together"
          style={{ display: 'flex', justifyContent: 'flex-end', paddingRight: '6mm' }}
        >
          <div style={{ textAlign: 'center', minWidth: '76mm', fontSize: '12.5pt' }}>
            <div style={{ fontStyle: 'italic', marginBottom: '4px' }}>
              {settings.reportPlace}, ngày {dayText} tháng {monthText} năm {yearText}
            </div>
            <div style={{ fontWeight: 700 }}>T/M CẤP ỦY {branchDisplayUpper}</div>
            <div style={{ fontWeight: 700 }}>BÍ THƯ</div>
            <div style={{ height: '26mm' }} />
            <div style={{ fontWeight: 700 }}>{settings.secretaryName || ''}</div>
          </div>
        </div>
      </SheetFrame>
    </div>
  );
}
