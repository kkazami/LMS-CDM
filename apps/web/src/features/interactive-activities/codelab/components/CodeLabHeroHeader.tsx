"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import Link from "next/link";
import { CodeLabMotionToggle, CodeLabTitle } from "./CodeLabMotionControls";
import { useCodeLabReducedMotion } from "./codelab-motion";
import { LANGUAGE_LOGO_MAP } from "./LanguageLogos";
import styles from "./CodeLabHeroHeader.module.css";

const LOGOS = Object.values(LANGUAGE_LOGO_MAP);
const BANNER_LOGOS = [...LOGOS, ...LOGOS];

interface CodeLabHeroHeaderProps {
  institute: string;
  showAnalyticsLink?: boolean;
}

export default function CodeLabHeroHeader({ institute, showAnalyticsLink = false }: CodeLabHeroHeaderProps) {
  const bannerRef = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  const reduced = useCodeLabReducedMotion();

  useEffect(() => {
    if (reduced) return;
    let inView = false;
    const update = () => setRunning(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    if (bannerRef.current) observer.observe(bannerRef.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [reduced]);

  return (
    <div ref={bannerRef} className="relative overflow-hidden rounded-3xl p-4 sm:p-8 bg-white dark:bg-[#141721] border border-slate-200/80 dark:border-white/5 shadow-xs transition-colors">
      {!reduced && (
        <div className={styles.wave} data-running={running} aria-hidden="true">
          <div className={styles.row}>
            {[0, 1].map((copy) => (
              <div key={copy} className={styles.group}>
                {BANNER_LOGOS.map((Logo, index) => (
                  <div key={index} className={styles.tile} style={{ animationDelay: `${index * -0.3375}s` }}>
                    <Logo size={22} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* ── Foreground Text (Dual-Theme Light & Dark) ── */}
      <div className="relative z-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-orange-500/10 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-bold border border-orange-500/20 dark:border-orange-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>ICS Interactive CodeLab Tracks</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showAnalyticsLink && (
              <Link
                href={`/${institute}/activities/codelab/instructor`}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs transition-colors hover:text-orange-600 dark:border-white/5 dark:bg-[#141721] dark:text-[#F0F2F8]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Analytics
              </Link>
            )}
            <CodeLabMotionToggle />
          </div>
        </div>
        <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-[#F0F2F8]">
          <CodeLabTitle text="Choose Your Learning Track" />
        </h1>
        <p className="text-slate-600 dark:text-[#8B92A5] text-[15px] sm:text-sm max-w-2xl leading-relaxed font-normal">
          Step-by-step programming mastery inspired by W3Schools. 30 guided levels per track — from
          fundamental syntax to algorithmic thinking. Complete Level N to unlock Level N+1.
        </p>
      </div>
    </div>
  );
}
