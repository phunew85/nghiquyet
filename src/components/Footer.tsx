import { ReportSettings } from '../types';
import { PartyFlag } from './PartyEmblem';
import { AppView } from './TopBar';

interface FooterProps {
  settings: ReportSettings;
  onChangeView: (view: AppView) => void;
  isAdminUnlocked: boolean;
}

export function Footer({ settings, onChangeView, isAdminUnlocked }: FooterProps) {
  const go = (view: AppView) => {
    onChangeView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="no-print mt-16 bg-gradient-to-b from-[#5A080C] to-[#3E0407] text-[#F5EFE6]">
      {/* Đường viền kép vàng - đỏ sẫm mở đầu chân trang */}
      <div className="h-[1px] w-full bg-[#D4AF37]/75" />
      <div className="h-[2px] w-full bg-[#3B0407]" />
      <div className="h-[3px] w-full bg-gradient-to-r from-[#B8860B] via-[#FDE047] to-[#B8860B]" />

      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-10 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Cột 1: Cơ quan chủ quản & Tổ chức Đảng theo thứ bậc */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-start gap-4">
              <div className="shrink-0 mt-1 shadow-[0_4px_14px_rgba(0,0,0,0.4)]">
                <PartyFlag className="w-[60px] h-[40px] block" />
              </div>
              <div className="min-w-0">
                <div className="font-serif text-[11px] font-bold uppercase tracking-[0.06em] text-[#FDE047] border-b border-[#FDE047]/65 pb-0.5 inline-block">
                  Đảng Cộng sản Việt Nam
                </div>
                {settings.higherCommitteeName && (
                  <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[#FEF3C7]/85 mt-1.5 leading-snug">
                    {settings.higherCommitteeName}
                  </div>
                )}
                <div className="font-serif text-[15px] font-bold text-white leading-snug mt-0.5 uppercase">
                  {settings.parentCommitteeName}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="font-serif text-[13px] font-bold text-[#FDE047] uppercase tracking-[0.05em]">
                    {settings.branchName}
                  </span>
                  <span aria-hidden="true" className="text-[#FDE047] font-bold leading-none">
                    *
                  </span>
                </div>
              </div>
            </div>

            <div className="text-xs text-[#EBDCD4] leading-relaxed pt-1 space-y-1 border-t border-[#D4AF37]/25">
              <div>
                <span className="text-[#FDE68A]/90 font-medium">Địa bàn:</span>{' '}
                {settings.reportPlace}
                {settings.provinceLocation ? `, ${settings.provinceLocation}` : ''}.
              </div>
              <div>
                <span className="text-[#FDE68A]/90 font-medium">Kỳ triển khai:</span>{' '}
                {settings.studyBatchLabel}.
              </div>
            </div>
          </div>

          {/* Cột 2: Căn cứ văn bản triển khai */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="font-serif text-[12px] font-bold uppercase tracking-[0.06em] text-[#FDE047] border-b border-[#D4AF37]/40 pb-1.5">
              Căn cứ văn bản triển khai
            </h3>
            <ul className="space-y-2 text-xs text-[#EBDCD4] leading-relaxed text-justify">
              {settings.planRef1 && (
                <li className="flex gap-2">
                  <span className="text-[#FDE047] shrink-0">—</span>
                  <span>{settings.planRef1}.</span>
                </li>
              )}
              {settings.planRef2 && (
                <li className="flex gap-2">
                  <span className="text-[#FDE047] shrink-0">—</span>
                  <span>{settings.planRef2}.</span>
                </li>
              )}
              {settings.dispatchRef && (
                <li className="flex gap-2">
                  <span className="text-[#FDE047] shrink-0">—</span>
                  <span>{settings.dispatchRef}.</span>
                </li>
              )}
            </ul>
          </div>

          {/* Cột 3: Chức năng & Trách nhiệm nội dung */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="font-serif text-[12px] font-bold uppercase tracking-[0.06em] text-[#FDE047] border-b border-[#D4AF37]/40 pb-1.5">
              Chức năng hệ thống
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => go('exam')}
                  className="text-[#F5EFE6] hover:text-[#FDE047] transition-colors cursor-pointer text-left"
                >
                  — Làm bài thi trắc nghiệm (36 câu)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => go('mine')}
                  className="text-[#F5EFE6] hover:text-[#FDE047] transition-colors cursor-pointer text-left"
                >
                  — Xem lại phiếu đánh giá đã nộp
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => go('admin')}
                  className="text-[#F5EFE6] hover:text-[#FDE047] transition-colors cursor-pointer text-left"
                >
                  —{' '}
                  {isAdminUnlocked
                    ? 'Chấm điểm & Tổng hợp báo cáo'
                    : 'Khu vực quản trị (cần mật khẩu)'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => go('print')}
                  className="text-[#F5EFE6] hover:text-[#FDE047] transition-colors cursor-pointer text-left"
                >
                  —{' '}
                  {isAdminUnlocked
                    ? 'In & Xuất Word biểu mẫu chuẩn A4'
                    : 'In phiếu & Báo cáo (cần mật khẩu)'}
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Đường ngăn giữa có dấu sao chuẩn thể thức Đảng */}
        <div className="mt-8 pt-5 border-t border-[#D4AF37]/30 text-center space-y-1.5">
          <div className="font-serif text-[11px] font-bold uppercase tracking-[0.12em] text-[#FDE047]">
            Đảng Cộng sản Việt Nam <span className="mx-1.5">*</span> Lưu hành nội bộ
          </div>
          <p className="text-[11.5px] text-[#E6D5CA] leading-relaxed">
            Chịu trách nhiệm nội dung: Cấp ủy <strong className="text-white">{settings.branchName}</strong>{' '}
            — {settings.parentCommitteeName}
            {settings.higherCommitteeName ? ` (${settings.higherCommitteeName})` : ''} · Năm{' '}
            {settings.reportYear || '2027'}.
          </p>
        </div>
      </div>

      {/* Dải vàng kết thúc chân trang */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#B8860B] via-[#FDE047] to-[#B8860B]" />
    </footer>
  );
}
