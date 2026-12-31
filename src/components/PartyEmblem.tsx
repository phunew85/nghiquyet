interface PartyFlagProps {
  className?: string;
}

/**
 * Cờ Đảng Cộng sản Việt Nam theo Quy định số 99-QĐ/TW và Hướng dẫn số 105-HD/BTGTW:
 * - Hình chữ nhật, tỷ lệ chiều rộng bằng 2/3 chiều dài (60 x 90)
 * - Nền đỏ tươi (#DA251D), không kẻ viền vàng xung quanh
 * - Biểu tượng Búa - Liềm màu vàng tươi (#FFCD00) đặt ở chính giữa, hướng lên trên:
 *   Búa chếch 45° so với chiều ngang, Liềm vắt ngang vuông góc với Búa,
 *   đỉnh nhọn lưỡi liềm ngang bằng với mặt trên cùng của đầu búa.
 */
export function PartyFlag({ className = 'w-14 h-9' }: PartyFlagProps) {
  return (
    <svg
      viewBox="0 0 90 60"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Cờ Đảng Cộng sản Việt Nam"
      className={className}
    >
      <rect width="90" height="60" fill="#DA251D" />
      <g transform="translate(45 30) scale(0.95)" fill="#FFCD00">
        {/* Liềm (Sickle) — đỉnh lưỡi liềm hướng lên trên, ngang mặt đầu búa */}
        <path d="M -2.2 -18.2 C 8.8 -18.2 16.8 -9.2 16.8 1.6 C 16.8 11.4 9.5 18.4 -0.9 18.8 C -4.6 18.9 -7.8 17.7 -10.5 15.6 C -11.5 14.9 -11.4 13.4 -10.3 12.8 L -7.6 11.3 C -6.8 10.9 -5.8 11.1 -5.1 11.6 C -3.7 12.6 -2.1 13.2 -0.2 13.1 C 5.8 12.8 10.3 8 10.3 1.6 C 10.3 -6.1 4.8 -12.9 -2.2 -12.9 C -3.4 -12.9 -4.5 -12.7 -5.5 -12.3 C -6.5 -11.9 -7.5 -12.5 -7.6 -13.6 C -7.6 -15.3 -6.4 -18.2 -2.2 -18.2 Z" />
        {/* Cán liềm (Sickle handle) */}
        <path d="M -8.6 10.2 L -17.6 18.8 L -14.1 22.3 L -5.2 13.6 Z" />
        {/* Búa (Hammer) — chếch 45° so với chiều ngang */}
        <g transform="rotate(-45)">
          <rect x="-2.6" y="-12" width="5.2" height="29" rx="0.6" />
          <path d="M -11 -16.8 H 7.6 L 11.2 -10.2 H -11 Z" />
        </g>
      </g>
    </svg>
  );
}
