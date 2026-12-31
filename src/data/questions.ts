export type AnswerOption = 'A' | 'B' | 'C';

export interface QuestionItem {
  id: string; // e.g., "g1_q1"
  groupId: number; // 1..5
  number: number; // question number within group
  subPart?: string; // e.g., "PHẦN I. NGHỊ QUYẾT SỐ 24-NQ/TW..."
  prompt: string;
  options: Record<AnswerOption, string>;
  correct: AnswerOption;
  answerNote?: string;
}

export interface QuestionGroup {
  id: number;
  tableTitle: string; // Exact title used in Phieu_082f4bda.pdf
  shortTitle: string; // Exact title used in BAO_CAO_47747aad.pdf summary table
  appendixTitle: string; // Exact title used in BAO_CAO_47747aad.pdf appendix
  fullDocTitle: string; // Full description from Cau_hoi_ade3803a.pdf
  questionCount: number;
}

export const QUESTION_GROUPS: QuestionGroup[] = [
  {
    id: 1,
    tableTitle:
      'Nghị quyết số 24-NQ/TW, ngày 22/8/2026 của Bộ Chính trị về phát huy tính tiên phong, gương mẫu, tinh thần đổi mới, dám nghĩ, dám làm, dám chịu trách nhiệm của đội ngũ cán bộ, đảng viên trong kỷ nguyên mới và Chương trình hành động số 34-CTr/TU, ngày 12/10/2026 của Ban Thường vụ Tỉnh ủy Đắk Lắk thực hiện Nghị quyết số 24-NQ/TW',
    shortTitle: 'Nghị quyết số 24-NQ/TW và Chương trình số 34-CTr/TU',
    appendixTitle: '1. Nghị quyết số 24-NQ/TW và Chương trình hành động số 34-CTr/TU',
    fullDocTitle:
      'Nghị quyết số 24-NQ/TW, ngày 22/8/2026 của Bộ Chính trị về “phát huy tính tiên phong, gương mẫu, tinh thần đổi mới, dám nghĩ, dám làm, dám chịu trách nhiệm của đội ngũ cán bộ, đảng viên trong kỷ nguyên mới” và Chương trình hành động số 34-CTr/TU, ngày 12/10/2026 của Ban Thường vụ Tỉnh ủy thực hiện Nghị quyết số 24-NQ/TW',
    questionCount: 10,
  },
  {
    id: 2,
    tableTitle:
      'Nghị quyết số 25-NQ/TW, ngày 22/8/2026 của Bộ Chính trị về Chiến lược công tác tư tưởng trong bối cảnh mới và Chương trình hành động số 33-CTr/TU, ngày 03/10/2026 của Ban Thường vụ Tỉnh ủy thực hiện Nghị quyết số 25-NQ/TW',
    shortTitle: 'Nghị quyết số 25-NQ/TW và Chương trình số 33-CTr/TU',
    appendixTitle: '2. Nghị quyết số 25-NQ/TW và Chương trình hành động số 33-CTr/TU',
    fullDocTitle:
      'Nghị quyết số 25-NQ/TW, ngày 22/8/2026 của Bộ Chính trị về Chiến lược công tác tư tưởng trong bối cảnh mới và Chương trình hành động số 33-CTr/TU, ngày 03/10/2026 của Ban Thường vụ Tỉnh ủy thực hiện Nghị quyết số 25-NQ/TW',
    questionCount: 10,
  },
  {
    id: 3,
    tableTitle:
      'Quy định số 19-QĐ/TW, ngày 08/4/2026 của Ban Chấp hành Trung ương Đảng khóa XIV về công tác chính trị, tư tưởng trong Đảng',
    shortTitle: 'Quy định số 19-QĐ/TW',
    appendixTitle: '3. Quy định số 19-QĐ/TW',
    fullDocTitle:
      'Quy định số 19-QĐ/TW, ngày 08/4/2026 của Ban Chấp hành Trung ương Đảng khóa XIV về công tác chính trị, tư tưởng trong Đảng',
    questionCount: 3,
  },
  {
    id: 4,
    tableTitle:
      'Chỉ thị số 07-CT/TW, ngày 13/7/2026 của Bộ Chính trị về “Đẩy mạnh học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh trong giai đoạn phát triển mới” và Chương trình hành động số 39-CTr/TU, ngày 04/11/2026 của Ban Thường vụ Tỉnh ủy Đắk Lắk thực hiện Chỉ thị số 07-CT/TW (Chương trình toàn khóa 2026 - 2031)',
    shortTitle: 'Chỉ thị số 07-CT/TW và Chương trình số 39-CTr/TU',
    appendixTitle: '4. Chỉ thị số 07-CT/TW và Chương trình hành động số 39-CTr/TU',
    fullDocTitle:
      'Chỉ thị số 07-CT/TW, ngày 13/7/2026 của Bộ Chính trị về “Đẩy mạnh học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh trong giai đoạn phát triển mới” và Chương trình hành động số 39-CTr/TU, ngày 04/11/2026 của Ban Thường vụ Tỉnh ủy Đắk Lắk',
    questionCount: 9,
  },
  {
    id: 5,
    tableTitle:
      'Chỉ thị số 20-CT/TW, ngày 07/12/2026 của Ban Bí thư về “tăng cường sự lãnh đạo của Đảng, phát huy sức mạnh của Nhân dân đối với phong trào toàn dân bảo vệ an ninh Tổ quốc trong tình hình mới”',
    shortTitle: 'Chỉ thị số 20-CT/TW',
    appendixTitle: '5. Chỉ thị số 20-CT/TW',
    fullDocTitle:
      'Chỉ thị số 20-CT/TW, ngày 07/12/2026 của Ban Bí thư về “tăng cường sự lãnh đạo của Đảng, phát huy sức mạnh của Nhân dân đối với phong trào toàn dân bảo vệ an ninh Tổ quốc trong tình hình mới”',
    questionCount: 4,
  },
];

