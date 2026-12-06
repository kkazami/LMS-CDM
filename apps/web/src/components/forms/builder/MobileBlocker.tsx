"use client";

import { useEffect, useState } from "react";
import { Monitor } from "lucide-react";
import type { InstituteTheme } from "@/lib/theme";

interface MobileBlockerProps {
  theme?: InstituteTheme;
}

export default function MobileBlocker({ theme }: MobileBlockerProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const checkViewport = () => {
      // Screens below 768px (standard mobile viewports) are blocked
      setIsMobile(window.innerWidth < 768);
    };

    checkViewport();
    window.addEventListener("resize", checkViewport);
    return () => window.removeEventListener("resize", checkViewport);
  }, []);

  if (!mounted || !isMobile) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="mobile-blocker-title" className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-slate-50 px-8 text-center dark:bg-[#0B0E17]">
      <div className="mb-5 grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Monitor className="size-8" />
      </div>
      <h2 id="mobile-blocker-title" className="text-[22px] font-bold leading-tight text-slate-900 dark:text-white">
        Create assessments on a computer
      </h2>
      <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-slate-500 dark:text-[#8B92A5]">
        The form builder needs a wider screen. Open this page on a computer or a tablet in landscape to build it. You can still view existing assessments here.
      </p>
    </div>
  );
}
