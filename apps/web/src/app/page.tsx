"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Target,
  Eye,
  ArrowRight,
  ChevronDown,
  Code2,
  TrendingUp,
  Menu,
  X,
} from "lucide-react";
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
  AnimatePresence,
  useInView,
  useMotionValue,
  useSpring,
} from "framer-motion";
import SiteFooter from "@/components/layout/SiteFooter";
import { publicDisplay } from "@/lib/public-fonts";
import MultiPlatformSection from "./MultiPlatformSection";
import FaqSection from "./FaqSection";

const brand = {
  gold: "#F5C400",
  red: "#8B1A1A",
  green: "#1B5E20",
} as const;

interface ProgramData {
  id: "ics" | "ite" | "ibe";
  code: string;
  name: string;
  subtitle: string;
  description: string;
  logo: string;
  alt: string;
  color: string;
  colorLight: string;
  colorBorder: string;
  colorGlow: string;
  features: string[];
  loginUrl: string;
}

const programs: ProgramData[] = [
  {
    id: "ics",
    code: "ICS",
    name: "Institute of Computing Studies",
    subtitle: "Computing, Software Engineering & Applied Technology",
    description:
      "The Institute of Computing Studies prepares students for technology careers through rigorous programming laboratories, software engineering methodology, algorithmic problem-solving, and industry-aligned capstone projects.",
    logo: "/images/ics-crest.png",
    alt: "ICS — Institute of Computing Studies emblem",
    color: "#E06A26",
    colorLight: "rgba(224, 106, 38, 0.15)",
    colorBorder: "rgba(224, 106, 38, 0.35)",
    colorGlow: "rgba(224, 106, 38, 0.15)",
    features: [
      "Coding Laboratories & Simulations",
      "Capstone Project Development",
      "Software Systems & Database Architecture",
    ],
    loginUrl: "/login?institute=ics",
  },
  {
    id: "ite",
    code: "ITE",
    name: "Institute of Teacher Education",
    subtitle: "Pedagogical Excellence, Curriculum & Academic Leadership",
    description:
      "The Institute of Teacher Education is committed to molding values-oriented, competent professional educators equipped with contemporary instructional methodologies, classroom leadership skills, and demonstration teaching practice.",
    logo: "/images/ite-logo.jpg",
    alt: "ITE — Institute of Teacher Education emblem",
    color: "#0284C7",
    colorLight: "rgba(2, 132, 199, 0.15)",
    colorBorder: "rgba(2, 132, 199, 0.35)",
    colorGlow: "rgba(2, 132, 199, 0.15)",
    features: [
      "Instructional Design & Lesson Planning",
      "Demonstration Teaching & Rubrics",
      "Certified Educator Leadership Preparation",
    ],
    loginUrl: "/login?institute=ite",
  },
  {
    id: "ibe",
    code: "IBE",
    name: "Institute of Business and Entrepreneurship",
    subtitle: "Enterprise Management, Finance & Strategic Leadership",
    description:
      "The Institute of Business and Entrepreneurship nurtures future enterprise managers and ethical entrepreneurs through comprehensive training in financial analysis, corporate administration, marketing strategies, and venture creation.",
    logo: "/images/ibe-logo.png",
    alt: "IBE — Institute of Business and Entrepreneurship emblem",
    color: "#EAB308",
    colorLight: "rgba(234, 179, 8, 0.15)",
    colorBorder: "rgba(234, 179, 8, 0.35)",
    colorGlow: "rgba(234, 179, 8, 0.15)",
    features: [
      "Enterprise & Strategic Operations",
      "Financial Analysis & Feasibility Studies",
      "Venture Incubation & Entrepreneurship",
    ],
    loginUrl: "/login?institute=ibe",
  },
];

function ConstellationCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (reducedMotion) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(hover: none)").matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let isVisible = true;
    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    };

    window.addEventListener("resize", handleResize);

    // Mouse coordinates relative to canvas
    const mouse = { x: -1000, y: -1000, active: false };

    const handleMouseMove = (e: MouseEvent) => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      ) {
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        mouse.active = true;
      } else {
        mouse.active = false;
      }
    };

    const handleMouseLeave = () => {
      mouse.active = false;
      mouse.x = -1000;
      mouse.y = -1000;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    document.addEventListener("mouseleave", handleMouseLeave);

    // IntersectionObserver to pause animation when scrolled out of view
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isVisible = entry.isIntersecting;
        });
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    // Generate ~36 lightweight nodes for optimal 60fps performance
    const NODE_COUNT = 36;
    const nodes = Array.from({ length: NODE_COUNT }, () => ({
      x: Math.random() * (width || 800),
      y: Math.random() * (height || 600),
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      radius: Math.random() * 1.5 + 1.2,
      baseAlpha: Math.random() * 0.35 + 0.25,
    }));

    const render = () => {
      if (!isVisible) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // Update and draw nodes
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];

        // Move
        node.x += node.vx;
        node.y += node.vy;

        // Bounce off bounds
        if (node.x <= 0 || node.x >= width) node.vx *= -1;
        if (node.y <= 0 || node.y >= height) node.vy *= -1;

        // Mouse interaction: repel slightly and connect
        if (mouse.active) {
          const dx = node.x - mouse.x;
          const dy = node.y - mouse.y;
          const dist = Math.hypot(dx, dy);

          // Repel when cursor is close (< 110px)
          if (dist < 110 && dist > 0) {
            const force = (110 - dist) / 110;
            const angle = Math.atan2(dy, dx);
            node.x += Math.cos(angle) * force * 1.1;
            node.y += Math.sin(angle) * force * 1.1;

            // Connect cursor to node with subtle glowing line
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = `rgba(245, 196, 0, ${force * 0.35})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }

        // Draw glowing particle
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(245, 196, 0, ${node.baseAlpha})`;
        ctx.shadowColor = "rgba(245, 196, 0, 0.45)";
        ctx.shadowBlur = 4;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Connect nearby nodes
        for (let j = i + 1; j < nodes.length; j++) {
          const other = nodes[j];
          const dist = Math.hypot(node.x - other.x, node.y - other.y);
          if (dist < 100) {
            const alpha = (1 - dist / 100) * 0.16;
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(other.x, other.y);
            ctx.strokeStyle = `rgba(245, 196, 0, ${alpha})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseleave", handleMouseLeave);
      observer.disconnect();
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 w-full h-full z-0 opacity-40"
      aria-hidden="true"
    />
  );
}

interface CoverflowPortalProps {
  programs: ProgramData[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  onEnterProgram: (program: ProgramData) => void;
  reducedMotion: boolean;
}

function CoverflowDepartmentPortal({
  programs,
  activeIndex,
  onSelectIndex,
  onEnterProgram,
  reducedMotion,
}: CoverflowPortalProps) {
  // Cursor tracking for the active center card (pill position)
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);
  const springX = useSpring(mouseX, { damping: 25, stiffness: 320, mass: 0.5 });
  const springY = useSpring(mouseY, { damping: 25, stiffness: 320, mass: 0.5 });
  const [isCenterHovered, setIsCenterHovered] = useState(false);
  const mobileDeckRef = useRef<HTMLDivElement>(null);
  const isMobileDeckInView = useInView(mobileDeckRef, { once: true, amount: 0.05 });

  // Magnetic 3D tilt for the active center card
  // tiltX drives rotateX (vertical tilt), tiltY drives rotateY (horizontal tilt)
  const rawTiltX = useMotionValue(0); // degrees: positive = bottom edge toward viewer
  const rawTiltY = useMotionValue(0); // degrees: positive = right edge toward viewer
  const tiltX = useSpring(rawTiltX, { stiffness: 180, damping: 22, mass: 0.6 });
  const tiltY = useSpring(rawTiltY, { stiffness: 180, damping: 22, mass: 0.6 });

  const activeProgram = programs[activeIndex];

  const handleCenterMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    // Drive cursor-following pill
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
    // Drive magnetic tilt: normalize offset to -1..+1 relative to card center
    if (!reducedMotion) {
      const maxDeg = 8;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;  // -1 left, +1 right
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;  // -1 top, +1 bottom
      // rotateY: positive tilts right edge toward viewer (cursor right → tilt right)
      // rotateX: positive tilts bottom toward viewer (cursor bottom → tilt bottom)
      rawTiltY.set(nx * maxDeg);
      rawTiltX.set(-ny * maxDeg);
    }
  };

  const handleCenterMouseLeave = () => {
    setIsCenterHovered(false);
    // Spring back to flat
    rawTiltX.set(0);
    rawTiltY.set(0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSelectIndex((activeIndex - 1 + programs.length) % programs.length);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSelectIndex((activeIndex + 1) % programs.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onEnterProgram(activeProgram);
    }
  };

  return (
    <div className="w-full flex flex-col items-center">
      {/* ─── DESKTOP COVERFLOW 3D DECK (lg:flex) ─── */}
      {/* Keep the deck wrappers from intercepting clicks on cards behind their 3D plane. */}
      <motion.div
        className="pointer-events-none w-full hidden lg:flex justify-center overflow-hidden"
        initial={{ opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.05 }}
        transition={{
          duration: reducedMotion ? 0 : 0.5,
          ease: "easeOut",
          delay: reducedMotion ? 0 : 0.18,
        }}
      >
        <div
          tabIndex={0}
          onKeyDown={handleKeyDown}
          className="relative w-full max-w-5xl flex items-center justify-center min-h-145 py-4 outline-none select-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-3xl"
          style={{
            perspective: reducedMotion ? "none" : 1200,
            transformStyle: "preserve-3d",
          }}
          aria-label="Academic Department Portal 3D Coverflow. Select an institute card to bring it to center, or press Enter to launch portal."
        >
        {/* Center Deck Anchor (holds the 3 overlapping cards in 3D space) */}
        <div
          className="relative w-95 lg:w-110 h-130"
          style={{
            transformStyle: "preserve-3d",
          }}
        >
          {programs.map((prog, idx) => {
            let diff = idx - activeIndex;
            if (diff === 2) diff = -1;
            if (diff === -2) diff = 1;

            const isCenter = diff === 0;

            // Positioning & 3D rotation based on coverflow perspective:
            // diff === 0: Center upright card, elevated, unblurred (blur 0px), scale 1.0, z: 30px
            // diff === -1: Left side card, tilted away by +25deg, shifted left, blurred (blur 5px), scale 0.88, z: -90px
            // diff === 1: Right side card, tilted away by -25deg, shifted right, blurred (blur 5px), scale 0.88, z: -90px
            const xOffset = diff === 0 ? 0 : diff === -1 ? -280 : 280;
            const rotateYVal = reducedMotion ? 0 : (diff === 0 ? 0 : diff === -1 ? 25 : -25);
            const scaleVal = diff === 0 ? 1 : 0.88;
            const zVal = reducedMotion ? 0 : (diff === 0 ? 30 : -90);
            const opacityVal = diff === 0 ? 1 : 0.65;
            const filterVal = isCenter ? "blur(0px)" : "blur(5px)";
            const zIndexVal = diff === 0 ? 25 : 10;

            return (
              <motion.div
                key={prog.id}
                role="button"
                tabIndex={0}
                aria-label={`${prog.name} (${prog.code}) Portal${isCenter ? " - Active" : ""}`}
                onClick={() => {
                  if (isCenter) {
                    onEnterProgram(prog);
                  } else {
                    onSelectIndex(idx);
                  }
                }}
                onKeyDown={(e: React.KeyboardEvent) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    if (isCenter) {
                      onEnterProgram(prog);
                    } else {
                      onSelectIndex(idx);
                    }
                  }
                }}
                onMouseMove={isCenter ? handleCenterMouseMove : undefined}
                onMouseEnter={isCenter ? () => setIsCenterHovered(true) : undefined}
                onMouseLeave={isCenter ? handleCenterMouseLeave : undefined}
                initial={false}
                animate={{
                  x: xOffset,
                  rotateY: rotateYVal,
                  scale: scaleVal,
                  z: zVal,
                  opacity: opacityVal,
                  filter: filterVal,
                  zIndex: zIndexVal,
                }}
                transition={{
                  type: "spring",
                  stiffness: 240,
                  damping: 24,
                  mass: 0.8,
                }}
                className={`pointer-events-auto absolute inset-0 rounded-3xl border p-6 sm:p-7 backdrop-blur-xl transition-colors duration-300 flex flex-col justify-between overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-amber-400 select-none ${
                  isCenter
                    ? "cursor-none **:cursor-none shadow-2xl"
                    : "cursor-pointer shadow-lg hover:opacity-85"
                }`}
                style={{
                  transformStyle: "preserve-3d",
                  backgroundColor: "rgba(15, 23, 42, 0.82)",
                  borderColor: isCenter ? prog.colorBorder : "rgba(255, 255, 255, 0.10)",
                  boxShadow: isCenter
                    ? `0 24px 60px rgba(0,0,0,0.60), 0 0 45px ${prog.colorGlow}, inset 0 1px 0 rgba(255,255,255,0.12)`
                    : "0 12px 30px rgba(0,0,0,0.40), inset 0 1px 0 rgba(255,255,255,0.06)",
                  // Apply magnetic tilt only to the active center card
                  rotateX: isCenter && !reducedMotion ? tiltX : 0,
                  rotateY: isCenter && !reducedMotion ? tiltY : 0,
                }}
              >
                {/* Ambient Radial Top Glow Beam */}
                <div
                  className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full blur-2xl transition-opacity duration-300"
                  style={{
                    backgroundColor: prog.color,
                    opacity: isCenter ? 0.45 : 0.15,
                  }}
                />

                {/* Thematic Background Accent Per Institute (Subtle SVG Line-art Layer) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-10 -right-8 z-0 select-none overflow-hidden transition-opacity duration-500"
                  style={{
                    opacity: isCenter ? 0.08 : 0.035,
                  }}
                >
                  {prog.id === "ics" && (
                    <Code2
                      className="w-64 h-64 sm:w-72 sm:h-72 transform -rotate-12 stroke-[1.2]"
                      style={{ color: prog.color }}
                    />
                  )}
                  {prog.id === "ite" && (
                    <GraduationCap
                      className="w-64 h-64 sm:w-72 sm:h-72 transform -rotate-6 stroke-[1.2]"
                      style={{ color: prog.color }}
                    />
                  )}
                  {prog.id === "ibe" && (
                    <TrendingUp
                      className="w-64 h-64 sm:w-72 sm:h-72 transform -rotate-6 stroke-[1.2]"
                      style={{ color: prog.color }}
                    />
                  )}
                </div>

                {/* Custom Cursor Replacement Pill: "Enter [X] →" IS the cursor */}
                {isCenter && (
                  <motion.div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 z-40 select-none hidden md:block"
                    style={{
                      x: reducedMotion ? mouseX : springX,
                      y: reducedMotion ? mouseY : springY,
                    }}
                    initial={false}
                    animate={{
                      opacity: isCenterHovered ? 1 : 0,
                      scale: isCenterHovered ? 1 : 0.6,
                    }}
                    transition={{
                      duration: 0.18,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  >
                    <div
                      className="-translate-x-1/2 -translate-y-1/2 flex items-center gap-2 px-4 py-2 rounded-full font-bold text-xs tracking-wide shadow-2xl backdrop-blur-md border text-white whitespace-nowrap"
                      style={{
                        backgroundColor: "rgba(15, 23, 42, 0.94)",
                        borderColor: prog.colorBorder,
                        boxShadow: `0 12px 32px rgba(0, 0, 0, 0.75), 0 0 24px ${prog.colorGlow}`,
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full animate-ping"
                        style={{ backgroundColor: prog.color }}
                      />
                      <span className="text-white drop-shadow-sm">
                        Enter {prog.code}
                      </span>
                      <ArrowRight
                        className="w-3.5 h-3.5"
                        style={{ color: prog.color }}
                      />
                    </div>
                  </motion.div>
                )}

                {/* Card Main Content */}
                <div className="relative z-10">
                  {/* Top Row: Institute Logo + Institute Code Pill */}
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shadow-lg border border-white/20 flex items-center justify-center shrink-0 transition-transform duration-300 ${
                        isCenter ? "group-hover:scale-105" : ""
                      } ${
                        prog.id === "ite" ? "bg-transparent" : "bg-white p-1"
                      }`}
                      style={{
                        boxShadow: `0 0 0 2px ${prog.colorBorder}, 0 6px 18px ${prog.colorGlow}`,
                      }}
                    >
                      <div className="relative w-full h-full rounded-2xl overflow-hidden">
                        <Image
                          src={prog.logo}
                          alt={prog.alt}
                          fill
                          sizes="(max-width: 640px) 56px, 64px"
                          className={
                            prog.id === "ite" ? "w-full h-full object-cover" : "object-contain"
                          }
                          priority
                        />
                      </div>
                    </div>

                    <span
                      className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full border shadow-sm"
                      style={{
                        backgroundColor: prog.colorLight,
                        color: prog.color,
                        borderColor: prog.colorBorder,
                      }}
                    >
                      {prog.code}
                    </span>
                  </div>

                  {/* Program Full Name */}
                  <h3 className="text-lg sm:text-xl font-extrabold text-white mt-4 tracking-tight leading-snug">
                    {prog.name}
                  </h3>

                  {/* Program Subtitle / Tagline */}
                  <p
                    className="text-xs sm:text-sm font-semibold mt-1 tracking-wide"
                    style={{ color: prog.color }}
                  >
                    {prog.subtitle}
                  </p>

                  {/* Factual Description (Always visible for accessibility) */}
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mt-3 line-clamp-4">
                    {prog.description}
                  </p>

                  {/* Curricula feature highlights */}
                  <div className="flex flex-wrap gap-1.5 mt-3.5">
                    {prog.features.map((feat) => (
                      <span
                        key={feat}
                        className="text-[10px] font-medium px-2 py-0.5 rounded-md border"
                        style={{
                          backgroundColor: "rgba(255, 255, 255, 0.03)",
                          borderColor: "rgba(255, 255, 255, 0.08)",
                          color: "rgba(255, 255, 255, 0.70)",
                        }}
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="relative z-10 mt-auto pt-4 border-t border-white/8">
                  {/* Active Center Card Static Hint */}
                  {isCenter && (
                    <div className="mt-2.5 text-center text-[11px] text-slate-400/80 font-medium tracking-wide">
                      Click / Tap anywhere to enter {prog.code} Portal
                    </div>
                  )}

                  {/* Side Card Helper Hint */}
                  {!isCenter && (
                    <div className="mt-2.5 text-center text-[10px] text-slate-400/70 font-medium tracking-wide">
                      Click to bring to center
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
      </motion.div>

      {/* ─── INTERACTIVE DOTS / PILLS (Desktop Carousel Indicators) ─── */}
      <motion.div
        className="hidden lg:flex items-center justify-center gap-2 mt-6"
        initial={{ opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.05 }}
        transition={{
          duration: reducedMotion ? 0 : 0.45,
          ease: "easeOut",
          delay: reducedMotion ? 0 : 0.24,
        }}
      >
        {programs.map((prog, idx) => {
          const isSelected = activeIndex === idx;
          return (
            <button
              key={prog.id}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer"
              style={{
                backgroundColor: isSelected ? prog.colorLight : "rgba(255, 255, 255, 0.03)",
                borderColor: isSelected ? prog.colorBorder : "rgba(255, 255, 255, 0.08)",
                color: isSelected ? prog.color : "rgba(255, 255, 255, 0.50)",
              }}
              aria-label={`Select ${prog.code} Department`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  backgroundColor: isSelected ? prog.color : "rgba(255, 255, 255, 0.30)",
                }}
              />
              <span>{prog.code}</span>
            </button>
          );
        })}
      </motion.div>

      {/* ─── MOBILE STACKED CARDS (lg:hidden) ─── */}
      <motion.div
        className="lg:hidden w-full space-y-5 mt-4"
        initial={{ opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.05 }}
        transition={{
          duration: reducedMotion ? 0 : 0.5,
          ease: "easeOut",
          delay: reducedMotion ? 0 : 0.18,
        }}
      >
        {programs.map((prog) => (
          <Link
            key={prog.id}
            href={prog.loginUrl}
            className="relative rounded-3xl border p-5 backdrop-blur-xl flex flex-col justify-between overflow-hidden active:scale-[0.99] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            style={{
              backgroundColor: "rgba(15, 23, 42, 0.82)",
              borderColor: prog.colorBorder,
              boxShadow: `0 14px 35px rgba(0,0,0,0.45), 0 0 25px ${prog.colorGlow}`,
            }}
          >
            {/* Thematic Background Accent Per Institute */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-6 -right-6 z-0 select-none overflow-hidden opacity-[0.06]"
            >
              {prog.id === "ics" && (
                <Code2
                  className="w-48 h-48 transform -rotate-12 stroke-[1.2]"
                  style={{ color: prog.color }}
                />
              )}
              {prog.id === "ite" && (
                <GraduationCap
                  className="w-48 h-48 transform -rotate-6 stroke-[1.2]"
                  style={{ color: prog.color }}
                />
              )}
              {prog.id === "ibe" && (
                <TrendingUp
                  className="w-48 h-48 transform -rotate-6 stroke-[1.2]"
                  style={{ color: prog.color }}
                />
              )}
            </div>

            {/* Top Row: Institute Logo + Institute Code Pill */}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div
                className={`relative w-14 h-14 rounded-2xl overflow-hidden shadow-lg border border-white/20 flex items-center justify-center shrink-0 ${
                  prog.id === "ite" ? "bg-transparent" : "bg-white p-1"
                }`}
                style={{
                  boxShadow: `0 0 0 2px ${prog.colorBorder}, 0 6px 18px ${prog.colorGlow}`,
                }}
              >
                <div className="relative w-full h-full rounded-2xl overflow-hidden">
                  <Image
                    src={prog.logo}
                    alt={prog.alt}
                    fill
                    sizes="56px"
                    className={
                      prog.id === "ite" ? "w-full h-full object-cover" : "object-contain"
                    }
                  />
                </div>
              </div>

              <span
                className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full border shadow-sm"
                style={{
                  backgroundColor: prog.colorLight,
                  color: prog.color,
                  borderColor: prog.colorBorder,
                }}
              >
                {prog.code}
              </span>
            </div>

            {/* Program Full Name */}
            <h3 className="text-lg font-extrabold text-white mt-4 tracking-tight leading-snug">
              {prog.name}
            </h3>

            {/* Program Subtitle / Tagline */}
            <p
              className="text-xs font-semibold mt-1 tracking-wide"
              style={{ color: prog.color }}
            >
              {prog.subtitle}
            </p>

            {/* Factual Description */}
            <p className="text-xs text-slate-300 leading-relaxed mt-2.5">
              {prog.description}
            </p>

            {/* Curricula feature highlights */}
            <div className="flex flex-wrap gap-1.5 mt-3">
              {prog.features.map((feat) => (
                <span
                  key={feat}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-md border"
                  style={{
                    backgroundColor: "rgba(255, 255, 255, 0.03)",
                    borderColor: "rgba(255, 255, 255, 0.08)",
                    color: "rgba(255, 255, 255, 0.70)",
                  }}
                >
                  {feat}
                </span>
              ))}
            </div>

            {/* Mobile Action Button (Always Visible on Touch) */}
            <div className="mt-5 pt-3.5 border-t border-white/8">
              <div
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-xs tracking-wide text-white shadow-lg"
                style={{
                  background: `linear-gradient(135deg, ${prog.color}, #1E293B)`,
                  border: `1px solid ${prog.colorBorder}`,
                  boxShadow: `0 4px 20px ${prog.colorGlow}`,
                }}
              >
                <span>Tap To Enter {prog.code} Portal</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </div>
          </Link>
        ))}
      </motion.div>
    </div>
  );
}

const navLinks = [
  { href: "departments", label: "Institutes" },
  { href: "about", label: "About" },
  { href: "faq", label: "FAQs" },
  { href: "mission-vision", label: "Mission & Vision" },
] as const;

export default function HomePage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const reducedMotion = useReducedMotion() === true;
  const [mounted, setMounted] = useState(false);

  // Hero entrance: smooth fade-in without full-screen blackout
  const [textRevealed, setTextRevealed] = useState(false);

  // Responsive mobile navigation drawer state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Close mobile drawer on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Prevent background body scrolling when mobile menu drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    setMounted(true);
    if (reducedMotion) {
      setTextRevealed(true);
      return;
    }
    const revealTimer = setTimeout(() => setTextRevealed(true), 100);
    return () => clearTimeout(revealTimer);
  }, [reducedMotion]);

  // Let the poster and sign-in controls load before fetching the decorative video.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPlayback = () => {
      if (motionPreference.matches) {
        if (video.hasAttribute("src")) {
          video.pause();
          video.removeAttribute("src");
          video.load();
        }
        return;
      }
      if (document.readyState !== "complete" || video.hasAttribute("src")) return;

      video.src = "/videos/hero-bg.mp4";
      void video.play().catch(() => {
        // Browsers that block autoplay can keep displaying the poster.
      });
    };

    window.addEventListener("load", syncPlayback);
    motionPreference.addEventListener("change", syncPlayback);
    syncPlayback();
    return () => {
      window.removeEventListener("load", syncPlayback);
      motionPreference.removeEventListener("change", syncPlayback);
    };
  }, []);

  // Active program department state (for Coverflow 3D deck)
  const [activeDepartmentIndex, setActiveDepartmentIndex] = useState(0);
  const activeProgram = programs[activeDepartmentIndex] || programs[0];
  // Window scroll tracking for hero parallax
  const { scrollY } = useScroll();

  // Calm, single-axis hero parallax: gentle upward drift (-40px) and fade as sheet covers it
  const heroY = useTransform(scrollY, [0, 300], [0, -40]);
  const heroOpacity = useTransform(scrollY, [0, 200, 300], [1, 0.7, 0]);

  // Track when to apply the floating navigation background.
  const [isScrolled, setIsScrolled] = useState(false);
  useEffect(() => {
    const unsubscribe = scrollY.on("change", (latest) => {
      setIsScrolled(latest > 30);
    });
    return () => unsubscribe();
  }, [scrollY]);

  const portalHeadingRef = useRef<HTMLDivElement>(null);
  const isHeadingInView = useInView(portalHeadingRef, { once: true, amount: 0.1 });

  const mvHeadingRef = useRef<HTMLDivElement>(null);
  const isMvHeadingInView = useInView(mvHeadingRef, { once: true, amount: 0.1 });

  const missionCardRef = useRef<HTMLDivElement>(null);
  const isMissionInView = useInView(missionCardRef, { once: true, amount: 0.1 });

  const visionCardRef = useRef<HTMLDivElement>(null);
  const isVisionInView = useInView(visionCardRef, { once: true, amount: 0.1 });

  /* ─── About Section InView Hooks ─── */
  const router = useRouter();
  const [isNavigating, setIsNavigating] = useState(false);

  const handleProgramClick = useCallback(
    (program: ProgramData) => {
      if (isNavigating) return;
      setIsNavigating(true);
      setTimeout(() => {
        router.push(program.loginUrl);
      }, 250);
    },
    [isNavigating, router]
  );

  return (
    <motion.div
      id="landing-page"
      className="relative min-h-screen w-full overflow-x-clip max-w-[100vw]"
      style={{ backgroundColor: "#0B0F19" }}
      animate={{ opacity: isNavigating ? 0 : 1 }}
      transition={{ duration: reducedMotion ? 0 : 0.3, ease: "easeInOut" }}
    >
      {/* ═══════════════════ SCROLL-REACTIVE FLOATING NAVIGATION BAR ═══════════════════ */}
      {/*
        Two visual states, both always fixed at top — never hides:
        • At top (isScrolled=false): transparent, full-width, text floats over hero photo
        • Scrolled (isScrolled=true): compact rounded-xl box, dark blur bg, centered pill float
      */}
      <motion.header
        role="banner"
        className="fixed top-0 left-0 right-0 z-50 flex justify-center px-2 sm:px-4 w-full max-w-[100vw]"
        initial={false}
        animate={{
          opacity: textRevealed ? 1 : 0,
          y: textRevealed ? 0 : -8,
        }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.45, ease: "easeOut" }}
        style={{ pointerEvents: textRevealed ? "auto" : "none" }}
      >
        <motion.nav
          aria-label="Main navigation"
          className="flex items-center justify-between w-full box-border"
          animate={
            isScrolled
              ? {
                  // Compact floating box state
                  maxWidth: "960px",
                  width: "100%",
                  marginTop: "8px",
                  paddingLeft: "12px",
                  paddingRight: "12px",
                  paddingTop: "8px",
                  paddingBottom: "8px",
                  borderRadius: "16px",
                  backgroundColor: "rgba(11, 15, 25, 0.85)",
                  backdropFilter: "blur(16px)",
                  boxShadow:
                    "0 4px 24px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.08) inset",
                  borderWidth: "1px",
                  borderStyle: "solid",
                  borderColor: "rgba(255,255,255,0.12)",
                }
              : {
                  // Transparent full-width state
                  maxWidth: "1152px",
                  width: "100%",
                  marginTop: "0px",
                  paddingLeft: "14px",
                  paddingRight: "14px",
                  paddingTop: "14px",
                  paddingBottom: "14px",
                  borderRadius: "0px",
                  backgroundColor: "rgba(0,0,0,0)",
                  backdropFilter: "blur(0px)",
                  boxShadow: "none",
                  borderWidth: "1px",
                  borderStyle: "solid",
                  borderColor: "rgba(255,255,255,0)",
                }
          }
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.38, ease: [0.16, 1, 0.3, 1] }
          }
          style={{ WebkitBackdropFilter: isScrolled ? "blur(16px)" : "blur(0px)" }}
        >
          {/* Left: CDM Seal / Logo + CdM LMS Brand */}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
            }}
            className="flex items-center gap-2 sm:gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-lg p-1 shrink-0"
          >
            <div className="relative w-7 h-7 sm:w-8 sm:h-8 aspect-square rounded-full overflow-hidden bg-white p-0.5 border border-amber-400/40 shadow-sm shrink-0">
              <Image
                src="/images/cdm-logo.png"
                alt="Colegio de Montalban Seal"
                fill
                sizes="32px"
                className="object-contain"
                priority
              />
            </div>
            <span
              className="font-bold text-sm sm:text-base tracking-tight text-white group-hover:text-amber-400 transition-colors whitespace-nowrap"
              style={{
                textShadow: isScrolled ? "none" : "0 1px 8px rgba(0,0,0,0.7)",
              }}
            >
              CdM LMS
            </span>
          </a>

          {/* Desktop Links (Hidden below 1024px) */}
          <div className="hidden lg:flex items-center gap-5 xl:gap-7 shrink-0">
            {navLinks.map(({ href, label }) => (
              <a
                key={href}
                href={`#${href}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(href)?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth" });
                }}
                className="text-xs xl:text-sm font-medium transition-colors hover:text-amber-400 whitespace-nowrap"
                style={{
                  color: isScrolled ? "rgba(203,213,225,1)" : "rgba(255,255,255,0.85)",
                  textShadow: isScrolled ? "none" : "0 1px 8px rgba(0,0,0,0.65)",
                }}
              >
                {label}
              </a>
            ))}

            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-all duration-150 shadow-xs hover:shadow-sm active:scale-95 ml-2 shrink-0 whitespace-nowrap"
            >
              <span>Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Mobile & Tablet Right Controls: Sign In + Hamburger Toggle (Visible below 1024px) */}
          <div className="flex lg:hidden items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/login"
              className="inline-flex items-center px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 transition-colors shadow-xs shrink-0 whitespace-nowrap"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="p-1.5 sm:p-2 rounded-lg text-white hover:text-amber-400 bg-white/5 hover:bg-white/10 border border-white/10 transition-colors active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 cursor-pointer shrink-0"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </motion.nav>

        {/* Mobile Navigation Drawer / Dropdown */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
              />

              {/* Dropdown Card */}
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="fixed top-14 left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-50 lg:hidden rounded-2xl border border-white/15 bg-slate-950/95 backdrop-blur-2xl shadow-2xl p-4 overflow-hidden"
              >
                <div className="flex flex-col space-y-1">
                  {navLinks.map(({ href, label }) => (
                    <a
                      key={href}
                      href={`#${href}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setMobileMenuOpen(false);
                        setTimeout(() => {
                          document.getElementById(href)?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth" });
                        }, 100);
                      }}
                      className="flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10 active:bg-white/15 transition-colors"
                    >
                      <span>{label}</span>
                      <ArrowRight className="w-4 h-4 text-amber-400/70" />
                    </a>
                  ))}
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 flex flex-col gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] transition-all shadow-sm"
                  >
                    <span>Sign In to Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
                  >
                    <span>Need an account?</span>
                  </Link>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </motion.header>

      <main>
        {/* ═══════════════════ STICKY HERO SECTION ═══════════════════ */}
        <section
          className="sticky top-0 h-screen w-full flex flex-col items-center justify-center px-4 overflow-hidden z-0"
          style={{ backgroundColor: "#0B0F19" }}
        >
          {/* Background photo + dark overlays */}
          <div className="absolute inset-0 z-0 pointer-events-none" aria-hidden="true">
            <video
              ref={videoRef}
              loop
              muted
              playsInline
              preload="none"
              poster="/images/cdm-background.jpg"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(90deg, rgba(15,23,36,0.94) 0%, rgba(15,23,36,0.82) 32%, rgba(15,23,36,0.42) 70%, rgba(15,23,36,0.5) 100%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(245,196,0,0.06) 0%, transparent 60%)",
              }}
            />
          </div>

          {/* Ambient constellation particles */}
          <ConstellationCanvas reducedMotion={reducedMotion} />
          {/* Hero Content Stack — unified calm parallax motion */}
          <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8">
            <motion.div
              className="flex max-w-2xl flex-col items-start text-left"
              initial={false}
              style={
                mounted
                  ? reducedMotion
                    ? { opacity: 1 }
                    : { y: heroY, opacity: heroOpacity }
                  : { opacity: 1 }
              }
              suppressHydrationWarning
            >
              {/* Scale/Pop-in CDM Seal — strictly in place at exact hero position directly above headline */}
              <motion.div
                className="mb-6 origin-center"
                initial={false}
                animate={
                  mounted
                    ? { scale: 1, opacity: 1 }
                    : { scale: reducedMotion ? 1 : 0.35, opacity: reducedMotion ? 1 : 0 }
                }
                transition={{
                  duration: reducedMotion ? 0 : 0.85,
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <Image src="/images/cdm-logo.png" alt="Colegio de Montalban school seal" width={64} height={64} priority />
              </motion.div>

              {/* Independent Text Reveal: stationary position, pure opacity fade-in */}
              <div
                className={`flex flex-col items-start text-left transition-opacity duration-700 ease-out ${
                  textRevealed ? "opacity-100" : "opacity-0"
                }`}
              >
                {/* Headline */}
                <h1
                  className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight tracking-tight text-white"
                >
                  Your campus.<br /><em className={`${publicDisplay.className} font-normal`} style={{ color: brand.gold }}>Connected.</em>
                </h1>

                {/* Subheadline */}
                <p
                  className="mt-5 text-base sm:text-lg max-w-lg leading-relaxed"
                  style={{ color: "rgba(255,255,255,0.94)" }}
                >
                  The official Learning Management System of{" "}
                  <span className="inline-block" style={{ color: brand.gold, fontWeight: 600 }}>
                    Colegio de Montalban
                  </span>
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link href="/login" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300">Sign In<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
                  <a href="#departments" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/40 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300">Explore institutes</a>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Scroll to Explore cue */}
          <div
            className={`absolute bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 z-20 transition-opacity duration-700 ease-out motion-reduce:transition-none ${
              textRevealed ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <a
              href="#departments"
              className="flex flex-col items-center gap-1.5 rounded-lg p-2 text-white/90 hover:text-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <span className="text-[11px] font-medium tracking-widest uppercase">Scroll to explore</span>
              <ChevronDown className="size-4 text-amber-400" aria-hidden="true" />
            </a>
          </div>
        </section>

        <div className="relative z-10 w-full border-t border-white/10 bg-[#0B0F19]">
          <section id="departments" className="relative scroll-mt-16 px-4 sm:px-6 lg:px-8 pt-8 pb-16 sm:pt-12 sm:pb-24 overflow-hidden">
            {/* Subtle Ambient Constellation / Particle Field behind department portal */}
            <ConstellationCanvas reducedMotion={reducedMotion} />

            <div className="relative z-10 max-w-6xl mx-auto">
              {/* Section Header with Staggered Children */}
              <div ref={portalHeadingRef} className="text-center mb-8 sm:mb-10">
                <motion.div
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 16 }}
                  animate={
                    isHeadingInView
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: reducedMotion ? 0 : 16 }
                  }
                  transition={{ duration: reducedMotion ? 0 : 0.45, ease: "easeOut", delay: 0 }}
                >
                  <span
                    className="text-xs font-bold tracking-[0.25em] uppercase drop-shadow-sm transition-colors duration-300"
                    style={{ color: activeProgram.color }}
                  >
                    Academic Institutes
                  </span>
                </motion.div>

                <motion.h2
                  className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 16 }}
                  animate={
                    isHeadingInView
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: reducedMotion ? 0 : 16 }
                  }
                  transition={{ duration: reducedMotion ? 0 : 0.45, ease: "easeOut", delay: reducedMotion ? 0 : 0.06 }}
                >
                  Select Your Department Portal
                </motion.h2>

                <motion.p
                  className="mt-2 text-xs sm:text-sm text-slate-300 max-w-lg mx-auto"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 16 }}
                  animate={
                    isHeadingInView
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: reducedMotion ? 0 : 16 }
                  }
                  transition={{ duration: reducedMotion ? 0 : 0.45, ease: "easeOut", delay: reducedMotion ? 0 : 0.12 }}
                >
                  Choose your institute to access specialized student coursework, faculty grading rosters, and academic portals
                </motion.p>
              </div>

              {/* Coverflow 3D Department Portal Deck with Staggered InView Reveals */}
              <CoverflowDepartmentPortal
                programs={programs}
                activeIndex={activeDepartmentIndex}
                onSelectIndex={setActiveDepartmentIndex}
                onEnterProgram={handleProgramClick}
                reducedMotion={reducedMotion}
              />
            </div>
          </section>


          <section id="about" aria-labelledby="about-title" className="scroll-mt-16 border-y border-white/10 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
              <div>
                <h2 id="about-title" className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  What is CdM LMS?
                </h2>
                <p className="mt-3 max-w-md leading-relaxed text-slate-300">
                  Colegio de Montalban’s learning platform brings classwork, learning materials, and course announcements together.
                </p>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="border-t border-amber-400/50 pt-4">
                  <h3 className="text-lg font-bold text-white">For students</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Find learning materials and announcements, turn in classwork, and check your grades and feedback.
                  </p>
                </div>
                <div className="border-t border-amber-400/50 pt-4">
                  <h3 className="text-lg font-bold text-white">For instructors</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Publish learning materials and assignments, share course updates, and review and grade submissions.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <MultiPlatformSection />
          <FaqSection />

          <section
            id="mission-vision"
            className="relative scroll-mt-16 border-t border-white/10 px-4 sm:px-6 lg:px-8 py-16 sm:py-24 min-h-145"
          >
            {/* Photographic Background & Layered Atmosphere */}
            <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
              {/* Layer 1: Photographic backdrop shifted so quieter foliage sits under left text */}
              <Image
                src="/images/cdm-ynares-building.jpg"
                alt=""
                fill
                sizes="100vw"
                priority={false}
                className="object-cover object-[75%_center]"
              />

              {/* Layer 2: Directional dark scrim: deeper on left (93%) for pristine text legibility */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to right, rgba(11, 15, 25, 0.93) 0%, rgba(11, 15, 25, 0.86) 50%, rgba(11, 15, 25, 0.88) 100%)",
                }}
              />

              {/* Layer 3: Soft vertical gradient fading to page background (#0B0F19) at top & bottom edges */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to bottom, #0B0F19 0%, rgba(11, 15, 25, 0.9) 8%, transparent 28%, transparent 72%, rgba(11, 15, 25, 0.9) 92%, #0B0F19 100%)",
                }}
              />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* ─── LEFT COLUMN (~5/12): Section Text Block (Left-aligned, Vertically centered) ─── */}
                <motion.div
                  ref={mvHeadingRef}
                  className="lg:col-span-5 text-left flex flex-col items-start justify-center"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 16 }}
                  animate={
                    isMvHeadingInView
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: reducedMotion ? 0 : 16 }
                  }
                  transition={{ duration: reducedMotion ? 0 : 0.45, ease: "easeOut", delay: 0 }}
                >
                  <span className="text-xs font-bold tracking-[0.25em] uppercase text-amber-400 drop-shadow-sm">
                    Institutional Foundations
                  </span>
                  <h2 className="mt-2 text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-white tracking-tight leading-[1.15]">
                    Mission &amp; Vision
                  </h2>
                  <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
                    Guiding Colegio de Montalban in shaping tomorrow&apos;s leaders, educators, and innovators across every academic discipline.
                  </p>
                </motion.div>

                {/* ─── RIGHT COLUMN (~7/12): Vertically Stacked Mission & Vision Cards ─── */}
                <div className="lg:col-span-7 flex flex-col gap-6">
                  {/* Mission Card with Spring Scale Pop & Overshoot */}
                  <motion.div
                    ref={missionCardRef}
                    className="relative rounded-2xl border p-7 sm:p-9 overflow-hidden backdrop-blur-md transition-all duration-300 hover:shadow-2xl"
                    initial={{
                      opacity: 0,
                      scale: reducedMotion ? 1 : 0.85,
                      y: reducedMotion ? 0 : 20,
                    }}
                    animate={
                      isMissionInView
                        ? { opacity: 1, scale: 1, y: 0 }
                        : {
                            opacity: 0,
                            scale: reducedMotion ? 1 : 0.85,
                            y: reducedMotion ? 0 : 20,
                          }
                    }
                    transition={{
                      type: "spring",
                      stiffness: 280,
                      damping: 16,
                      mass: 0.75,
                      delay: reducedMotion ? 0 : 0.12,
                    }}
                    style={{
                      backgroundColor: "rgba(15, 23, 42, 0.95)",
                      borderColor: "rgba(255,255,255,0.10)",
                      boxShadow:
                        "0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)",
                    }}
                  >
                    {/* Accent top border */}
                    <div
                      className="absolute top-0 left-0 right-0 h-1"
                      style={{
                        background: `linear-gradient(90deg, ${brand.red}, ${brand.gold})`,
                      }}
                    />

                    <div className="flex items-center gap-3 mb-4">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${brand.red}20, ${brand.red}0A)`,
                          border: `1px solid ${brand.red}25`,
                        }}
                      >
                        <Target className="w-5 h-5" style={{ color: "#EF4444" }} />
                      </div>
                      <h3
                        className="text-xs font-bold tracking-[0.2em] uppercase"
                        style={{ color: "rgba(255,255,255,0.75)" }}
                      >
                        Mission
                      </h3>
                    </div>

                    <blockquote
                      className="text-base sm:text-lg leading-relaxed italic"
                      style={{ color: "rgba(255,255,255,0.88)" }}
                    >
                      &ldquo;Colegio de Montalban educates students to become highly
                      competitive and value-oriented professionals.&rdquo;
                    </blockquote>
                  </motion.div>

                  {/* Vision Card with Cascading Spring Scale Pop & Overshoot */}
                  <motion.div
                    ref={visionCardRef}
                    className="relative rounded-2xl border p-7 sm:p-9 overflow-hidden backdrop-blur-md transition-all duration-300 hover:shadow-2xl"
                    initial={{
                      opacity: 0,
                      scale: reducedMotion ? 1 : 0.85,
                      y: reducedMotion ? 0 : 20,
                    }}
                    animate={
                      isVisionInView
                        ? { opacity: 1, scale: 1, y: 0 }
                        : {
                            opacity: 0,
                            scale: reducedMotion ? 1 : 0.85,
                            y: reducedMotion ? 0 : 20,
                          }
                    }
                    transition={{
                      type: "spring",
                      stiffness: 280,
                      damping: 16,
                      mass: 0.75,
                      delay: reducedMotion ? 0 : 0.22,
                    }}
                    style={{
                      backgroundColor: "rgba(15, 23, 42, 0.95)",
                      borderColor: "rgba(255,255,255,0.10)",
                      boxShadow:
                        "0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)",
                    }}
                  >
                    {/* Accent top border */}
                    <div
                      className="absolute top-0 left-0 right-0 h-1"
                      style={{
                        background: `linear-gradient(90deg, ${brand.green}, ${brand.gold})`,
                      }}
                    />

                    <div className="flex items-center gap-3 mb-4">
                      <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${brand.green}20, ${brand.green}0A)`,
                          border: `1px solid ${brand.green}25`,
                        }}
                      >
                        <Eye className="w-5 h-5" style={{ color: "#22C55E" }} />
                      </div>
                      <h3
                        className="text-xs font-bold tracking-[0.2em] uppercase"
                        style={{ color: "rgba(255,255,255,0.75)" }}
                      >
                        Vision
                      </h3>
                    </div>

                    <blockquote
                      className="text-base sm:text-lg leading-relaxed italic"
                      style={{ color: "rgba(255,255,255,0.88)" }}
                    >
                      &ldquo;Colegio de Montalban, as an excellent higher educational
                      institution in education, business, and computing studies, is
                      committed to producing responsible and productive
                      professionals.&rdquo;
                    </blockquote>
                  </motion.div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <div className="relative z-10">
        <SiteFooter dark />
      </div>
    </motion.div>
  );
}
