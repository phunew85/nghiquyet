import { getQuestionsByGroup, QUESTION_GROUPS, TOTAL_QUESTIONS } from '../data/questions';
import {
  Contest,
  ContestQuestion,
  ContestSection,
  DEFAULT_CONTEST_ID,
  FormTemplateType,
  QuestionType,
  ReportSettings,
} from '../types';

export const FORM_TEMPLATE_LABELS: Record<FormTemplateType, string> = {
  party_awareness_36: 'Phiếu đánh giá nhận thức 36 câu (QĐ 353-QĐ/TU)',
  standard_exam: 'Phiếu dự thi & chấm điểm chuẩn (Đa dạng câu hỏi)',
  survey_assessment: 'Phiếu khảo sát / Đánh giá chuyên đề',
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Trắc nghiệm 1 đáp án',
  multiple_choice: 'Nhiều đáp án đúng',
  true_false: 'Đúng / Sai',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận / Liên hệ',
};

export function buildDefaultPartySections(): ContestSection[] {
  return QUESTION_GROUPS.map((g) => ({
    id: `sec_${g.id}`,
    title: g.shortTitle,
    description: g.tableTitle,
    questions: getQuestionsByGroup(g.id).map((q) => ({
      id: q.id,
      number: q.number,
      type: 'single_choice',
      prompt: q.prompt,
      subPart: q.subPart,
      options: [
        { key: 'A', text: q.options.A },
        { key: 'B', text: q.options.B },
        { key: 'C', text: q.options.C },
      ],
      correctAnswer: q.correct,
      points: 1,
      required: true,
    })),
  }));
}

export function buildDefaultPartyContest(settings: ReportSettings): Contest {
  const duration = Number(settings.examDurationMinutes);
  return {
    id: DEFAULT_CONTEST_ID,
    code: 'QD353-2026',
    title:
      'Cuộc thi tìm hiểu và đánh giá nhận thức nghiên cứu, học tập, quán triệt văn bản của Đảng',
    subtitle: settings.studyBatchLabel || 'Đợt học tập, quán triệt ngày 24/12/2026',
    launchSummary:
      'Thực hiện kế hoạch triển khai nghiên cứu, học tập, quán triệt các nghị quyết, chỉ thị, quy định, kết luận của Trung ương và Tỉnh ủy; giúp mỗi cán bộ, đảng viên nắm vững quan điểm, mục tiêu, giải pháp trọng tâm và vận dụng thiết thực vào thực tiễn công tác tại đơn vị.',
    rulesText:
      '1. Thí sinh điền đầy đủ thông tin cá nhân, đơn vị/chi bộ và hình thức học tập trên Trang chủ trước khi vào thi.\n2. Đồng hồ đếm ngược chỉ bắt đầu tính khi thí sinh nhấn nút “Bắt đầu vào thi”.\n3. Hoàn thành đầy đủ 36 câu hỏi trắc nghiệm (5 bảng chuyên đề), phần liên hệ vận dụng và tuyên truyền.\n4. Sau khi nộp bài, thí sinh có thể tra cứu kết quả và in trực tiếp phiếu dự thi đã được Cấp ủy chấm điểm.',
    documentRefs: [settings.dispatchRef, settings.planRef1, settings.planRef2]
      .filter(Boolean)
      .join('\n'),
    startDateLabel: '24/12/2026',
    endDateLabel: `Tháng ${settings.reportMonth || '01'}/${settings.reportYear || '2027'}`,
    formTemplate: 'party_awareness_36',
    durationMinutes: Number.isFinite(duration) && duration >= 5 ? duration : 60,
    isOpen: settings.isExamOpen !== false,
    isArchived: false,
    lockMessage:
      settings.examLockMessage ||
      'Đợt tổ chức nghiên cứu, học tập và kiểm tra nhận thức hiện đã kết thúc theo quy định.',
    maxScore: 100,
    passScore: 70,
    goodScore: 80,
    totalQuestions: TOTAL_QUESTIONS,
    sections: buildDefaultPartySections(),
  };
}