export const QUESTIONS: QuestionItem[] = [
  // ================= NHÓM 1: NQ 24-NQ/TW & CTr 34-CTr/TU (10 câu) =================
  {
    id: 'g1_q1',
    groupId: 1,
    number: 1,
    subPart: 'PHẦN I. NGHỊ QUYẾT SỐ 24-NQ/TW, NGÀY 22/8/2026 CỦA BỘ CHÍNH TRỊ',
    prompt:
      'Đồng chí hãy cho biết quan điểm Nghị quyết số 24-NQ/TW, phát huy tính tiên phong, gương mẫu, tinh thần đổi mới, dám nghĩ, dám làm, dám chịu trách nhiệm của cán bộ, đảng viên nêu ra bao nhiêu quan điểm?',
    options: { A: '03.', B: '04.', C: '05.' },
    correct: 'B',
    answerNote: '04 quan điểm.',
  },
  {
    id: 'g1_q2',
    groupId: 1,
    number: 2,
    prompt:
      'Nghị quyết số 24-NQ/TW, ngày 22/8/2026 của Bộ Chính trị; đề ra bao nhiêu mục tiêu cụ thể cần hướng tới?',
    options: { A: '03.', B: '04.', C: '05.' },
    correct: 'B',
    answerNote: '04 mục tiêu cụ thể.',
  },
  {
    id: 'g1_q3',
    groupId: 1,
    number: 3,
    prompt:
      'Nghị quyết số 24-NQ/TW, ngày 22/8/2026 của Bộ Chính trị; đề ra bao nhiêu nhiệm vụ, giải pháp?',
    options: { A: '03.', B: '04.', C: '05.' },
    correct: 'C',
    answerNote: '05 nhiệm vụ, giải pháp.',
  },
  {
    id: 'g1_q4',
    groupId: 1,
    number: 4,
    subPart:
      'PHẦN II. CHƯƠNG TRÌNH HÀNH ĐỘNG SỐ 34-CTr/TU, NGÀY 12/10/2026 CỦA BAN THƯỜNG VỤ TỈNH ỦY ĐẮK LẮK',
    prompt:
      'Theo Chương trình hành động số 34-CTr/TU, việc cụ thể hóa các quan điểm, mục tiêu, nhiệm vụ và giải pháp của Nghị quyết số 24-NQ/TW phải tuân thủ nguyên tắc nào?',
    options: {
      A: 'Phù hợp với điều kiện thực tế của từng cơ quan, đơn vị, địa phương và ưu tiên nhiệm vụ phát triển kinh tế.',
      B: 'Tập trung vào các nhiệm vụ trọng tâm, có tính chất đột phá, trước mắt chưa cần xác định trách nhiệm cá nhân.',
      C: 'Thực hiện theo nguyên tắc “6 rõ, 1 xuyên suốt”, bảo đảm rõ người, rõ việc, rõ trách nhiệm, rõ thẩm quyền, rõ thời gian, rõ kết quả và xuyên suốt trong kiểm tra, giám sát, đánh giá; gắn kết quả thực hiện với kiểm điểm, đánh giá, xếp loại tổ chức đảng, cơ quan, đơn vị, cán bộ, đảng viên theo quy định.',
    },
    correct: 'C',
  },
  {
    id: 'g1_q5',
    groupId: 1,
    number: 5,
    prompt: 'Theo Chương trình hành động số 34-CTr/TU, mục tiêu tổng quát được xác định là gì?',
    options: {
      A: 'Tạo chuyển biến mạnh mẽ, thực chất về tinh thần tiên phong, gương mẫu, đổi mới, dám nghĩ, dám làm, dám chịu trách nhiệm vì lợi ích chung; xây dựng đội ngũ cán bộ, đảng viên tỉnh Đắk Lắk có bản lĩnh chính trị vững vàng, phẩm chất, năng lực, tư duy đổi mới, khát vọng cống hiến và năng lực tổ chức thực hiện, đáp ứng yêu cầu phát triển nhanh, bền vững trong kỷ nguyên mới.',
      B: 'Nâng cao chất lượng đội ngũ cán bộ, công chức, viên chức, đáp ứng yêu cầu cải cách hành chính và chuyển đổi số.',
      C: 'Tăng cường kỷ luật, kỷ cương hành chính, nâng cao hiệu quả hoạt động của các cơ quan trong hệ thống chính trị.',
    },
    correct: 'A',
  },
  {
    id: 'g1_q6',
    groupId: 1,
    number: 6,
    prompt:
      'Theo Chương trình hành động số 34-CTr/TU, ngày 12/10/2026 của Ban Thường vụ Tỉnh ủy đặt ra bao nhiêu chỉ tiêu chủ yếu đến năm 2030?',
    options: { A: '06.', B: '07.', C: '08.' },
    correct: 'C',
    answerNote: '08 chỉ tiêu chủ yếu.',
  },
  {
    id: 'g1_q7',
    groupId: 1,
    number: 7,
    prompt:
      'Theo Chương trình hành động số 34-CTr/TU, đến năm 2030, tỷ lệ cấp ủy, tổ chức đảng, cơ quan, đơn vị, địa phương tổ chức quán triệt, cụ thể hóa và triển khai thực hiện Nghị quyết số 24-NQ/TW và Chương trình hành động của Ban Thường vụ Tỉnh ủy phải đạt bao nhiêu?',
    options: { A: '90%.', B: '95%.', C: '100%.' },
    correct: 'C',
  },
  {
    id: 'g1_q8',
    groupId: 1,
    number: 8,
    prompt:
      'Theo Chương trình hành động số 34-CTr/TU, ngày 12/10/2026 của Ban Thường vụ Tỉnh ủy; đề ra bao nhiêu nhiệm vụ, giải pháp chủ yếu?',
    options: { A: '03.', B: '04.', C: '05.' },
    correct: 'C',
    answerNote: '05 nhiệm vụ, giải pháp chủ yếu.',
  },
  {
    id: 'g1_q9',
    groupId: 1,
    number: 9,
    prompt:
      'Theo Chương trình hành động số 34-CTr/TU, chỉ tiêu đến năm 2030 về đánh giá cán bộ lãnh đạo, quản lý được xác định như thế nào?',
    options: {
      A: '100% cán bộ, công chức, viên chức được đánh giá, xếp loại hằng năm theo quy định chung.',
      B: 'Hằng năm, 100% cán bộ lãnh đạo, quản lý được đánh giá gắn với kết quả, sản phẩm, tiến độ, chất lượng, hiệu quả thực hiện nhiệm vụ và khả năng giải quyết nhiệm vụ mới, khó, phức tạp; đối với nhiệm vụ đổi mới, sáng tạo, xem xét quá trình thực hiện, động cơ, tinh thần trách nhiệm và kết quả nhận diện, kiểm soát rủi ro theo quy định.',
      C: '100% cán bộ lãnh đạo, quản lý được đánh giá thông qua kết quả lấy phiếu tín nhiệm.',
    },
    correct: 'B',
  },
  {
    id: 'g1_q10',
    groupId: 1,
    number: 10,
    prompt:
      'Theo Chương trình hành động số 34-CTr/TU, cơ quan nào được giao chủ trì tham mưu hoàn thiện cơ chế, chính sách; tạo hành lang thuận lợi để khuyến khích, trọng dụng và bảo vệ cán bộ đổi mới, sáng tạo?',
    options: {
      A: 'Ban Nội chính Tỉnh ủy.',
      B: 'Đảng ủy UBND tỉnh.',
      C: 'Ban Tổ chức Tỉnh ủy.',
    },
    correct: 'B',
  },

  // ================= NHÓM 2: NQ 25-NQ/TW & CTr 33-CTr/TU (10 câu) =================
  {
    id: 'g2_q1',
    groupId: 2,
    number: 1,
    subPart: 'PHẦN I. NGHỊ QUYẾT SỐ 25-NQ/TW NGÀY 22/8/2026 CỦA BỘ CHÍNH TRỊ',
    prompt: 'Theo Nghị quyết số 25-NQ/TW, có bao nhiêu quan điểm chỉ đạo?',
    options: { A: '03.', B: '04.', C: '05.' },
    correct: 'B',
    answerNote: '04 quan điểm chỉ đạo.',
  },
  {
    id: 'g2_q2',
    groupId: 2,
    number: 2,
    prompt: 'Theo Nghị quyết số 25-NQ/TW, đề ra bao nhiêu mục tiêu cụ thể đến năm 2030?',
    options: { A: '04.', B: '05.', C: '06.' },
    correct: 'B',
    answerNote: '05 mục tiêu cụ thể.',
  },
  {
    id: 'g2_q3',
    groupId: 2,
    number: 3,
    prompt:
      'Theo Nghị quyết số 25-NQ/TW, đến năm 2030, bao nhiêu % cấp ủy, tổ chức Đảng đưa công tác tư tưởng vào chương trình công tác và nội dung kiểm điểm hằng năm?',
    options: { A: '90%.', B: '95%.', C: '100%.' },
    correct: 'C',
    answerNote: '100% cấp ủy, tổ chức Đảng.',
  },
  {
    id: 'g2_q4',
    groupId: 2,
    number: 4,
    prompt:
      'Theo Nghị quyết số 25-NQ/TW, đặt ra bao nhiêu nhiệm vụ, giải pháp mang tính đột phá trong tổng thể 08 nhiệm vụ, giải pháp chủ yếu:',
    options: { A: '03.', B: '04.', C: '05.' },
    correct: 'A',
    answerNote: '03 nhiệm vụ, giải pháp đột phá.',
  },
  {
    id: 'g2_q5',
    groupId: 2,
    number: 5,
    prompt:
      'Theo Nghị quyết số 25-NQ/TW, phương châm cần được quán triệt sâu sắc và thực hiện tốt của công tác tư tưởng trong bối cảnh mới là gì?',
    options: {
      A: '“Kiên định - Đổi mới - Sáng tạo - Hiệu quả”.',
      B: '“Chủ động - Sắc bén - Thuyết phục - Hiệu quả”.',
      C: '“Kịp thời - Chính xác - Thuyết phục - Lan tỏa”.',
    },
    correct: 'B',
  },
  {
    id: 'g2_q6',
    groupId: 2,
    number: 6,
    subPart: 'PHẦN II. CHƯƠNG TRÌNH HÀNH ĐỘNG SỐ 33-CTr/TU, NGÀY 03/10/2026 CỦA BAN THƯỜNG VỤ TỈNH ỦY',
    prompt:
      'Theo yêu cầu của Chương trình hành động số 33-CTr/TU, việc triển khai phải bảo đảm điều gì về tổ chức bộ máy?',
    options: {
      A: 'Không phát sinh tổ chức, bộ máy, biên chế mới.',
      B: 'Thành lập ban chỉ đạo riêng ở cấp tỉnh và cấp xã.',
      C: 'Bổ sung biên chế chuyên trách công tác tư tưởng cho các cơ quan, đơn vị cấp tỉnh.',
    },
    correct: 'A',
  },
  {
    id: 'g2_q7',
    groupId: 2,
    number: 7,
    prompt:
      'Chương trình hành động số 33-CTr/TU đề ra mục tiêu đến năm 2030, mức độ lan tỏa của nội dung xấu độc trong tỉnh phải giảm tối thiểu bao nhiêu so với năm 2026?',
    options: { A: '50%.', B: '60%.', C: '70%.' },
    correct: 'C',
  },
  {
    id: 'g2_q8',
    groupId: 2,
    number: 8,
    prompt:
      'Theo Chương trình hành động số 33-CTr/TU, đến năm 2030 cần đạt những chỉ tiêu nào để công tác tư tưởng được triển khai đồng bộ, hiệu quả trên cả không gian thực và không gian số?',
    options: {
      A: '100% cấp xã có lực lượng làm công tác tư tưởng hoạt động thường xuyên tại địa bàn dân cư; 100% cấp xã kết nối hệ thống thông tin nguồn, bảo đảm thông tin chính thống hai chiều tới mọi địa bàn, ưu tiên vùng sâu, vùng xa, biên giới, vùng đồng bào dân tộc thiểu số.',
      B: 'Xây dựng, duy trì hiệu quả mạng lưới người có uy tín, người có ảnh hưởng tích cực trong xã hội, nhất là ở vùng đồng bào dân tộc thiểu số, tôn giáo, vùng biên giới, ven biển và trên không gian mạng; phát huy vai trò của Nhân dân trong bảo vệ nền tảng tư tưởng của Đảng, phản ánh, giám sát và tham gia xây dựng Đảng, xây dựng chính quyền. Phát huy hiệu quả các mô hình “Tổ công nghệ số cộng đồng”, “Bình dân học vụ số” và các mô hình phù hợp tại cơ sở, góp phần nâng cao khả năng tiếp cận, sử dụng và kiểm chứng thông tin của Nhân dân.',
      C: 'Cả hai đáp án A và B',
    },
    correct: 'C',
  },
  {
    id: 'g2_q9',
    groupId: 2,
    number: 9,
    prompt:
      'Trong khâu đột phá chuyển trọng tâm công tác tư tưởng về cơ sở, Chương trình hành động số 33-CTr/TU xác định tập trung vào bao nhiêu xã, phường của tỉnh?',
    options: { A: '88 xã, phường.', B: '96 xã, phường.', C: '102 xã, phường.' },
    correct: 'C',
  },
  {
    id: 'g2_q10',
    groupId: 2,
    number: 10,
    prompt:
      'Chương trình hành động số 33-CTr/TU ưu tiên nguồn lực cho 2 nhóm nhiệm vụ có tính nền tảng nào?',
    options: {
      A: 'Kết nối, vận hành đồng bộ hệ thống công tác tư tưởng của tỉnh với nền tảng số dùng chung của Trung ương; đầu tư, hiện đại hóa đồng bộ hạ tầng, thiết chế thông tin cơ sở.',
      B: 'Đào tạo cán bộ tuyên giáo nòng cốt; xây dựng mạng lưới người có uy tín.',
      C: 'Xây dựng cơ sở dữ liệu luận cứ khoa học; phát triển báo chí đa nền tảng.',
    },
    correct: 'A',
  },

  // ================= NHÓM 3: QUY ĐỊNH 19-QĐ/TW (3 câu) =================
  {
    id: 'g3_q1',
    groupId: 3,
    number: 1,
    prompt:
      'Quy định số 19-QĐ/TW, ngày 08/4/2026 của Ban Chấp hành Trung ương Đảng khóa XIV quy định vấn đề gì trong công tác xây dựng Đảng?',
    options: {
      A: 'Về công tác chính trị, tư tưởng trong Đảng.',
      B: 'Về công tác xây dựng tổ chức Đảng và đảng viên.',
      C: 'Về xây dựng đội ngũ cán bộ đáp ứng yêu cầu phát triển giai đoạn mới.',
    },
    correct: 'A',
  },
  {
    id: 'g3_q2',
    groupId: 3,
    number: 2,
    prompt:
      'Theo Quy định số 19-QĐ/TW, công tác chính trị, tư tưởng phải lấy mục tiêu nào làm định hướng hành động?',
    options: {
      A: 'Bảo vệ vững chắc nền tảng tư tưởng của Đảng.',
      B: 'Kiên trì, bảo vệ và phát huy “4 kiên định”.',
      C: 'Giữ vững sự lãnh đạo tuyệt đối, toàn diện của Đảng đối với Nhà nước và xã hội.',
    },
    correct: 'B',
  },
  {
    id: 'g3_q3',
    groupId: 3,
    number: 3,
    prompt:
      'Theo Quy định số 19-QĐ/TW, “chính trị, tư tưởng trong Đảng” được hiểu như thế nào?',
    options: {
      A: 'Là toàn bộ hoạt động liên quan đến việc xác định mục tiêu, đường lối, phương hướng phát triển của quốc gia, dân tộc.',
      B: 'Là hệ thống nhận thức, quan điểm, niềm tin và định hướng hành động của con người đối với các vấn đề chính trị - xã hội.',
      C: 'Là trạng thái thống nhất về nhận thức, niềm tin, ý chí và hành động của cán bộ, đảng viên đối với chủ nghĩa Mác - Lênin, tư tưởng Hồ Chí Minh, lý luận về đường lối đổi mới của Đảng và mục tiêu độc lập dân tộc gắn liền với chủ nghĩa xã hội.',
    },
    correct: 'C',
  },

  // ================= NHÓM 4: CT 07-CT/TW & CTr 39-CTr/TU (9 câu) =================
  {
    id: 'g4_q1',
    groupId: 4,
    number: 1,
    subPart: 'PHẦN I. CHỈ THỊ SỐ 07-CT/TW, NGÀY 13/7/2026 CỦA BỘ CHÍNH TRỊ',
    prompt: 'Nội dung của Chỉ thị số 07-CT/TW, ngày 13/7/2026 của Bộ Chính trị là:',
    options: {
      A: 'Đẩy mạnh học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh.',
      B: 'Đẩy mạnh học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh trong giai đoạn phát triển mới.',
      C: 'Đẩy mạnh học tập, thực hành tư tưởng, đạo đức, phong cách, phương pháp Hồ Chí Minh trong giai đoạn phát triển mới.',
    },
    correct: 'B',
  },
  {
    id: 'g4_q2',
    groupId: 4,
    number: 2,
    prompt:
      'Theo Chỉ thị số 07-CT/TW, việc học tập, thực hành tư tưởng, đạo đức, phương pháp, phong cách Hồ Chí Minh được xác định là:',
    options: {
      A: 'Nhiệm vụ trọng yếu, thường xuyên của cả hệ thống chính trị và mỗi cán bộ, đảng viên.',
      B: 'Nhiệm vụ then chốt, thường xuyên của công tác xây dựng Đảng về đạo đức trong giai đoạn phát triển mới.',
      C: 'Nhiệm vụ chính trị trọng tâm của cơ quan tuyên giáo các cấp.',
    },
    correct: 'A',
  },
  {
    id: 'g4_q3',
    groupId: 4,
    number: 3,
    prompt:
      'Theo Chỉ thị số 07-CT/TW, lấy gì làm thước đo kết quả học tập, thực hành theo Bác?',
    options: {
      A: 'Số lượng mô hình, điển hình được biểu dương, khen thưởng.',
      B: 'Sản phẩm, chất lượng, hiệu quả công việc và sự hài lòng của Nhân dân, doanh nghiệp.',
      C: 'Kết quả đăng ký, cam kết làm theo của cán bộ, đảng viên.',
    },
    correct: 'B',
  },
  {
    id: 'g4_q4',
    groupId: 4,
    number: 4,
    prompt: 'Theo Chỉ thị số 07-CT/TW, nêu gương phải trở thành gì?',
    options: {
      A: 'Tiêu chí duy nhất trong đánh giá cán bộ.',
      B: 'Phương thức lãnh đạo quan trọng.',
      C: 'Nội dung bắt buộc trong sinh hoạt chi bộ hằng tháng.',
    },
    correct: 'B',
  },
  {
    id: 'g4_q5',
    groupId: 4,
    number: 5,
    prompt:
      'Theo Chỉ thị số 07-CT/TW, người đứng đầu phải công khai nội dung gì và kết quả thực hiện được sử dụng như thế nào?',
    options: {
      A: 'Công khai bản kiểm điểm cuối năm trước chi bộ; lấy kết quả kiểm điểm làm căn cứ để xét khen thưởng, biểu dương trong học tập, thực hành theo Bác.',
      B: 'Công khai cam kết cá nhân và tiêu chí nêu gương cụ thể; lấy kết quả thực hiện cam kết làm điều kiện để đánh giá, xếp loại đảng viên và quy hoạch, điều động, luân chuyển, bổ nhiệm cán bộ.',
      C: 'Công khai kế hoạch học tập chuyên đề hằng năm; lấy kết quả thực hiện kế hoạch làm căn cứ để xét thi đua, khen thưởng của cơ quan, đơn vị.',
    },
    correct: 'B',
  },
  {
    id: 'g4_q6',
    groupId: 4,
    number: 6,
    subPart:
      'PHẦN II. CHƯƠNG TRÌNH HÀNH ĐỘNG SỐ 39-CTr/TU, NGÀY 04/11/2026 CỦA BAN THƯỜNG VỤ TỈNH ỦY',
    prompt:
      'Theo Chương trình hành động số 39-CTr/TU, những điểm mới, cốt lõi của Chỉ thị số 07-CT/TW cần làm rõ khi quán triệt là gì?',
    options: {
      A: 'Chuyển từ “học tập và làm theo” sang “học tập và thực hành”, bổ sung “phương pháp Hồ Chí Minh”; xây dựng đội ngũ cán bộ, đảng viên “vừa hồng, vừa chuyên”.',
      B: 'Chuyển từ “học tập” sang “làm theo”, bổ sung “tư tưởng Hồ Chí Minh”; xây dựng đội ngũ cán bộ, đảng viên “vừa có đức, vừa có tài”.',
      C: 'Chuyển từ “làm theo” sang “nêu gương”, bổ sung “phong cách Hồ Chí Minh”; xây dựng đội ngũ cán bộ, đảng viên “vừa hồng, vừa chuyên”.',
    },
    correct: 'A',
  },
  {
    id: 'g4_q7',
    groupId: 4,
    number: 7,
    prompt:
      'Theo Chương trình hành động số 39-CTr/TU, người đứng đầu cấp ủy, nhất là bí thư cấp ủy cấp xã, đối thoại công khai, báo cáo trước Nhân dân về kết quả thực hiện cam kết nêu gương theo định kỳ nào?',
    options: {
      A: 'Định kỳ 6 tháng/lần.',
      B: 'Định kỳ hằng quý.',
      C: 'Định kỳ hằng năm.',
    },
    correct: 'A',
  },
  {
    id: 'g4_q8',
    groupId: 4,
    number: 8,
    prompt:
      'Theo Chương trình hành động số 39-CTr/TU, mỗi năm chi bộ phải tổ chức sinh hoạt chuyên đề về học tập, thực hành theo Bác như thế nào?',
    options: {
      A: 'Ít nhất 02 kỳ sinh hoạt chuyên đề, không cần ban hành nghị quyết.',
      B: 'Ít nhất 01 kỳ sinh hoạt chuyên đề và ban hành nghị quyết chuyên đề.',
      C: 'Lồng ghép vào sinh hoạt thường kỳ, không tổ chức sinh hoạt chuyên đề riêng.',
    },
    correct: 'B',
  },
  {
    id: 'g4_q9',
    groupId: 4,
    number: 9,
    prompt:
      'Theo Chương trình hành động số 39-CTr/TU, hằng năm cán bộ, đảng viên, công chức, viên chức, người lao động trong các cơ quan Đảng, Nhà nước, Mặt trận Tổ quốc, đoàn thể các cấp và doanh nghiệp nhà nước xây dựng kế hoạch học tập, thực hành theo Bác như thế nào?',
    options: {
      A: 'Xây dựng 01 bản kế hoạch học tập, thực hành có tích hợp cam kết nêu gương theo ba nhóm tiêu chí nêu gương, không lập văn bản riêng.',
      B: 'Xây dựng kế hoạch học tập, thực hành và bản cam kết nêu gương thành hai văn bản riêng, chi bộ thông qua và lưu trong hồ sơ đảng viên.',
      C: 'Chỉ đăng ký bản cam kết nêu gương theo ba nhóm tiêu chí, không cần xây dựng kế hoạch học tập, thực hành riêng.',
    },
    correct: 'A',
  },

  // ================= NHÓM 5: CHỈ THỊ 20-CT/TW (4 câu) =================
  {
    id: 'g5_q1',
    groupId: 5,
    number: 1,
    prompt:
      'Theo Chỉ thị số 20-CT/TW, cùng với chủ động phát hiện, giải quyết những vấn đề phức tạp ngay từ cơ sở, cần khắc phục tình trạng gì?',
    options: {
      A: 'Né tránh, đùn đẩy trách nhiệm, chậm giải quyết kiến nghị của Nhân dân.',
      B: 'Buông lỏng quản lý, thiếu kiểm tra, giám sát, để phát sinh điểm nóng.',
      C: 'Quan liêu, thờ ơ, vô cảm, xa dân, gây phiền hà cho Nhân dân.',
    },
    correct: 'C',
  },
  {
    id: 'g5_q2',
    groupId: 5,
    number: 2,
    prompt:
      'Theo Chỉ thị số 20-CT/TW, cần chuyển mạnh tư duy trong xây dựng phong trào như thế nào?',
    options: {
      A: 'Từ tuyên truyền sang vận động Nhân dân tích cực tham gia phong trào.',
      B: 'Từ vận động sang phát huy vai trò tự giác, chủ động của Nhân dân.',
      C: 'Từ phong trào bề rộng sang phong trào có chiều sâu, thực chất.',
    },
    correct: 'B',
  },
  {
    id: 'g5_q3',
    groupId: 5,
    number: 3,
    prompt:
      'Theo Chỉ thị số 20-CT/TW, lấy điều gì là thước đo phản ánh hiệu quả thực chất của phong trào?',
    options: {
      A: 'Sự bình yên, an toàn cuộc sống, niềm tin, sự tham gia tự giác của Nhân dân.',
      B: 'Số lượng mô hình, điển hình tiên tiến được xây dựng, nhân rộng ở cơ sở.',
      C: 'Kết quả kiềm chế, kéo giảm tội phạm, tai nạn và tệ nạn xã hội.',
    },
    correct: 'A',
  },
  {
    id: 'g5_q4',
    groupId: 5,
    number: 4,
    prompt:
      'Theo Chỉ thị số 20-CT/TW, xây dựng, củng cố vững chắc phong trào toàn dân bảo vệ an ninh Tổ quốc trên những không gian nào?',
    options: {
      A: 'Trên không gian biên giới, biển, đảo và không gian mạng, hình thành ý thức, kỹ năng, trách nhiệm bảo vệ an ninh, an toàn của mỗi người dân trên không gian mạng.',
      B: 'Trên không gian đô thị, nông thôn và không gian mạng, hình thành ý thức, kỹ năng, trách nhiệm bảo vệ an ninh, an toàn của mỗi người dân trên không gian mạng.',
      C: 'Trên không gian thực và không gian số, hình thành ý thức, kỹ năng, trách nhiệm bảo vệ an ninh, an toàn của mỗi người dân trên không gian mạng.',
    },
    correct: 'C',
  },
];

