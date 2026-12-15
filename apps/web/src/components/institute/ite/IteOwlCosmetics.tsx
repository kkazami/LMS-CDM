"use client";

import type { OwlHatId, OwlOutfitId } from "@/lib/ite-owl-wardrobe";
import styles from "./IteLazyOwl.module.css";

interface CosmeticLayerProps {
  outfitId?: OwlOutfitId;
  hatId?: OwlHatId;
  compact?: boolean;
  still?: boolean;
}

/**
 * Layer 1 (Back-most): Aura & orbiting cosmic particles.
 * Dropped under 40px (compact) to preserve readability.
 */
export function OwlAuraLayer({ outfitId = "none", compact = false, still = false }: CosmeticLayerProps) {
  if (compact || outfitId === "none") return null;

  if (outfitId === "golden-guardian") {
    return (
      <g className={still ? undefined : styles.auraPulse} aria-hidden="true">
        <circle cx={60} cy={66} r={52} fill="#F59E0B" opacity={0.16} />
        <circle cx={60} cy={66} r={44} fill="#FDE68A" opacity={0.22} />
      </g>
    );
  }

  if (outfitId === "celestial-sage") {
    return (
      <g aria-hidden="true">
        <defs>
          <radialGradient id="ite-owl-mythic-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#A855F7" stopOpacity={0.34} />
            <stop offset="60%" stopColor="#EC4899" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#DC2626" stopOpacity={0} />
          </radialGradient>
        </defs>
        <circle
          cx={60}
          cy={64}
          r={56}
          fill="url(#ite-owl-mythic-aura)"
          className={still ? undefined : styles.auraShift}
        />
        <g className={still ? undefined : styles.orbitStars}>
          <path d="M12 42 L14 46 L18 48 L14 50 L12 54 L10 50 L6 48 L10 46 Z" fill="#FDE68A" />
          <path d="M108 46 L109.5 49 L112.5 50.5 L109.5 52 L108 55 L106.5 52 L103.5 50.5 L106.5 49 Z" fill="#F9A8D4" />
          <circle cx={20} cy={92} r={2.2} fill="#FDE68A" />
          <circle cx={102} cy={88} r={2} fill="#C4B5FD" />
        </g>
      </g>
    );
  }

  return null;
}

/**
 * Layer 2: Back cape or phoenix-like energy wings behind the owl body.
 */
