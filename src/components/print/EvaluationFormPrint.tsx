import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getQuestionsByGroup, QUESTION_GROUPS, TOTAL_QUESTIONS } from '../../data/questions';
import { isFullyStudied } from '../../lib/stats';
import { EvaluationSubmission, ReportSettings } from '../../types';
import {
  CheckboxMark,
  isLikelySubheading,
  MeasureHost,
  measureOuterHeight,
  renderFormattedInline,
  SheetFrame,
  splitIntoSentences,
  splitWordsBalanced,
} from './printUtils';

interface EvaluationFormPrintProps {
  submission: EvaluationSubmission | null; // null = blank printable form
  settings: ReportSettings;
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
  return <CheckboxMark checked={checked} />;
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

function AnswerRow({
  label,
  chosen,
  rowHeight = '6.5mm',
}: {
  label: string;
  chosen?: string;
  rowHeight?: string;
}) {
  return (
    <tr>
      <td style={{ textAlign: 'left', paddingLeft: '10px', height: rowHeight }}>{label}</td>
      {(['A', 'B', 'C'] as const).map((opt) => (
        <td key={opt} style={{ textAlign: 'center', height: rowHeight }}>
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

function paraStyle(p: EssayParagraph, isFirstOnPage: boolean): React.CSSProperties {
  return {
    textAlign: p.isHeading ? 'left' : 'justify',
    textIndent: p.isHeading || p.isContinuation ? '0' : '10mm',
    fontWeight: p.isHeading ? 700 : 400,
    fontSize: '11.5pt',
    lineHeight: 1.32,
    marginTop: p.isHeading && !isFirstOnPage ? '6px' : '0',
    marginBottom: p.isHeading ? '2px' : '4px',
  };
}

function renderEssayParagraphs(paras: EssayParagraph[]) {
  return (
    <div>
      {paras.map((p, i) => (
        <p key={i} style={paraStyle(p, i === 0)}>
          {renderFormattedInline(p.text)}
        </p>
      ))}
    </div>
  );
}

function QuizTablesPage3Content({
  submission,
}: {
  submission: EvaluationSubmission | null;
}) {
  const g3 = QUESTION_GROUPS[2];
  const g4 = QUESTION_GROUPS[3];
  const g5 = QUESTION_GROUPS[4];
  const g3Qs = getQuestionsByGroup(3);
  const g4Qs = getQuestionsByGroup(4);
  const g5Qs = getQuestionsByGroup(5);

  return (
    <>
      <div className="doc-keep-together" style={{ marginBottom: '8px' }}>
        <div
          style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '2px', paddingLeft: '6mm' }}
        >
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
              <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={submission?.answers?.[q.id]} />
            ))}
          </tbody>
        </table>
      </div>

      <div className="doc-keep-together" style={{ marginBottom: '8px' }}>
        <div
          style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '2px', paddingLeft: '6mm' }}
        >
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
              <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={submission?.answers?.[q.id]} />
            ))}
          </tbody>
        </table>
      </div>

      <div className="doc-keep-together" style={{ marginBottom: '10px' }}>
        <div
          style={{ fontWeight: 700, fontSize: '11.5pt', marginBottom: '2px', paddingLeft: '6mm' }}
        >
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
              <AnswerRow key={q.id} label={`Câu ${q.number}`} chosen={submission?.answers?.[q.id]} />
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ fontWeight: 700, fontSize: '12pt', lineHeight: 1.32, marginBottom: '5px' }}>
        II. LIÊN HỆ, CỤ THỂ HÓA VÀ VẬN DỤNG NỘI DUNG ĐÃ HỌC VÀO VỊ TRÍ VIỆC LÀM, CHỨC TRÁCH,
        NHIỆM VỤ CỦA BẢN THÂN
      </div>
    </>
  );
}

