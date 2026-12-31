interface PartyFlagProps {
  className?: string;
}

/**
 * Cờ Đảng Cộng sản Việt Nam (tỷ lệ chuẩn 2:3, nền đỏ #DA251D, biểu tượng Búa Liềm vàng #FFCD00)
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
      <rect width="90" height="60" rx="2" fill="#DA251D" />
      <rect
        x="1"
        y="1"
        width="88"
        height="58"
        rx="1.5"
        fill="none"
        stroke="#FACC15"
        strokeWidth="1.2"
        strokeOpacity="0.85"
      />
      <g transform="translate(45 30) scale(0.92)" fill="#FFCD00">
        {/* Liềm (Sickle) */}
        <path d="M -2.5 -18.5 C 8.5 -18.5 16.5 -9.5 16.5 1.5 C 16.5 11.2 9.4 18.2 -1 18.6 C -4.6 18.8 -7.8 17.6 -10.5 15.6 C -11.5 14.9 -11.4 13.4 -10.3 12.8 L -7.6 11.3 C -6.8 10.9 -5.8 11.1 -5.1 11.6 C -3.7 12.6 -2.1 13.2 -0.2 13.1 C 5.8 12.8 10.2 8 10.2 1.5 C 10.2 -6.2 4.6 -13.1 -2.5 -13.1 C -3.6 -13.1 -4.6 -12.9 -5.6 -12.5 C -6.6 -12.1 -7.6 -12.7 -7.7 -13.8 C -7.7 -15.4 -6.6 -18.5 -2.5 -18.5 Z" />
        {/* Cán liềm (Sickle handle) */}
        <path d="M -8.6 10.2 L -17.6 18.8 L -14.1 22.3 L -5.2 13.6 Z" />
        {/* Búa (Hammer) */}
        <g transform="rotate(-45)">
          <rect x="-2.6" y="-12" width="5.2" height="29" rx="1" />
          <path d="M -11 -16.5 H 7.5 L 11 -10 H -11 Z" />
        </g>
      </g>
    </svg>
  );
}