export function OwlBackLayer({ outfitId = "none", still = false }: CosmeticLayerProps) {
  if (outfitId === "golden-guardian") {
    return (
      <g className={still ? undefined : styles.capeFlow} aria-hidden="true">
        <path
          d="M32 58 C16 74 12 96 20 110 C38 106 82 106 100 110 C108 96 104 74 88 58 Z"
          fill="#B91C1C"
          stroke="#7F1D1D"
          strokeWidth={2.6}
          strokeLinejoin="round"
        />
        <path
          d="M28 98 Q60 105 92 98"
          fill="none"
          stroke="#F59E0B"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (outfitId === "celestial-sage") {
    return (
      <g className={still ? undefined : styles.energyWings} aria-hidden="true">
        <defs>
          <linearGradient id="ite-owl-phoenix-wing-l" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="50%" stopColor="#C026D3" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
          <linearGradient id="ite-owl-phoenix-wing-r" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#EF4444" />
            <stop offset="50%" stopColor="#C026D3" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
        </defs>
        {/* Left phoenix-like energy wing */}
        <path
          d="M32 62 C10 46 2 34 6 24 C16 32 22 36 28 42 C14 42 4 46 4 56 C14 54 20 56 26 60 C12 64 6 74 10 86 C20 82 28 76 34 72 Z"
          fill="url(#ite-owl-phoenix-wing-l)"
          stroke="#4C1D95"
          strokeWidth={2}
          strokeLinejoin="round"
          opacity={0.92}
        />
        {/* Right phoenix-like energy wing */}
        <path
          d="M88 62 C110 46 118 34 114 24 C104 32 98 36 92 42 C106 42 116 46 116 56 C106 54 100 56 94 60 C108 64 114 74 110 86 C100 82 92 76 86 72 Z"
          fill="url(#ite-owl-phoenix-wing-r)"
          stroke="#4C1D95"
          strokeWidth={2}
          strokeLinejoin="round"
          opacity={0.92}
        />
      </g>
    );
  }

  return null;
}

/**
 * Layer 4: Clothes sitting cleanly on the torso (y=67..104), never covering eyes or beak.
 */
export function OwlClothesLayer({
  outfitId = "none",
  compact = false,
  still = false,
}: CosmeticLayerProps) {
  if (outfitId === "none") return null;

  if (outfitId === "campus-hoodie") {
    return (
      <g aria-hidden="true">
        {/* Navy hoodie torso */}
        <path
          d="M27 72 Q60 66 93 72 C96 86 88 103 60 105 C32 103 24 86 27 72 Z"
          fill="#1E293B"
          stroke="#0F172A"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {/* Hood collar rim */}
        <path
          d="M37 70 Q60 77 83 70"
          fill="none"
          stroke="#334155"
          strokeWidth={4}
          strokeLinecap="round"
        />
        {/* Drawstrings */}
        <path d="M52 74 L51 86 M68 74 L69 86" stroke="#E2E8F0" strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={51} cy={87} r={1.8} fill="#CBD5E1" />
        <circle cx={69} cy={87} r={1.8} fill="#CBD5E1" />
        {/* Front kangaroo pocket */}
        <path
          d="M44 89 H76 L79 99 Q60 103 41 99 Z"
          fill="#334155"
          stroke="#0F172A"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      </g>
    );
  }

  if (outfitId === "study-scholar") {
    return (
      <g aria-hidden="true">
        {/* Forest-green sweater vest */}
        <path
          d="M28 72 Q60 67 92 72 C95 86 87 103 60 105 C33 103 25 86 28 72 Z"
          fill="#166534"
          stroke="#14532D"
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
        {/* Crisp white shirt V-neck & collar */}
        <path
          d="M46 69 L60 82 L74 69 Z"
          fill="#F8FAFC"
          stroke="#CBD5E1"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        {/* Argyle diamond trim */}
        <path
          d="M43 86 L48 81 L53 86 L48 91 Z M67 86 L72 81 L77 86 L72 91 Z"
          fill="#22C55E"
          opacity={0.45}
        />
        {/* Red bow tie */}
        <path
          d="M52 71 L60 74.5 L52 78 Z M68 71 L60 74.5 L68 78 Z"
          fill="#DC2626"
          stroke="#991B1B"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <circle cx={60} cy={74.5} r={2.3} fill="#EF4444" stroke="#991B1B" strokeWidth={1.2} />
      </g>
    );
  }

  if (outfitId === "code-ranger") {
    return (
      <g aria-hidden="true">
        {/* Tech jacket */}
        <path
          d="M27 71 Q60 66 93 71 C96 86 88 103 60 105 C32 103 24 86 27 71 Z"
          fill="#0F172A"
          stroke="#020617"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {/* High tech collar */}
        <path d="M38 70 L46 77 H74 L82 70" fill="none" stroke="#38BDF8" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        {/* Glowing cyan seams */}
        <path d="M60 77 V104" stroke="#22D3EE" strokeWidth={2.2} strokeLinecap="round" />
        <path d="M36 80 L44 96 M84 80 L76 96" stroke="#22D3EE" strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
        <circle cx={46} cy={85} r={2.2} fill="#22D3EE" />
      </g>
    );
  }

  if (outfitId === "arcane-professor") {
    return (
      <g aria-hidden="true">
        {/* Deep purple robe */}
        <path
          d="M26 70 Q60 65 94 70 C97 86 90 104 60 106 C30 104 23 86 26 70 Z"
          fill="#4C1D95"
          stroke="#2E1065"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {/* Gold robe trim & center stole */}
        <path
          d="M48 70 L53 105 H67 L72 70"
          fill="#5B21B6"
          stroke="#F59E0B"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        <path d="M30 72 Q60 77 90 72" fill="none" stroke="#F59E0B" strokeWidth={2.4} strokeLinecap="round" />
        {/* Mystic gold clasp */}
        <circle cx={60} cy={76} r={3.6} fill="#FDE68A" stroke="#D97706" strokeWidth={1.6} />
        {/* Slow arcane sparkles (dropped under 40px) */}
        {!compact && (
          <g className={still ? undefined : styles.sparkleFloat}>
            <path d="M22 44 L23.5 47 L26.5 48.5 L23.5 50 L22 53 L20.5 50 L17.5 48.5 L20.5 47 Z" fill="#FDE68A" />
            <path d="M98 40 L99.2 42.5 L101.8 43.7 L99.2 44.9 L98 47.4 L96.8 44.9 L94.2 43.7 L96.8 42.5 Z" fill="#DDD6FE" />
          </g>
        )}
      </g>
    );
  }

  if (outfitId === "golden-guardian") {
    return (
      <g aria-hidden="true">
        {/* Gold chest plate */}
        <path
          d="M27 71 Q60 66 93 71 C95 86 86 103 60 105 C34 103 25 86 27 71 Z"
          fill="#F59E0B"
          stroke="#92400E"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
        {/* Armor highlight plates */}
        <path
          d="M35 74 Q60 79 85 74 L81 90 Q60 96 39 90 Z"
          fill="#FDE68A"
          stroke="#B45309"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        {/* Crimson guardian sash & crest */}
        <path d="M56 76 H64 L62 103 H58 Z" fill="#B91C1C" />
        <path d="M60 78 L66 83 L60 91 L54 83 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth={1.4} />
      </g>
    );
  }

  if (outfitId === "celestial-sage") {
    return (
      <g aria-hidden="true">
        <defs>
          <linearGradient id="ite-owl-starfield-cloak" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="55%" stopColor="#4C1D95" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
        </defs>
        {/* Starfield cloak */}
        <path
          d="M25 70 Q60 65 95 70 C98 86 90 104 60 106 C30 104 22 86 25 70 Z"
          fill="url(#ite-owl-starfield-cloak)"
          stroke="#FDE68A"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        {/* Astral gold collar */}
        <path d="M35 71 Q60 80 85 71" fill="none" stroke="#FDE68A" strokeWidth={2.6} strokeLinecap="round" />
        <path d="M60 76 L63 82 L60 88 L57 82 Z" fill="#FDE68A" />
        {/* Starfield dots */}
        <circle cx={42} cy={84} r={1.6} fill="#FDE68A" />
        <circle cx={78} cy={83} r={1.8} fill="#F9A8D4" />
        <circle cx={50} cy={95} r={1.5} fill="#C4B5FD" />
        <circle cx={70} cy={96} r={1.6} fill="#FDE68A" />
        <circle cx={38} cy={94} r={1.2} fill="#FFFFFF" />
      </g>
    );
  }

  return null;
}

/**
 * Layer 6: Free hats sitting cleanly above y=34 (never covering eyes or beak).
 */
export function OwlHatLayer({ hatId = "none" }: CosmeticLayerProps) {
  if (hatId === "none") return null;

  switch (hatId) {
    case "graduation-cap":
      return (
        <g aria-hidden="true">
          <path d="M38 30 H82 L79 21 H41 Z" fill="#1E293B" stroke="#0F172A" strokeWidth={2.2} strokeLinejoin="round" />
          <path d="M60 8 L96 19 L60 30 L24 19 Z" fill="#0F172A" stroke="#1E293B" strokeWidth={2.2} strokeLinejoin="round" />
          <circle cx={60} cy={19} r={2.4} fill="#F59E0B" />
          <path d="M60 19 Q78 21 88 33" fill="none" stroke="#F59E0B" strokeWidth={2.2} strokeLinecap="round" />
          <path d="M86 32 L90 32 L91 39 L85 39 Z" fill="#F59E0B" stroke="#B45309" strokeWidth={1.2} />
        </g>
      );

    case "beanie":
      return (
        <g aria-hidden="true">
          <circle cx={60} cy={10} r={6} fill="#60A5FA" stroke="#1E3A8A" strokeWidth={2.2} />
          <path d="M33 32 C35 14 85 14 87 32 Z" fill="#2563EB" stroke="#172554" strokeWidth={2.4} strokeLinejoin="round" />
          <rect x={31} y={26} width={58} height={9} rx={4.5} fill="#1D4ED8" stroke="#172554" strokeWidth={2.2} />
          <path d="M42 27 V34 M51 27 V34 M60 27 V34 M69 27 V34 M78 27 V34" stroke="#93C5FD" strokeWidth={1.4} opacity={0.7} />
        </g>
      );

    case "baseball-cap":
      return (
        <g aria-hidden="true">
          <path d="M33 31 C35 14 85 14 87 31 Z" fill="#2563EB" stroke="#172554" strokeWidth={2.4} strokeLinejoin="round" />
          <circle cx={60} cy={16} r={2.5} fill="#EFF6FF" stroke="#172554" strokeWidth={1.5} />
          {/* Curved front visor */}
          <path d="M30 30 Q62 24 98 32 Q80 37 32 34 Z" fill="#1D4ED8" stroke="#172554" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      );

    case "party-hat":
      return (
        <g aria-hidden="true">
          <path d="M40 31 L60 4 L80 31 Z" fill="#EC4899" stroke="#831843" strokeWidth={2.3} strokeLinejoin="round" />
          <path d="M47 22 H73 M53 14 H67" stroke="#FDE047" strokeWidth={3} strokeLinecap="round" />
          <circle cx={60} cy={5} r={4.5} fill="#38BDF8" stroke="#0369A1" strokeWidth={1.8} />
        </g>
      );

    case "straw-hat":
      return (
        <g aria-hidden="true">
          <ellipse cx={60} cy={30} rx={42} ry={6.5} fill="#FDE68A" stroke="#B45309" strokeWidth={2.2} />
          <path d="M38 29 C40 14 80 14 82 29 Z" fill="#FCD34D" stroke="#B45309" strokeWidth={2.2} strokeLinejoin="round" />
          <path d="M39 26 Q60 29 81 26" fill="none" stroke="#DC2626" strokeWidth={4} strokeLinecap="round" />
        </g>
      );

    case "headphones":
      return (
        <g aria-hidden="true">
          {/* Top headband */}
          <path d="M23 54 C21 16 99 16 97 54" fill="none" stroke="#1E293B" strokeWidth={5.5} strokeLinecap="round" />
          <path d="M30 30 Q60 16 90 30" fill="none" stroke="#3B82F6" strokeWidth={2.5} strokeLinecap="round" />
          {/* Left & right ear cups */}
          <rect x={16} y={44} width={11} height={20} rx={5.5} fill="#2563EB" stroke="#0F172A" strokeWidth={2.2} />
          <rect x={93} y={44} width={11} height={20} rx={5.5} fill="#2563EB" stroke="#0F172A" strokeWidth={2.2} />
        </g>
      );

    case "chef-hat":
      return (
        <g aria-hidden="true">
          <path
            d="M39 26 C31 20 34 9 45 11 C48 4 72 4 75 11 C86 9 89 20 81 26 Z"
            fill="#FFFFFF"
            stroke="#94A3B8"
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          <rect x={39} y={24} width={42} height={9} rx={3} fill="#F8FAFC" stroke="#94A3B8" strokeWidth={2.2} />
          <path d="M51 25 V32 M60 25 V32 M69 25 V32" stroke="#CBD5E1" strokeWidth={1.6} />
        </g>
      );

    case "sleep-cap":
      return (
        <g aria-hidden="true">
          <path
            d="M35 31 C36 13 64 9 83 18 C92 22 97 30 96 36 C89 31 82 29 77 31 Z"
            fill="#1D4ED8"
            stroke="#172554"
            strokeWidth={2.3}
            strokeLinejoin="round"
          />
          <rect x={33} y={27} width={48} height={7} rx={3.5} fill="#EFF6FF" stroke="#172554" strokeWidth={2} />
          <circle cx={96} cy={36} r={5} fill="#EFF6FF" stroke="#172554" strokeWidth={2} />
          <circle cx={56} cy={20} r={1.6} fill="#FDE68A" />
          <circle cx={72} cy={22} r={1.4} fill="#FDE68A" />
        </g>
      );

    case "flower-crown":
      return (
        <g aria-hidden="true">
          <path d="M32 30 Q60 23 88 30" fill="none" stroke="#15803D" strokeWidth={3.6} strokeLinecap="round" />
          {[
            { cx: 38, cy: 28, fill: "#F472B6" },
            { cx: 49, cy: 25, fill: "#FBBF24" },
            { cx: 60, cy: 24, fill: "#60A5FA" },
            { cx: 71, cy: 25, fill: "#FBBF24" },
            { cx: 82, cy: 28, fill: "#F472B6" },
          ].map((f, i) => (
            <g key={i}>
              <circle cx={f.cx} cy={f.cy} r={5} fill={f.fill} stroke="#14532D" strokeWidth={1.5} />
              <circle cx={f.cx} cy={f.cy} r={1.8} fill="#FEF9C3" />
            </g>
          ))}
        </g>
      );

    case "hard-hat":
      return (
        <g aria-hidden="true">
          <path d="M33 30 C34 12 86 12 87 30 Z" fill="#FACC15" stroke="#854D0E" strokeWidth={2.4} strokeLinejoin="round" />
          <path d="M54 14 H66 V27 H54 Z" fill="#EAB308" stroke="#854D0E" strokeWidth={1.8} />
          <path d="M27 30 H93 Q90 35 60 35 Q30 35 27 30 Z" fill="#FDE047" stroke="#854D0E" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      );

    default:
      return null;
  }
}

/**
 * Layer 7 (Front-most): Held items (small book, mini laptop, floating open book).
 * Dropped under 40px (compact) to keep small avatars legible.
 */
export function OwlHeldItemLayer({
  outfitId = "none",
  compact = false,
  still = false,
}: CosmeticLayerProps) {
  if (compact || outfitId === "none") return null;

  if (outfitId === "study-scholar") {
    return (
      <g aria-hidden="true">
        {/* Small hardcover book tucked under right wing */}
        <rect
          x={82}
          y={74}
          width={18}
          height={22}
          rx={2.5}
          transform="rotate(-10 91 85)"
          fill="#991B1B"
          stroke="#450A0A"
          strokeWidth={2}
        />
        <path d="M86 76 L89 94" stroke="#FEF3C7" strokeWidth={2} strokeLinecap="round" />
      </g>
    );
  }

  if (outfitId === "code-ranger") {
    return (
      <g aria-hidden="true">
        {/* Small glowing cyan laptop */}
        <rect
          x={80}
          y={74}
          width={24}
          height={16}
          rx={2.5}
          fill="#1E293B"
          stroke="#020617"
          strokeWidth={2}
        />
        <rect x={83} y={77} width={18} height={10} rx={1} fill="#0891B2" />
        <path d="M86 81 H95 M86 84 H92" stroke="#CFFAFE" strokeWidth={1.5} strokeLinecap="round" />
        <path d="M77 90 H107 L104 94 H80 Z" fill="#475569" stroke="#020617" strokeWidth={1.8} strokeLinejoin="round" />
      </g>
    );
  }

  if (outfitId === "arcane-professor") {
    return (
      <g className={still ? undefined : styles.bookFloat} aria-hidden="true">
        {/* Floating open spellbook */}
        <path
          d="M84 74 Q94 70 100 75 Q106 70 115 74 L113 90 Q105 87 100 91 Q94 87 86 90 Z"
          fill="#FEF3C7"
          stroke="#B45309"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <path d="M100 75 V91" stroke="#D97706" strokeWidth={1.8} />
        <path d="M89 79 H96 M104 79 H111 M89 83 H95 M104 83 H110" stroke="#7C3AED" strokeWidth={1.3} strokeLinecap="round" />
      </g>
    );
  }

  return null;
}

/**
 * Standalone item preview thumbnail for Wardrobe cards.
 */
export function OwlCosmeticThumbnail({
  hatId,
  outfitId,
}: {
  hatId?: OwlHatId;
  outfitId?: OwlOutfitId;
}) {
  if (hatId) {
    if (hatId === "none") {
      return (
        <svg viewBox="0 0 120 70" className="h-12 w-16" aria-hidden="true">
          <circle cx={60} cy={35} r={20} fill="none" stroke="currentColor" strokeOpacity={0.28} strokeWidth={3} strokeDasharray="5 4" />
          <path d="M48 47 L72 23" stroke="currentColor" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />
        </svg>
      );
    }
    return (
      <svg viewBox="10 0 100 68" className="h-12 w-16 overflow-visible" aria-hidden="true">
        <g transform="translate(0, 12)">
          <OwlHatLayer hatId={hatId} />
        </g>
      </svg>
    );
  }

  if (outfitId === "none") {
    return (
      <svg viewBox="0 0 120 70" className="h-12 w-16" aria-hidden="true">
        <circle cx={60} cy={35} r={20} fill="none" stroke="currentColor" strokeOpacity={0.28} strokeWidth={3} strokeDasharray="5 4" />
        <path d="M48 47 L72 23" stroke="currentColor" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 16 120 100" className="h-12 w-16 overflow-visible" aria-hidden="true">
      <OwlAuraLayer outfitId={outfitId} still />
      <OwlBackLayer outfitId={outfitId} still />
      <OwlClothesLayer outfitId={outfitId} still />
      <OwlHeldItemLayer outfitId={outfitId} still />
    </svg>
  );
}