function Muc3AndSignature({ submission }: { submission: EvaluationSubmission | null }) {
  const s = submission;
  return (
    <div style={{ marginTop: '10px' }}>
      <div
        style={{
          fontWeight: 700,
          fontSize: '11.5pt',
          textIndent: '10mm',
          marginBottom: '4px',
        }}
      >
        III. THAM GIA TUYÊN TRUYỀN CÁC VĂN BẢN CỦA ĐẢNG CHO NHÂN DÂN
      </div>

      <div style={{ fontSize: '11.5pt', lineHeight: 1.36 }}>
        <div style={{ textIndent: '10mm', marginBottom: '2px' }}>
          <strong>1. Cách tham gia</strong> <i>(đánh dấu chéo vào ô phù hợp)</i>:
        </div>
        <div className="doc-check-item" style={{ paddingLeft: '14mm', marginBottom: '2px' }}>
          <CheckBox checked={Boolean(s?.propWithOrg)} />
          <span>Cùng cấp ủy, tổ chức đảng, cơ quan, đơn vị tuyên truyền;</span>
        </div>
        <div className="doc-check-item" style={{ paddingLeft: '14mm', marginBottom: '5px' }}>
          <CheckBox checked={Boolean(s?.propSelf)} />
          <span>Tự tuyên truyền.</span>
        </div>

        <div style={{ textIndent: '10mm', marginBottom: '1px' }}>
          <strong>2. Hình thức tuyên truyền</strong>{' '}
          <i>(trực tiếp, trên báo chí, nền tảng số, mạng xã hội...)</i>:
        </div>
        {s?.propMethod ? (
          <div
            style={{
              paddingLeft: '10mm',
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              fontSize: '11.5pt',
              lineHeight: 1.32,
              marginBottom: '5px',
            }}
          >
            {renderFormattedInline(s.propMethod)}
          </div>
        ) : (
          <DottedLines count={2} />
        )}

        <div style={{ textIndent: '10mm', marginTop: '4px', marginBottom: '1px' }}>
          <strong>3. Thời gian, địa điểm, đối tượng tuyên truyền:</strong>
        </div>
        {s?.propTimePlaceAudience ? (
          <div
            style={{
              paddingLeft: '10mm',
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              fontSize: '11.5pt',
              lineHeight: 1.32,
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
          marginTop: '14px',
          display: 'flex',
          justifyContent: 'flex-end',
          paddingRight: '10mm',
        }}
      >
        <div style={{ textAlign: 'center', minWidth: '62mm', fontSize: '12pt', lineHeight: 1.28 }}>
          <div style={{ fontWeight: 700 }}>Đảng viên thực hiện</div>
          <div style={{ fontStyle: 'italic', fontSize: '11pt' }}>(Ký, ghi rõ họ và tên)</div>
          <div style={{ height: '19mm' }} />
          <div style={{ fontWeight: 700 }}>
            {s?.fullName ? s.fullName.trim().toLocaleUpperCase('vi-VN') : ''}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Helper to find the longest prefix of `units` whose exact DOM-rendered height fits in `maxPx`.
 */
function findFittingPrefixCount(
  probeEl: HTMLElement,
  units: string[],
  isContinuation: boolean,
  maxPx: number
): number {
  if (units.length === 0 || maxPx <= 0) return 0;

  probeEl.style.textAlign = 'justify';
  probeEl.style.textIndent = isContinuation ? '0' : '10mm';
  probeEl.style.fontWeight = '400';
  probeEl.style.fontSize = '11.5pt';
  probeEl.style.lineHeight = '1.32';
  probeEl.style.marginTop = '0';
  probeEl.style.marginBottom = '4px';

  const measureText = (txt: string) => {
    probeEl.textContent = txt.replace(/\*\*/g, '');
    return measureOuterHeight(probeEl);
  };

  let lo = 1;
  let hi = units.length;
  let best = 0;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = units.slice(0, mid).join(' ');
    const h = measureText(candidate);
    if (h <= maxPx) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return best;
}

export function EvaluationFormPrint({ submission, settings }: EvaluationFormPrintProps) {
  const s = submission;
  const g1 = QUESTION_GROUPS[0];
  const g2 = QUESTION_GROUPS[1];
  const g1Qs = getQuestionsByGroup(1);
  const g2Qs = getQuestionsByGroup(2);

  const branchDisplayUpper = (s?.partyCell || settings.branchName || 'CHI BỘ 1').toUpperCase();
  const branchShortLabel = s?.partyCell
    ? s.partyCell.replace(/^chi bộ\s*/i, '').trim()
    : (settings.branchName || 'CHI BỘ 1').replace(/^chi bộ\s*/i, '').trim();
  const memberNameUpper = s?.fullName ? s.fullName.trim().toLocaleUpperCase('vi-VN') : '';

  const dayText = s?.confirmDay || settings.reportDay || '......';
  const monthText = s?.confirmMonth || settings.reportMonth || '01';
  const yearText = s?.confirmYear || settings.reportYear || '2027';

  const accuracyPct =
    s && s.answeredCount > 0
      ? ((s.correctCount / TOTAL_QUESTIONS) * 100).toFixed(1)
      : '............';

  const rawEssayParas = useMemo<EssayParagraph[]>(() => {
    if (!s?.practiceReflection?.trim()) return [];
    return s.practiceReflection
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((line) => ({
        text: line,
        isHeading: isLikelySubheading(line),
      }));
  }, [s?.practiceReflection]);

  const hasEssay = rawEssayParas.length > 0;
  const measureHostRef = useRef<HTMLDivElement | null>(null);
  const [measuredPlan, setMeasuredPlan] = useState<EssayPagePlan | null>(null);

  useLayoutEffect(() => {
    if (!hasEssay) {
      setMeasuredPlan(null);
      return;
    }

    const computeLayout = () => {
      const host = measureHostRef.current;
      if (!host) return;
      const rootWrapper = host.parentElement;
      const ruler = rootWrapper?.querySelector<HTMLElement>('[data-measure-ruler="true"]');
      const p3TopEl = host.querySelector<HTMLElement>('[data-m-p3top="true"]');
      const muc3El = host.querySelector<HTMLElement>('[data-m-muc3="true"]');
      const probeEl = host.querySelector<HTMLElement>('[data-m-probe="true"]');

      if (!ruler || !p3TopEl || !muc3El || !probeEl) return;

      // Exact live browser height of 257mm printable box minus a crisp 10px breathing cushion
      const usablePx = ruler.getBoundingClientRect().height;
      if (usablePx <= 100) return;
      const safePagePx = usablePx - 10;

      const p3TopPx = measureOuterHeight(p3TopEl);
      const muc3Px = measureOuterHeight(muc3El);
      const p3AvailPx = Math.max(0, safePagePx - p3TopPx);

      const measurePara = (p: EssayParagraph, isFirstOnPage: boolean): number => {
        probeEl.style.textAlign = p.isHeading ? 'left' : 'justify';
        probeEl.style.textIndent = p.isHeading || p.isContinuation ? '0' : '10mm';
        probeEl.style.fontWeight = p.isHeading ? '700' : '400';
        probeEl.style.fontSize = '11.5pt';
        probeEl.style.lineHeight = '1.32';
        probeEl.style.marginTop = p.isHeading && !isFirstOnPage ? '6px' : '0';
        probeEl.style.marginBottom = p.isHeading ? '2px' : '4px';
        probeEl.textContent = p.text.replace(/\*\*/g, '');
        return measureOuterHeight(probeEl);
      };

      const splitParaToFitPx = (
        para: EssayParagraph,
        availPx: number
      ): [EssayParagraph | null, EssayParagraph | null] => {
        if (para.isHeading || availPx < 36) return [null, para];

        // 1. Try clean sentence/clause splitting first (. ! ? ;)
        const sentences = splitIntoSentences(para.text);
        if (sentences.length > 1) {
          const fitCount = findFittingPrefixCount(
            probeEl,
            sentences,
            Boolean(para.isContinuation),
            availPx
          );
          if (fitCount > 0 && fitCount < sentences.length) {
            return [
              {
                text: sentences.slice(0, fitCount).join(' '),
                isHeading: false,
                isContinuation: para.isContinuation,
              },
              {
                text: sentences.slice(fitCount).join(' '),
                isHeading: false,
                isContinuation: true,
              },
            ];
          }
          // If even sentence 1 doesn't fit whole, fall through to balanced word split ONLY if room >= 56px
          if (fitCount === 0 && availPx < 56) {
            return [null, para];
          }
        }

        // 2. Fallback: balanced word splitting (keeps **bold** pairs intact) so page fills evenly
        const words = splitWordsBalanced(para.text);
        if (words.length <= 4) return [null, para];
        const fitWords = findFittingPrefixCount(
          probeEl,
          words,
          Boolean(para.isContinuation),
          availPx
        );
        if (fitWords < 5 || fitWords >= words.length) return [null, para];
        return [
          {
            text: words.slice(0, fitWords).join(' '),
            isHeading: false,
            isContinuation: para.isContinuation,
          },
          {
            text: words.slice(fitWords).join(' '),
            isHeading: false,
            isContinuation: true,
          },
        ];
      };

      const queue: EssayParagraph[] = rawEssayParas.map((p) => ({ ...p }));

      // ---- Pack Page 3 (under Bảng 3, 4, 5 + Heading II) ----
      const page3Paras: EssayParagraph[] = [];
      let usedP3 = 0;

      while (queue.length > 0) {
        const next = queue[0];
        const remaining = p3AvailPx - usedP3;
        if (remaining < 24) break;

        const needed = measurePara(next, page3Paras.length === 0);

        // Keep subheading glued to at least ~2 lines of following paragraph
        if (next.isHeading && remaining < needed + 52) {
          break;
        }

        if (needed <= remaining) {
          page3Paras.push(queue.shift()!);
          usedP3 += needed;
        } else {
          const [head, tail] = splitParaToFitPx(next, remaining);
          if (head && tail) {
            page3Paras.push(head);
            queue[0] = tail;
          }
          break;
        }
      }

      // Never end page 3 on a dangling subheading
      if (page3Paras.length > 0 && page3Paras[page3Paras.length - 1].isHeading) {
        queue.unshift(page3Paras.pop()!);
      }

      // ---- Pack Continuation Pages (Page 4, 5, ...) ----
      const continuationPages: EssayParagraph[][] = [];
      let current: EssayParagraph[] = [];
      let used = 0;

      const flush = () => {
        if (current.length > 0) {
          continuationPages.push(current);
          current = [];
          used = 0;
        }
      };

      while (queue.length > 0) {
        const next = queue[0];
        const remaining = safePagePx - used;
        const needed = measurePara(next, current.length === 0);

        // Keep subheading glued to at least ~2 lines of following paragraph
        if (next.isHeading && current.length > 0 && remaining < needed + 54) {
          flush();
          continue;
        }

        if (needed <= remaining) {
          current.push(queue.shift()!);
          used += needed;
        } else {
          const [head, tail] = splitParaToFitPx(next, remaining);
          if (head && tail) {
            current.push(head);
            queue[0] = tail;
            flush();
          } else if (current.length === 0) {
            // Failsafe: never infinite-loop on an extraordinary token
            current.push(queue.shift()!);
            flush();
          } else {
            flush();
          }
        }
      }

      if (current.length > 0) {
        continuationPages.push(current);
      }

      // ---- Decide whether Mục III + Signature fits cleanly at bottom of last continuation page ----
      let muc3OnSeparatePage = false;
      if (continuationPages.length === 0) {
        muc3OnSeparatePage = true;
      } else {
        const lastPage = continuationPages[continuationPages.length - 1];
        const lastUsedPx = lastPage.reduce(
          (sum, p, idx) => sum + measurePara(p, idx === 0),
          0
        );
        if (lastUsedPx + muc3Px > safePagePx) {
          muc3OnSeparatePage = true;
        }
      }

      // Clear probe text
      probeEl.textContent = '';

      setMeasuredPlan({
        page3Paras,
        continuationPages,
        muc3OnSeparatePage,
      });
    };

    computeLayout();

    // Re-measure cleanly once web fonts finish loading
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) computeLayout();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [hasEssay, rawEssayParas, s]);

  const activePlan = hasEssay ? measuredPlan : null;

  const extraEssayPageCount = hasEssay
    ? activePlan
      ? activePlan.continuationPages.length + (activePlan.muc3OnSeparatePage ? 1 : 0)
      : 1
    : 1;

  const totalPages = 3 + extraEssayPageCount + 1;
  const part3PageNum = totalPages;

  return (
    <div>
      {/* Off-screen DOM measurer using exact browser font metrics */}
      {hasEssay && (
        <MeasureHost hostRef={measureHostRef}>
          <div data-m-p3top="true" style={{ display: 'flow-root' }}>
            <QuizTablesPage3Content submission={s} />
          </div>
          <div data-m-muc3="true" style={{ display: 'flow-root' }}>
            <Muc3AndSignature submission={s} />
          </div>
          <p data-m-probe="true" style={{ margin: 0 }} />
        </MeasureHost>
      )}

      {/* =================== TRANG 1: THÔNG TIN CHUNG =================== */}
      <SheetFrame page={1} total={totalPages} label="Phiếu đánh giá · Phần 1">
        <div className="doc-header-grid" style={{ marginBottom: '22px' }}>
          <div style={{ fontSize: '12.5pt', lineHeight: 1.35 }}>
            <div style={{ fontWeight: 400 }}>{settings.parentCommitteeName}</div>
            <div style={{ fontWeight: 700 }}>{branchDisplayUpper}</div>
            <div style={{ fontWeight: 700, marginTop: '3px', lineHeight: 1 }}>*</div>
          </div>
          <div style={{ fontSize: '12.5pt', lineHeight: 1.38 }}>
            <div className="doc-party-motto">ĐẢNG CỘNG SẢN VIỆT NAM</div>
            <div style={{ fontStyle: 'italic', marginTop: '14px' }}>
              {settings.reportPlace}, ngày {settings.reportDay || '......'} tháng{' '}
              {settings.reportMonth || '01'} năm {settings.reportYear || '2027'}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', margin: '18px 0 22px 0' }}>
          <div style={{ fontSize: '14.5pt', fontWeight: 700, marginBottom: '6px' }}>
            PHIẾU ĐÁNH GIÁ NHẬN THỨC
          </div>
          <div
            style={{
              fontSize: '13pt',
              fontWeight: 700,
              lineHeight: 1.4,
              maxWidth: '158mm',
              margin: '0 auto',
            }}
          >
            nghiên cứu, học tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy, Ban Thường
            vụ Tỉnh ủy triển khai các nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban
            Bí thư ({settings.studyBatchLabel})
          </div>
          <div className="doc-title-rule" style={{ marginTop: '8px' }} />
        </div>

        <p
          style={{
            textAlign: 'justify',
            textIndent: '10mm',
            fontSize: '13pt',
            lineHeight: 1.5,
            marginBottom: '24px',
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
            fontSize: '13.5pt',
            lineHeight: 1.4,
            margin: '20px 0 18px 0',
          }}
        >
          <div>PHẦN 1</div>
          <div>THÔNG TIN CHUNG CỦA ĐẢNG VIÊN</div>
        </div>

        <div style={{ fontSize: '13pt', lineHeight: 1.85 }}>
          <div className="doc-fill-row" style={{ marginBottom: '10px' }}>
            <strong className="doc-fill-label">1. Họ và tên:</strong>
            <span
              className="doc-fill-line"
              style={{ fontWeight: memberNameUpper ? 700 : 400 }}
            >
              {memberNameUpper || '\u00A0'}
            </span>
          </div>

          <div className="doc-fill-row" style={{ marginBottom: '10px' }}>
            <strong className="doc-fill-label">2. Chức vụ, đơn vị công tác:</strong>
            <span className="doc-fill-line">{s?.positionUnit || '\u00A0'}</span>
          </div>

          <div className="doc-fill-row" style={{ marginBottom: '16px' }}>
            <strong className="doc-fill-label">3. Sinh hoạt tại chi bộ:</strong>
            <span className="doc-fill-line">{s?.partyCell || '\u00A0'}</span>
          </div>

          <div style={{ marginTop: '14px', marginBottom: '12px', lineHeight: 1.48 }}>
            <strong>4. THAM GIA HỌC TẬP, QUÁN TRIỆT</strong>{' '}
            <i>(đánh dấu chéo vào ô hội nghị đã tham gia học tập):</i>
          </div>

          <div className="doc-check-para" style={{ lineHeight: 1.62, marginBottom: '16px' }}>
            <CheckBox checked={Boolean(s?.studyProvincialConf)} />
            Hội nghị trực tiếp kết hợp trực tuyến của Ban Thường vụ Tỉnh ủy về nghiên cứu, học
            tập, quán triệt các văn bản của Trung ương và của Tỉnh ủy, Ban Thường vụ Tỉnh ủy triển
            khai một số nghị quyết, chỉ thị, quy định, kết luận của Bộ Chính trị, Ban Bí thư; tổ
            chức ngày 24/12/2026, tham dự tại điểm cầu:{' '}
            {s?.studyProvincialLocation ? (
              <span>{s.studyProvincialLocation}.</span>
            ) : (
              <InlineDots width="52mm" />
            )}
          </div>

          <div className="doc-check-para" style={{ lineHeight: 1.62, marginBottom: '16px' }}>
            <CheckBox checked={Boolean(s?.studyLocalConf)} />
            Học tập tại hội nghị của cấp ủy địa phương, cơ quan; thời gian học tập:{' '}
            {s?.studyLocalTime ? <span>{s.studyLocalTime}</span> : <InlineDots width="28mm" />}; địa
            điểm:{' '}
            {s?.studyLocalLocation ? (
              <span>{s.studyLocalLocation}.</span>
            ) : (
              <InlineDots width="46mm" />
            )}
          </div>

          <div className="doc-check-para" style={{ lineHeight: 1.62 }}>
            <CheckBox checked={Boolean(s?.studyMakeupOrOther)} />
            Tham gia hình thức khác (hoặc học bù) do chi bộ/đảng ủy tổ chức; thời gian học tập:{' '}
            {s?.studyMakeupTime ? <span>{s.studyMakeupTime}</span> : <InlineDots width="28mm" />};
            địa điểm:{' '}
            {s?.studyMakeupLocation ? (
              <span>{s.studyMakeupLocation}.</span>
            ) : (
              <InlineDots width="46mm" />
            )}
          </div>
        </div>
      </SheetFrame>

      {/* =================== TRANG 2: PHẦN 2 (BẢNG 1 & BẢNG 2 TRỌN VẸN) =================== */}
      <SheetFrame page={2} total={totalPages} label="Phiếu đánh giá · Phần 2 (Bảng 1 & 2)">
        <div
          style={{
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '13pt',
            lineHeight: 1.38,
            marginBottom: '14px',
          }}
        >
          <div>PHẦN 2</div>
          <div>VỀ KIỂM TRA NHẬN THỨC VÀ THAM GIA TUYÊN TRUYỀN</div>
        </div>

        <div style={{ fontWeight: 700, fontSize: '12.5pt', marginBottom: '6px' }}>
          I. TRẢ LỜI CÂU HỎI TRẮC NGHIỆM
        </div>
        <p
          style={{
            textAlign: 'justify',
            textIndent: '10mm',
            fontSize: '12.5pt',
            lineHeight: 1.44,
            marginBottom: '16px',
          }}
        >
          Căn cứ bộ câu hỏi về nghiên cứu, học tập, quán triệt các văn bản nêu tại từng bảng dưới
          đây do chi bộ cung cấp, đồng chí khoanh tròn vào 01 phương án trả lời đúng nhất cho từng
          câu hỏi.
        </p>

        <div className="doc-keep-together" style={{ marginBottom: '18px' }}>
          <div
            style={{ fontWeight: 700, fontSize: '12pt', marginBottom: '4px', paddingLeft: '6mm' }}
          >
            Bảng số 1
          </div>
          <table style={{ fontSize: '11.5pt', lineHeight: 1.28 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'left', fontWeight: 700, padding: '5px 8px' }}>
                  {g1.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g1Qs.map((q) => (
                <AnswerRow
                  key={q.id}
                  label={`Câu ${q.number}`}
                  chosen={s?.answers?.[q.id]}
                  rowHeight="7.6mm"
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="doc-keep-together">
          <div
            style={{ fontWeight: 700, fontSize: '12pt', marginBottom: '4px', paddingLeft: '6mm' }}
          >
            Bảng số 2
          </div>
          <table style={{ fontSize: '11.5pt', lineHeight: 1.28 }}>
            <AnswerTableColGroup />
            <thead>
              <tr>
                <th colSpan={4} style={{ textAlign: 'left', fontWeight: 700, padding: '5px 8px' }}>
                  {g2.tableTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {g2Qs.map((q) => (
                <AnswerRow
                  key={q.id}
                  label={`Câu ${q.number}`}
                  chosen={s?.answers?.[q.id]}
                  rowHeight="7.6mm"
                />
              ))}
            </tbody>
          </table>
        </div>
      </SheetFrame>

      {/* =================== TRANG 3: BẢNG 3, 4, 5 & MỞ ĐẦU MỤC II =================== */}
      <SheetFrame page={3} total={totalPages} label="Phiếu đánh giá · Bảng 3, 4, 5 & Mục II">
        <QuizTablesPage3Content submission={s} />

        {hasEssay ? (
          activePlan ? (
            activePlan.page3Paras.length > 0 ? (
              renderEssayParagraphs(activePlan.page3Paras)
            ) : (
              <div style={{ fontStyle: 'italic', fontSize: '11.5pt', color: '#444' }}>
                (Trình bày tiếp ở trang 4)
              </div>
            )
          ) : null
        ) : (
          <DottedLines count={4} />
        )}
      </SheetFrame>

      {/* =================== TRANG 4..N-1: TIẾP MỤC II, MỤC III & CHỮ KÝ =================== */}
      {hasEssay ? (
        activePlan ? (
          <>
            {activePlan.continuationPages.map((paras, idx) => {
              const pageNum = 4 + idx;
              const isLastContinuation = idx === activePlan.continuationPages.length - 1;
              const showMuc3Here = isLastContinuation && !activePlan.muc3OnSeparatePage;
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

            {activePlan.muc3OnSeparatePage && (
              <SheetFrame
                page={4 + activePlan.continuationPages.length}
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
            <Muc3AndSignature submission={s} />
          </SheetFrame>
        )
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
            {memberNameUpper ? <strong>{memberNameUpper}</strong> : <InlineDots width="42mm" />} đã
            tham gia nghiên cứu, học tập, quán triệt các văn bản đợt{' '}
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
            chí{' '}
            <span className="doc-check-inline">
              <CheckBox checked={Boolean(s?.isGraded && s.hasPropaganda)} />
              <span>có</span>
            </span>{' '}
            <span className="doc-check-inline">
              <CheckBox checked={Boolean(s?.isGraded && !s.hasPropaganda)} />
              <span>chưa</span>
            </span>{' '}
            tham gia tuyên truyền nội dung đã học cho Nhân dân; minh chứng:{' '}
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
            <span className="doc-check-inline">
              <CheckBox checked={Boolean(s?.isGraded && s.classification === 'tot')} />
              <span>Tốt</span>
            </span>{' '}
            <i>(từ 80 đến 100 điểm)</i>;{' '}
            <span className="doc-check-inline">
              <CheckBox checked={Boolean(s?.isGraded && s.classification === 'dat')} />
              <span>Đạt yêu cầu</span>
            </span>{' '}
            <i>(từ 70 đến dưới 80 điểm)</i>;{' '}
            <span className="doc-check-inline">
              <CheckBox checked={Boolean(s?.isGraded && s.classification === 'chua_dat')} />
              <span>Chưa đạt yêu cầu</span>
            </span>{' '}
            <i>(dưới 70 điểm)</i>.
          </p>

          <p style={{ textIndent: '10mm', marginBottom: '22px' }}>
            <strong>5. Xác nhận:</strong> Đồng chí{' '}
            {memberNameUpper ? <strong>{memberNameUpper}</strong> : <InlineDots width="44mm" />}{' '}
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
