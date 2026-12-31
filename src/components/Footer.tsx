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
    <footer className="no-print mt-16 bg-[#450609] text-[#F5EFE6] border-t-2 border-[#D4AF37]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-10 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Column 1: Unit Hierarchy */}
          <div className="md:col-span-5 space-y-3.5">
            <div className="flex items-start gap-4">
              <div className="shrink-0 p-0.5 border border-[#D4AF37]/60 rounded-[3px] mt-0.5">
                <PartyFlag className="w-[54px] h-[36px] block" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FDE68A]">
                  Đảng Cộng sản Việt Nam
                </div>
                <div className="font-serif text-[15px] font-bold text-white leading-snug mt-0.5 uppercase">
                  {settings.parentCommitteeName}
                </div>
                <div className="text-xs font-semibold text-[#FECACA] mt-0.5 uppercase">
                  {settings.branchName}
                </div>
              </div>
            </div>

            <div className="text-xs text-[#EBDCD4] leading-relaxed pt-1 space-y-1">
              {settings.higherCommitteeName && (
                <div>Cấp ủy cấp trên: {settings.higherCommitteeName}.</div>
              )}
              <div>
                Địa bàn: {settings.reportPlace}
                {settings.provinceLocation ? `, ${settings.provinceLocation}` : ''}.
              </div>
              <div>{settings.studyBatchLabel}.</div>
            </div>
          </div>

          {/* Column 2: Official Directives */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#FDE68A] border-b border-[#D4AF37]/30 pb-1.5">
              Căn cứ văn bản triển khai
            </h3>
            <ul className="space-y-2 text-xs text-[#EBDCD4] leading-relaxed">
              {settings.planRef1 && <li>{settings.planRef1}.</li>}
              {settings.planRef2 && <li>{settings.planRef2}.</li>}
              {settings.dispatchRef && <li>{settings.dispatchRef}.</li>}
            </ul>
          </div>

          {/* Column 3: System Links */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#FDE68A] border-b border-[#D4AF37]/30 pb-1.5">
              Chức năng hệ thống
            </h3>
            <ul className="space-y-2.5 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => go('exam')}
                  className="text-[#F5EFE6] hover:text-[#FDE68A] transition-colors cursor-pointer"
                >
                  Làm bài thi trắc nghiệm (36 câu)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => go('mine')}
                  className="text-[#F5EFE6] hover:text-[#FDE68A] transition-colors cursor-pointer"
                >
                  Xem lại phiếu đánh giá đã nộp
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => go('admin')}
                  className="text-[#F5EFE6] hover:text-[#FDE68A] transition-colors cursor-pointer"
                >
                  {isAdminUnlocked
                    ? 'Chấm điểm & Tổng hợp báo cáo'
                    : 'Khu vực quản trị (cần mật khẩu)'}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => go('print')}
                  className="text-[#F5EFE6] hover:text-[#FDE68A] transition-colors cursor-pointer"
                >
                  {isAdminUnlocked
                    ? 'In ấn biểu mẫu chuẩn A4'
                    : 'In phiếu & Báo cáo (cần mật khẩu)'}
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom formal strip */}
        <div className="mt-8 pt-5 border-t border-[#7B1E22] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#DEC9BE]">
          <span>
            Lưu hành nội bộ phục vụ công tác nghiên cứu, học tập, kiểm tra và báo cáo của{' '}
            {settings.branchName}.
          </span>
          <span className="shrink-0">
            {settings.parentCommitteeName} · {settings.reportYear || '2027'}
          </span>
        </div>
      </div>

      {/* Bottom gold hairline */}
      <div className="h-[3px] w-full bg-gradient-to-r from-[#B8860B] via-[#FDE047] to-[#B8860B]" />
    </footer>
  );
}