export function buildSampleCustomContest(): Omit<Contest, 'id' | 'createdAt' | 'updatedAt'> {
  const sections: ContestSection[] = [
    {
      id: 'sec_1',
      title: 'Phần I. Kiến thức chung (Đa dạng câu hỏi)',
      description: 'Bao gồm trắc nghiệm 1 đáp án, nhiều đáp án, đúng/sai và trả lời ngắn.',
      questions: [
        {
          id: 'q1',
          number: 1,
          type: 'single_choice',
          prompt: 'Mục tiêu cốt lõi của công tác chuyển đổi số trong cơ sở giáo dục hiện nay là gì?',
          options: [
            { key: 'A', text: 'Nâng cao chất lượng quản trị, dạy học và phục vụ người học.' },
            { key: 'B', text: 'Thay thế hoàn toàn vai trò của giáo viên trên lớp.' },
            { key: 'C', text: 'Chỉ sử dụng máy tính trong công tác kế toán.' },
          ],
          correctAnswer: 'A',
          points: 20,
          required: true,
        },
        {
          id: 'q2',
          number: 2,
          type: 'multiple_choice',
          prompt: 'Những giải pháp nào sau đây góp phần xây dựng chi bộ bốn tốt? (Chọn nhiều đáp án)',
          options: [
            { key: 'A', text: 'Hoàn thành tốt nhiệm vụ chính trị được giao.' },
            { key: 'B', text: 'Chất lượng sinh hoạt chi bộ thiết thực, hiệu quả.' },
            { key: 'C', text: 'Đoàn kết, kỷ luật tốt và cán bộ, đảng viên tốt.' },
          ],
          correctAnswer: 'A,B,C',
          points: 20,
          required: true,
        },
        {
          id: 'q3',
          number: 3,
          type: 'true_false',
          prompt: 'Đảng viên phải thường xuyên tự phê bình và phê bình trên tinh thần xây dựng, đoàn kết.',
          options: [
            { key: 'TRUE', text: 'Đúng' },
            { key: 'FALSE', text: 'Sai' },
          ],
          correctAnswer: 'TRUE',
          points: 15,
          required: true,
        },
        {
          id: 'q4',
          number: 4,
          type: 'short_answer',
          prompt: 'Điền tên nguyên tắc tổ chức cơ bản của Đảng Cộng sản Việt Nam (gợi ý: tập trung ...).',
          options: [],
          correctAnswer: 'tập trung dân chủ',
          points: 15,
          required: true,
        },
      ],
    },
    {
      id: 'sec_2',
      title: 'Phần II. Tự luận & Vận dụng thực tiễn',
      description: 'Thí sinh trình bày ngắn gọn giải pháp thực hiện tại đơn vị công tác.',
      questions: [
        {
          id: 'q5',
          number: 5,
          type: 'essay',
          prompt:
            'Đề xuất 02 giải pháp cụ thể để nâng cao chất lượng sinh hoạt chuyên đề tại chi bộ trong năm học tới.',
          options: [],
          correctAnswer: '',
          points: 30,
          required: true,
        },
      ],
    },
  ];

  return {
    code: `CT-${new Date().getFullYear()}-02`,
    title: 'Cuộc thi tìm hiểu chuyên đề năm 2027',
    subtitle: 'Áp dụng đa dạng dạng câu hỏi và biểu mẫu dự thi chuẩn',
    launchSummary:
      'Cuộc thi nhằm nâng cao nhận thức, năng lực vận dụng thực tiễn của cán bộ, đảng viên và giáo viên trong toàn đơn vị.',
    rulesText:
      '1. Hoàn thành thông tin đăng ký trên Trang chủ trước khi bắt đầu.\n2. Thời gian làm bài tính từ lúc nhấn nút Bắt đầu vào thi.\n3. Thí sinh có thể tra cứu kết quả và in phiếu dự thi sau khi nộp.',
    documentRefs: 'Kế hoạch tổ chức sinh hoạt chuyên đề năm 2027 của Đảng bộ đơn vị.',
    startDateLabel: '01/02/2027',
    endDateLabel: '28/02/2027',
    formTemplate: 'standard_exam',
    durationMinutes: 45,
    isOpen: false,
    isArchived: false,
    lockMessage: 'Cuộc thi hiện chưa mở hoặc đã kết thúc thời gian nhận bài.',
    maxScore: 100,
    passScore: 50,
    goodScore: 80,
    totalQuestions: 5,
    sections,
  };
}

