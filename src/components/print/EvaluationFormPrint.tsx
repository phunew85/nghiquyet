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
      <td style={{ textAlign: 'left', paddingLeft: '10px', height: '6.5mm' }}>
        {label}
      </td>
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

function splitAtWordBoundary(text: string, approxLimit: number): [string, string] {
  const trimmed = text.trim();
  if (trimmed.length <= approxLimit) return [trimmed, ''];
  const sliceEnd = trimmed.lastIndexOf(' ', approxLimit);
  const splitIdx = sliceEnd > approxLimit * 0.6 ? sliceEnd : approxLimit;
  return [trimmed.slice(0, splitIdx).trimEnd(), trimmed.slice(splitIdx).trimStart()];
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

  const [reflectionPart1, reflectionPart2] = s?.practiceReflection
    ? splitAtWordBoundary(s.practiceReflection, 380)
    : ['', ''];

  return (
    <div>
      {/* =================== TRANG 1: THÔNG TIN CHUNG =================== */}
      <SheetFrame page={1} total={5} label="Phiếu đánh giá · Phần 1">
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
              {s?.studyLocalTime ? (
                <span>{s.studyLocalTime}</span>
              ) : (
                <InlineDots width="26mm" />
              )}
              ; địa điểm:{' '}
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
      <SheetFrame page={2} total={5} label="Phiếu đánh giá · Phần 2 (Bảng 1 & 2)">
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

      {/* =================== TRANG 3: BẢNG 3, 4, 5 & MỤC II =================== */}
      <SheetFrame page={3} total={5} label="Phiếu đánh giá · Phần 2 (Bảng 3, 4, 5 & Mục II)">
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

        <div style={{ fontWeight: 700, fontSize: '12pt', lineHeight: 1.32, marginBottom: '4px' }}>
          II. LIÊN HỆ, CỤ THỂ HÓA VÀ VẬN DỤNG NỘI DUNG ĐÃ HỌC VÀO VỊ TRÍ VIỆC LÀM, CHỨC TRÁCH,
          NHIỆM VỤ CỦA BẢN THÂN
        </div>
        {reflectionPart1 ? (
          <div
            style={{
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              textIndent: '10mm',
              lineHeight: 1.45,
              fontSize: '12pt',
              marginTop: '4px',
            }}
          >
            {reflectionPart1}
          </div>
        ) : (
          <DottedLines count={4} />
        )}
      </SheetFrame>

      {/* =================== TRANG 4: TIẾP MỤC II, MỤC III & CHỮ KÝ =================== */}
      <SheetFrame page={4} total={5} label="Phiếu đánh giá · Mục II (tiếp), Mục III & Chữ ký">
        {s?.practiceReflection ? (
          <div
            style={{
              whiteSpace: 'pre-wrap',
              textAlign: 'justify',
              lineHeight: 1.48,
              fontSize: '12pt',
              minHeight: '116mm',
              marginBottom: '12px',
            }}
          >
            {reflectionPart2 ? (
              reflectionPart2
            ) : (
              <span style={{ color: '#555', fontStyle: 'italic' }}>
                (Nội dung liên hệ, vận dụng đã trình bày đầy đủ ở trang 3)
              </span>
            )}
          </div>
        ) : (
          <div style={{ marginBottom: '14px' }}>
            <DottedLines count={15} />
          </div>
        )}

        <div
          style={{
            fontWeight: 700,
            fontSize: '12pt',
            textIndent: '10mm',
            marginBottom: '8px',
          }}
        >
          III. THAM GIA TUYÊN TRUYỀN CÁC VĂN BẢN CỦA ĐẢNG CHO NHÂN DÂN
        </div>

        <div style={{ fontSize: '12pt', lineHeight: 1.55 }}>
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
                minHeight: '14mm',
                marginBottom: '6px',
              }}
            >
              {s.propMethod}
            </div>
          ) : (
            <DottedLines count={2} />
          )}

          <div style={{ textIndent: '10mm', marginTop: '8px', marginBottom: '2px' }}>
            <strong>3. Thời gian, địa điểm, đối tượng tuyên truyền:</strong>
          </div>
          {s?.propTimePlaceAudience ? (
            <div
              style={{
                paddingLeft: '10mm',
                whiteSpace: 'pre-wrap',
                textAlign: 'justify',
                fontSize: '12pt',
                minHeight: '14mm',
              }}
            >
              {s.propTimePlaceAudience}
            </div>
          ) : (
            <DottedLines count={2} />
          )}
        </div>

        <div
          className="doc-keep-together"
          style={{
            marginTop: '28px',
            display: 'flex',
            justifyContent: 'flex-end',
            paddingRight: '12mm',
          }}
        >
          <div style={{ textAlign: 'center', minWidth: '62mm', fontSize: '12.5pt' }}>
            <div style={{ fontWeight: 700 }}>Đảng viên thực hiện</div>
            <div style={{ fontStyle: 'italic', fontSize: '11.5pt' }}>(Ký, ghi rõ họ và tên)</div>
            <div style={{ height: '24mm' }} />
            <div style={{ fontWeight: 700 }}>{s?.fullName || ''}</div>
          </div>
        </div>
      </SheetFrame>

      {/* =================== TRANG 5: PHẦN 3 (XÁC NHẬN CẤP ỦY) =================== */}
      <SheetFrame page={5} total={5} label="Phiếu đánh giá · Phần 3 (Chấm điểm & Xác nhận)">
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