export const TOTAL_QUESTIONS = QUESTIONS.length; // 36

export function getQuestionsByGroup(groupId: number): QuestionItem[] {
  return QUESTIONS.filter((q) => q.groupId === groupId);
}

export function gradeAnswers(answers: Record<string, string>) {
  let totalCorrect = 0;
  let totalAnswered = 0;
  const byGroup: Record<number, { total: number; answered: number; correct: number }> = {
    1: { total: 0, answered: 0, correct: 0 },
    2: { total: 0, answered: 0, correct: 0 },
    3: { total: 0, answered: 0, correct: 0 },
    4: { total: 0, answered: 0, correct: 0 },
    5: { total: 0, answered: 0, correct: 0 },
  };

  for (const q of QUESTIONS) {
    byGroup[q.groupId].total += 1;
    const chosen = answers[q.id];
    if (chosen === 'A' || chosen === 'B' || chosen === 'C') {
      totalAnswered += 1;
      byGroup[q.groupId].answered += 1;
      if (chosen === q.correct) {
        totalCorrect += 1;
        byGroup[q.groupId].correct += 1;
      }
    }
  }

  return {
    totalQuestions: TOTAL_QUESTIONS,
    totalAnswered,
    totalCorrect,
    accuracyPercent: Number(((totalCorrect / TOTAL_QUESTIONS) * 100).toFixed(1)),
    byGroup,
  };
}
