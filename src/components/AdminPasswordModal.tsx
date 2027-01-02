import { Eye, EyeOff, Lock, User, X } from 'lucide-react';
import { useState } from 'react';
import { verifyScopedAdminLogin } from '../lib/firestoreService';
import { AdminSession } from '../types';
import { PartyFlag } from './PartyEmblem';

interface AdminPasswordModalProps {
  storedHash?: string;
  onSuccess: (session: AdminSession) => void;
  onClose: () => void;
}

export function AdminPasswordModal({ storedHash, onSuccess, onClose }: AdminPasswordModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Vui lòng nhập mật khẩu đăng nhập.');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const session = await verifyScopedAdminLogin(username, password, storedHash);
      if (session) {
        onSuccess(session);
      } else {
        setError(
          'Tên đăng nhập hoặc mật khẩu không chính xác, hoặc tài khoản đã tạm khóa.'
        );
      }
    } catch {
      setError('Không thể xác thực tài khoản do lỗi kết nối. Vui lòng thử lại.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white rounded-lg border border-[#E5E0D8] w-full max-w-md overflow-hidden shadow-lg">
        <div className="bg-gradient-to-r from-[#6E0B0F] via-[#8F1519] to-[#6E0B0F] px-6 py-4 flex items-center justify-between border-b-2 border-[#D4AF37]">
          <div className="flex items-center gap-3">
            <PartyFlag className="w-10 h-7 shrink-0" />
            <div className="text-white">
              <div className="text-sm font-bold leading-tight">Đăng nhập Quản trị Cấp ủy</div>
              <div className="text-[11px] text-[#FDE68A]">
                Bí thư Đảng ủy trường · Bí thư Chi bộ · Quản trị hệ thống
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-[#57534E] leading-relaxed">
            Nhập <strong>tên đăng nhập</strong> và <strong>mật khẩu</strong> được cấp cho Bí thư
            Đảng ủy trường hoặc Bí thư Chi bộ. Để trống tên đăng nhập (hoặc nhập{' '}
            <code className="px-1 py-0.5 bg-[#F5F2ED] rounded text-[#8F1519]">admin</code>) nếu đăng
            nhập bằng mật khẩu quản trị tổng.
          </p>

          <div>
            <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
              Tên đăng nhập
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="vd: bithu.nguyenkhuyen hoặc cb1.nk (trống = admin)"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8F1519]/25 focus:border-[#8F1519]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#1C1917] mb-1.5">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                className="w-full pl-9 pr-10 py-2.5 text-sm border border-[#D6D0C6] rounded-md focus:outline-none focus:ring-2 focus:ring-[#8F1519]/25 focus:border-[#8F1519]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-[#44403C] bg-[#F5F2ED] hover:bg-[#EAE5DC] rounded-md cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={checking}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#8F1519] hover:bg-[#6E0B0F] rounded-md cursor-pointer disabled:opacity-60"
            >
              {checking ? 'Đang kiểm tra...' : 'Đăng nhập quản trị'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
