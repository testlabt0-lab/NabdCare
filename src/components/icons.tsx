import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(nodes: ReactNode) {
  return function Icon({ size = 20, ...props }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {nodes}
      </svg>
    );
  };
}

export const IcPulse = make(<path d="M22 12h-4l-3 8-6-16-3 8H2" />);
export const IcGrid = make(<><rect x="3" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" /></>);
export const IcUsers = make(<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>);
export const IcUser = make(<><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>);
export const IcUserPlus = make(<><path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><path d="M19 8v6" /><path d="M16 11h6" /></>);
export const IcCalendar = make(<><rect x="3" y="4.5" width="18" height="17" rx="2.5" /><path d="M16 2.5v4" /><path d="M8 2.5v4" /><path d="M3 10h18" /></>);
export const IcChat = make(<path d="M21 14.5a2 2 0 0 1-2 2H8l-5 4.5v-16a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />);
export const IcPill = make(<><path d="M10.5 20.5a5 5 0 0 1-7.07-7.07l10.14-10.14a5 5 0 0 1 7.07 7.07z" /><path d="M8.5 8.5l7 7" /></>);
export const IcShield = make(<path d="M12 22s8-3.6 8-10V5.5L12 2.5l-8 3V12c0 6.4 8 10 8 10z" />);
export const IcShieldCheck = make(<><path d="M12 22s8-3.6 8-10V5.5L12 2.5l-8 3V12c0 6.4 8 10 8 10z" /><path d="M9 11.5l2 2 4-4.5" /></>);
export const IcBell = make(<><path d="M18 8.5a6 6 0 0 0-12 0c0 6.5-2.5 8-2.5 8h17s-2.5-1.5-2.5-8" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></>);
export const IcSearch = make(<><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>);
export const IcPlus = make(<><path d="M12 5v14" /><path d="M5 12h14" /></>);
export const IcX = make(<><path d="M18 6L6 18" /><path d="M6 6l12 12" /></>);
export const IcCheck = make(<path d="M20 6L9 17l-5-5" />);
export const IcChevD = make(<path d="M6 9l6 6 6-6" />);
export const IcChevS = make(<path d="M15 18l-6-6 6-6" />);
export const IcChevE = make(<path d="M9 18l6-6-6-6" />);
export const IcLogout = make(<><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></>);
export const IcEdit = make(<><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z" /></>);
export const IcTrash = make(<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6" /><path d="M14 11v6" /></>);
export const IcPhone = make(<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c1 .3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z" />);
export const IcClock = make(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const IcLock = make(<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>);
export const IcEye = make(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>);
export const IcEyeOff = make(<><path d="M17.94 17.94A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.9 9.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" /><path d="M2 2l20 20" /></>);
export const IcSend = make(<><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4z" /></>);
export const IcFilter = make(<path d="M22 4H2l8 9.5V19l4 2v-7.5z" />);
export const IcAlert = make(<><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4.5" /><path d="M12 17.5h.01" /></>);
export const IcFile = make(<><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" /><path d="M14 2v5h5" /><path d="M9 13h6" /><path d="M9 17h4" /></>);
export const IcDb = make(<><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>);
export const IcDownload = make(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>);
export const IcRefresh = make(<><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></>);
export const IcHeartPulse = make(<><path d="M19.5 13.6L12 21l-7.5-7.4A5.2 5.2 0 1 1 12 6.3a5.2 5.2 0 1 1 7.5 7.3z" /><path d="M3.5 12h4l1.5-2.5 2 5 1.5-2.5h4" /></>);
export const IcCheckCircle = make(<><circle cx="12" cy="12" r="9" /><path d="M8.5 12.2l2.4 2.4 4.8-5.2" /></>);
export const IcInfo = make(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></>);
export const IcTrend = make(<><path d="M22 7l-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></>);
export const IcStetho = make(<><path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1" /><path d="M8 15v1a6 6 0 0 0 12 0v-3" /><circle cx="20" cy="10" r="2" /></>);
export const IcSliders = make(<><path d="M4 21v-7" /><path d="M4 10V3" /><path d="M12 21v-9" /><path d="M12 8V3" /><path d="M20 21v-5" /><path d="M20 12V3" /><path d="M2 14h4" /><path d="M10 8h4" /><path d="M18 16h4" /></>);
export const IcCopy = make(<><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>);
export const IcTemp = make(<><path d="M14 4v10.5a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0z" /><path d="M12 9v5" /></>);
export const IcGauge = make(<><path d="M20.5 15a8.5 8.5 0 1 0-17 0" /><path d="M12 15l3.5-4" /><path d="M3.5 15h2" /><path d="M18.5 15h2" /></>);
export const IcInbox = make(<><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z" /></>);
export const IcLayers = make(<><path d="M12 2L2 7.5l10 5 10-5L12 2z" /><path d="M2 12.5l10 5 10-5" /><path d="M2 17.5l10 5 10-5" /></>);
export const IcServer = make(<><rect x="2" y="2.5" width="20" height="8.5" rx="2" /><rect x="2" y="13" width="20" height="8.5" rx="2" /><path d="M6.5 6.75h.01" /><path d="M6.5 17.25h.01" /></>);
export const IcSmartphone = make(<><rect x="5.5" y="2" width="13" height="20" rx="2.5" /><path d="M12 18h.01" /></>);
export const IcGitBranch = make(<><path d="M6 3v12" /><circle cx="18" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M18 9a9 9 0 0 1-9 9" /></>);
export const IcCpu = make(<><rect x="5" y="5" width="14" height="14" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" /><path d="M9 2v3" /><path d="M15 2v3" /><path d="M9 19v3" /><path d="M15 19v3" /><path d="M2 9h3" /><path d="M2 15h3" /><path d="M19 9h3" /><path d="M19 15h3" /></>);
export const IcRoute = make(<><circle cx="6" cy="19" r="3" /><circle cx="18" cy="5" r="3" /><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" /></>);
export const IcGlobe = make(<><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></>);
export const IcCalendarPlus = make(<><rect x="3" y="4.5" width="18" height="17" rx="2.5" /><path d="M16 2.5v4" /><path d="M8 2.5v4" /><path d="M3 10h18" /><path d="M12 13.5v5" /><path d="M9.5 16h5" /></>);
export const IcDrop = make(<path d="M12 2.7s6.5 7 6.5 11.8a6.5 6.5 0 0 1-13 0C5.5 9.7 12 2.7 12 2.7z" />);
export const IcScale = make(<><path d="M5 20h14" /><path d="M12 3v3" /><path d="M5 6.5h14l1.5 4.5a3 3 0 0 1-6 0L13 6.5" /><path d="M5 6.5L3.5 11a3 3 0 0 0 6 0L8 6.5" /></>);
export const IcBranch = make(<><path d="M12 21V10" /><path d="M12 10C12 6 9 5 5.5 5" /><path d="M12 10c0-4 3-5 6.5-5" /><circle cx="5" cy="5" r="2" /><circle cx="19" cy="5" r="2" /><circle cx="12" cy="21" r="2" /></>);
export const IcSparkle = make(<><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9z" /><path d="M5 2l.7 1.8L7.5 4.5l-1.8.7L5 7l-.7-1.8L2.5 4.5l1.8-.7z" /></>);
export const IcVideo = make(<><path d="M2.5 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z" /><path d="M15.5 10.5l6-3.5v10l-6-3.5" /></>);
export const IcMic = make(<><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0" /><path d="M12 17v4" /><path d="M8.5 21h7" /></>);
export const IcMicOff = make(<><path d="M9 9v5a3 3 0 0 0 5.2 2" /><path d="M15 9.5V5a3 3 0 0 0-5.9-.8" /><path d="M5 10a7 7 0 0 0 10.6 6" /><path d="M19 10a7 7 0 0 1-.3 2.1" /><path d="M12 17v4" /><path d="M2 2l20 20" /></>);
export const IcFingerprint = make(<><path d="M12 11a2.5 2.5 0 0 1 2.5 2.5c0 2.5-.5 5-1.5 7" /><path d="M9.5 13.5c0 3-.5 5.5-1.5 7.5" /><path d="M7 9.5A6 6 0 0 1 18 13c0 1.7-.1 3.4-.4 5" /><path d="M4.6 12.7A9 9 0 0 1 12 4a9 9 0 0 1 8.6 6.3" /><path d="M12 7.5a5.5 5.5 0 0 1 5.5 5.5c0 2.9-.4 5.6-1.2 8" /><path d="M2.5 8.5A12 12 0 0 1 12 2.5c1.5 0 3 .3 4.4.8" /></>);
export const IcSignal = make(<><path d="M2 20h.01" /><path d="M7 20v-4" /><path d="M12 20v-8" /><path d="M17 20V8" /><path d="M22 20V4" /></>);
export const IcPrinter = make(<><path d="M6 9V3h12v6" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" rx="1.5" /></>);
export const IcQr = make(<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3.5v3.5H14z" /><path d="M21 14v3.5" /><path d="M14 21h3.5" /><path d="M21 21h.01" /></>);
export const IcHeart = make(<path d="M19.5 13.6L12 21l-7.5-7.4A5.2 5.2 0 1 1 12 6.3a5.2 5.2 0 1 1 7.5 7.3z" />);
export const IcMap = make(<><path d="M9 4L3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z" /><path d="M9 4v13" /><path d="M15 6.5v13" /></>);
export const IcReceipt = make(<><path d="M5 3h14v18l-2.3-1.5L14.4 21l-2.4-1.5L9.6 21l-2.3-1.5L5 21z" /><path d="M9 8h6" /><path d="M9 12h6" /><path d="M9 16h4" /></>);
export const IcTransfer = make(<><path d="M17 3l4 4-4 4" /><path d="M21 7H8" /><path d="M7 21l-4-4 4-4" /><path d="M3 17h13" /></>);
export const IcBox = make(<><path d="M21 8l-9-5-9 5v8l9 5 9-5z" /><path d="M3 8l9 5 9-5" /><path d="M12 13v8" /></>);
export const IcCard = make(<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /><path d="M6 15h4" /></>);
export const IcMinus = make(<path d="M5 12h14" />);