export function flattenContestQuestions(sections: ContestSection[]): ContestQuestion[] {
  const out: ContestQuestion[] = [];
  for (const s of sections || []) {
    for (const q of s.questions || []) {
      out.push(q);
    }
  }
  return out;
}

export function countContestQuestions(sections: ContestSection[]): number {
  return flattenContestQuestions(sections).length;
}

export function normalizeTextForCompare(val: string): string {
  return (val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export interface AutoGradeResult {
  answeredCount: number;
  correctCount: number;
  autoScore: number;
  maxAutoScore: number;
  totalPoints: number;
  perQuestion: Record<string, { answered: boolean; isCorrect: boolean | null; earnedPoints: number }>;
}

export function gradeCustomContestAnswers(
  sections: ContestSection[],
  answers: Record<string, string>
): AutoGradeResult {
  const allQs = flattenContestQuestions(sections);
  let answeredCount = 0;
  let correctCount = 0;
  let autoScore = 0;
  let maxAutoScore = 0;
  let totalPoints = 0;
  const perQuestion: AutoGradeResult['perQuestion'] = {};

  for (const q of allQs) {
    const pts = Number.isFinite(q.points) ? Math.max(0, q.points) : 0;
    totalPoints += pts;
    const raw = (answers[q.id] || '').trim();
    const answered = raw.length > 0;
    if (answered) answeredCount += 1;

    if (q.type === 'essay') {
      perQuestion[q.id] = { answered, isCorrect: null, earnedPoints: 0 };
      continue;
    }

    maxAutoScore += pts;
    let isCorrect = false;

    if (q.type === 'single_choice' || q.type === 'true_false') {
      isCorrect = raw.toUpperCase() === (q.correctAnswer || '').trim().toUpperCase() && raw !== '';
    } else if (q.type === 'multiple_choice') {
      const userSet = raw
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)
        .sort()
        .join(',');
      const keySet = (q.correctAnswer || '')
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .filter(Boolean)
        .sort()
        .join(',');
      isCorrect = keySet.length > 0 && userSet === keySet;
    } else if (q.type === 'short_answer') {
      const expectedList = (q.correctAnswer || '')
        .split('|')
        .map((x) => normalizeTextForCompare(x))
        .filter(Boolean);
      const userNorm = normalizeTextForCompare(raw);
      isCorrect = expectedList.length > 0 && expectedList.includes(userNorm);
    }

    if (isCorrect) {
      correctCount += 1;
      autoScore += pts;
    }
    perQuestion[q.id] = { answered, isCorrect, earnedPoints: isCorrect ? pts : 0 };
  }

  return {
    answeredCount,
    correctCount,
    autoScore: Number(autoScore.toFixed(2)),
    maxAutoScore: Number(maxAutoScore.toFixed(2)),
    totalPoints: Number(totalPoints.toFixed(2)),
    perQuestion,
  };
}

export function safeParseSections(jsonStr: string | undefined): ContestSection[] {
  if (!jsonStr) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    if (Array.isArray(parsed)) return parsed as ContestSection[];
    return [];
  } catch {
    return [];
  }
}

export function getSubmissionContestId(sub: { contestId?: string }): string {
  return (sub.contestId || '').trim() || DEFAULT_CONTEST_ID;
}
