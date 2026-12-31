import { Lock, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import partyBannerBg from '../assets/images/party_banner_bg_1798714716871.jpg';
import { formatBranchTitle, ReportSettings } from '../types';
import { PartyFlag } from './PartyEmblem';

export type AppView = 'home' | 'exam' | 'mine' | 'admin' | 'print';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  settings: ReportSettings;
  isAdminUnlocked: boolean;
  mySubmissionReturned?: boolean;
  onRequestAdminLogin: () => void;
  onAdminLogout: () => void;
}

export function TopBar({
  activeView,
  onChangeView,
  settings,
  isAdminUnlocked,
  mySubmissionReturned = false,
  onRequestAdminLogin,
  onAdminLogout,
}: TopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: AppView; label: string; locked?: boolean }[] = [
    { id: 'home', label: 'Trang chủ' },
    { id: 'exam', label: 'Làm bài thi' },
    { id: 'mine', label: 'Kết quả & In phiếu' },
    { id: 'admin', label: 'Quản trị', locked: !isAdminUnlocked },
    { id: 'print', label: 'In biểu mẫu', locked: !isAdminUnlocked },
  ];

  const handleSelect = (id: AppView) => {
    onChangeView(id);
    setMobileOpen(false);
  };

  const todayStr = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  const shortBranch = formatBranchTitle(settings.branchName);

  return (
    <div className="no-print">
      {/* Tầng 1: Dải tiêu chuẩn cấp ủy cấp trên & thời gian */}
      <div className="bg-[#450609] text-[#FDE68A] border-b border-[#D4AF37]/40">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-8 flex items-center justify-between gap-4 text-[11px] tracking-[0.04em]">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-bold uppercase text-[#FDE047]">
              Đảng Cộng sản Việt Nam
            </span>
            {settings.higherCommitteeName && (
              <>
                <span aria-hidden="true" className="text-[#D4AF37]/70">
                  *
                </span>
                <span className="truncate text-[#F5EFE6]/95 uppercase font-medium">
                  {settings.higherCommitteeName}
                </span>
              </>
            )}
          </div>
          <div className="hidden sm:flex items-center gap-2 text-[#F5EFE6]/85 shrink-0">
            <span className="capitalize">{todayStr}</span>
            <span aria-hidden="true" className="text-[#D4AF37]/70">
              |
            </span>
            <span>{settings.provinceLocation || 'tỉnh Đắk Lắk'}</span>
          </div>
        </div>
      </div>

      {/* Tầng 2: Tiêu đề nghi thức theo thể thức Đảng Cộng sản Việt Nam */}
      <div className="relative bg-[#6E0B0F] text-white overflow-hidden">
        <img
          src={partyBannerBg}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-right opacity-95"
        />

        {/* Lớp phủ tạo độ tương phản chuẩn, dải viền vàng trên */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#450407]/92 via-[#6E0B0F]/68 to-[#3B0407]/58 border-t-[2px] border-[#FACC15]"
        />

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8 lg:py-9">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            {/* Bên trái: Cờ Đảng chuẩn QĐ 99-QĐ/TW + Hệ thống tổ chức Đảng theo thứ bậc */}
            <div className="flex items-center gap-4 sm:gap-6 min-w-0">
              <div className="shrink-0 shadow-[0_6px_20px_rgba(0,0,0,0.45)]">
                <PartyFlag className="w-[72px] h-[48px] sm:w-[96px] sm:h-[64px] block" />
              </div>

              <div
                aria-hidden="true"
                className="hidden sm:block w-[1px] h-[76px] shrink-0 bg-gradient-to-b from-transparent via-[#FDE047]/80 to-transparent"
              />

              <div className="min-w-0">
                <h1 className="font-serif text-[19px] sm:text-[25px] lg:text-[28px] font-bold tracking-[0.015em] text-white leading-[1.2] uppercase text-balance drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
                  {settings.parentCommitteeName}
                </h1>

                {/* Tên chi bộ kèm dấu hoa thị (*) đúng thể thức văn bản Đảng */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5">
                  <span className="font-serif text-[14px] sm:text-[16px] font-bold tracking-[0.08em] text-[#FDE047] uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                    {settings.branchName}
                  </span>
                  <span aria-hidden="true" className="text-[#FDE047] font-bold leading-none">
                    *
                  </span>
                  <span className="text-[12px] sm:text-[13.5px] font-normal text-[#FDE68A]/95 leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                    Cổng kiểm tra, đánh giá nhận thức và tổng hợp báo cáo văn bản của Đảng
                  </span>
                </div>
              </div>
            </div>

            {/* Bên phải: Quốc hiệu / Tiêu đề Đảng + địa danh, đợt học tập (theo thể thức HD 05-HD/VPTW) */}
            <div className="hidden lg:flex flex-col items-center text-center shrink-0 pl-8 border-l border-[#FDE047]/35">
              <div className="font-serif text-[13.5px] font-bold uppercase tracking-[0.06em] text-[#FDE047] border-b-[1.5px] border-[#FDE047] pb-1 leading-none whitespace-nowrap">
                Đảng Cộng sản Việt Nam
              </div>
              <div className="text-[13px] font-semibold text-white mt-2.5 max-w-[270px] leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                {settings.studyBatchLabel || 'Đợt học tập, quán triệt ngày 24/12/2026'}
              </div>
              <div className="font-serif italic text-[12.5px] text-[#FEF3C7]/90 mt-1 tabular-nums">
                {settings.reportPlace}, năm {settings.reportYear || '2027'}
              </div>
            </div>
          </div>
        </div>

        {/* Đường viền kép vàng - đỏ sẫm kết thúc phần tiêu đề nghi thức */}
        <div className="relative h-[3px] w-full bg-gradient-to-r from-[#B8860B] via-[#FDE047] to-[#B8860B]" />
        <div className="relative h-[2px] w-full bg-[#450609]" />
        <div className="relative h-[1px] w-full bg-[#D4AF37]/75" />
      </div>

      {/* Tầng 3: Thanh điều hướng chính (sticky gọn nhẹ 48px) */}
      <header className="sticky top-0 z-40 bg-white/97 backdrop-blur border-b border-[#D9D1C3] shadow-[0_1px_3px_rgba(28,25,23,0.06)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleSelect('home')}
            className="font-serif text-[15px] font-bold tracking-[0.01em] text-[#8F1519] whitespace-nowrap shrink-0 cursor-pointer max-w-[210px] truncate uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8F1519]"
          >
            {shortBranch}
          </button>

          <nav className="hidden md:flex items-center gap-7" aria-label="Điều hướng chính">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`relative py-1 inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-[#8F1519] font-semibold' : 'text-[#44403C] hover:text-[#8F1519]'
                  }`}
                >
                  {item.locked && <Lock className="w-3.5 h-3.5 text-[#A8A29E]" />}
                  <span>{item.label}</span>
                  {item.id === 'mine' && mySubmissionReturned && (
                    <span
                      title="Phiếu bị trả lại, cần bổ sung và nộp lại"
                      className="w-2 h-2 rounded-full bg-[#B45309] shrink-0"
                    />
                  )}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[10px] h-[2.5px] bg-[#8F1519]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isAdminUnlocked ? (
              <button
                type="button"
                onClick={onAdminLogout}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] border border-[#BBF7D0] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Quản trị</span>
                <LogOut className="w-3.5 h-3.5 shrink-0 ml-1 text-[#15803D]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestAdminLogin}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Quản trị</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Mở thực đơn"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-[#1C1917] hover:bg-[#F5F2ED] cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Thực đơn di động */}
        {mobileOpen && (
          <div className="md:hidden border-t border-[#E5E0D8] bg-white px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-2 text-left px-3 py-2.5 rounded-md text-sm font-medium ${
                  activeView === item.id
                    ? 'bg-[#FEF2F2] text-[#8F1519]'
                    : 'text-[#44403C] hover:bg-[#F5F2ED]'
                }`}
              >
                {item.locked && <Lock className="w-3.5 h-3.5 text-[#A8A29E]" />}
                <span>{item.label}</span>
                {item.id === 'mine' && mySubmissionReturned && (
                  <span
                    title="Phiếu bị trả lại, cần bổ sung và nộp lại"
                    className="w-2 h-2 rounded-full bg-[#B45309] shrink-0"
                  />
                )}
              </button>
            ))}
            <div className="pt-2 mt-2 border-t border-[#E5E0D8]">
              {isAdminUnlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    onAdminLogout();
                    setMobileOpen(false);
                  }}
                  className="w-full py-2.5 text-sm font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md"
                >
                  Đăng xuất quản trị
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onRequestAdminLogin();
                    setMobileOpen(false);
                  }}
                  className="w-full py-2.5 text-sm font-medium text-white bg-[#8F1519] rounded-md"
                >
                  Đăng nhập quản trị
                </button>
              )}
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
