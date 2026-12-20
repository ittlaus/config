import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#F59E0B]/40 bg-[#0B1222]/95 px-4 py-2 text-xs font-medium text-[#FCD34D] shadow-xl backdrop-blur-md whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>حالت آفلاین · تاریخچه و کانفیگ‌های ذخیره‌شده در دسترس هستند</span>
    </div>
  );
}
