import {
  ICT_LAB_MODULE_IDS,
  type HardwarePart,
  type IctLabModuleId,
  type LanCableType,
  type LanFault,
} from './types';

export const MAX_PLAYGROUND_BYTES = 100 * 1024;
export const PLAYGROUND_POSTMESSAGE_SOURCE = 'cdm-ict-playground';
export const PLAYGROUND_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data: https:;";

export interface PlaygroundConsoleEntry {
  level: 'log' | 'warn' | 'error' | 'info';
  text: string;
  timestamp: number;
}

export function parseIctModule(raw: string | null | undefined): IctLabModuleId | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if ((ICT_LAB_MODULE_IDS as readonly string[]).includes(trimmed)) {
    return trimmed as IctLabModuleId;
  }
  return null;
}

function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

export function computeProjectByteSize(html: string, css: string, js: string): number {
  return utf8ByteLength(html) + utf8ByteLength(css) + utf8ByteLength(js);
}

function escapeClosingTag(content: string, tagName: 'style' | 'script'): string {
  const regex = new RegExp(`</${tagName}`, 'gi');
  return content.replace(regex, `<\\/${tagName}`);
}

/**
 * Builds the sandboxed HTML document for the ICT Lab Code Playground WebView.
 * Forwards console logs and runtime errors via `window.ReactNativeWebView.postMessage`.
 */
export function buildMobilePlaygroundHtml(
  html: string,
  css: string,
  js: string,
  runId = 0
): string {
  const safeCss = escapeClosingTag(css, 'style');
  const safeJs = escapeClosingTag(js, 'script');

  const bridgeScript = `
(function() {
  var SOURCE = "${PLAYGROUND_POSTMESSAGE_SOURCE}";
  function formatArg(val) {
    if (val === undefined) return "undefined";
    if (val === null) return "null";
    if (typeof val === "string") return val;
    if (val instanceof Error || (val && typeof val === "object" && (val.name || val.message))) {
      var name = val.name || "Error";
      var message = val.message || "";
      return message.indexOf(name) === 0 ? message : name + ": " + message;
    }
    try { return JSON.stringify(val); } catch (e) { return String(val); }
  }
  function send(level, argsLike) {
    try {
      var arr = [];
      for (var i = 0; i < argsLike.length; i++) arr.push(formatArg(argsLike[i]));
      var payload = { source: SOURCE, level: level, args: arr, timestamp: Date.now() };
      if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === "function") {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, "*");
      }
    } catch (e) {}
  }
  window.__cdmReportError = function(err) {
    var msg = formatArg(err);
    if (msg.indexOf("Uncaught ") !== 0) msg = "Uncaught " + msg;
    send("error", [msg]);
  };
  var origLog = console.log, origInfo = console.info, origWarn = console.warn, origError = console.error;
  console.log = function() { send("log", arguments); if (origLog) origLog.apply(console, arguments); };
  console.info = function() { send("info", arguments); if (origInfo) origInfo.apply(console, arguments); };
  console.warn = function() { send("warn", arguments); if (origWarn) origWarn.apply(console, arguments); };
  console.error = function() { send("error", arguments); if (origError) origError.apply(console, arguments); };
  window.addEventListener("error", function(ev) {
    var msg = ev && ev.error ? formatArg(ev.error) : (ev && ev.message) || "Uncaught runtime error";
    send("error", [msg]);
  });
})();
`.trim();

  return `<!DOCTYPE html>
<!-- cdm-run:${runId} -->
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${PLAYGROUND_CSP}" />
<style>${safeCss}</style>
<script>${bridgeScript}</script>
</head>
<body>
${html}
<script>
try {
${safeJs}
} catch (__err) {
  if (typeof window.__cdmReportError === "function") {
    window.__cdmReportError(__err);
  }
}
</script>
</body>
</html>`;
}

export function parsePlaygroundConsoleMessage(raw: string): PlaygroundConsoleEntry | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || parsed.source !== PLAYGROUND_POSTMESSAGE_SOURCE) return null;
    const level = parsed.level;
    if (level !== 'log' && level !== 'warn' && level !== 'error' && level !== 'info') {
      return null;
    }
    const rawArgs = Array.isArray(parsed.args) ? parsed.args : [];
    const text = rawArgs
      .slice(0, 50)
      .map((item) => (typeof item === 'string' ? item.slice(0, 2000) : String(item).slice(0, 2000)))
      .join(' ');
    const timestamp = typeof parsed.timestamp === 'number' ? parsed.timestamp : Date.now();
    return { level, text, timestamp };
  } catch {
    return null;
  }
}

// ─── Hardware Explorer Bounding Boxes & Quiz ─────────────────────────────────

export interface HardwarePartBoundingBox {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isSurface?: boolean;
}

export const HARDWARE_PART_BOUNDING_BOXES: readonly HardwarePartBoundingBox[] = [
  { id: 'motherboard', label: 'Motherboard', x: 130, y: 52, width: 380, height: 304, isSurface: true },
  { id: 'case-fan', label: 'Case Fan', x: 48, y: 76, width: 66, height: 110 },
  { id: 'cpu-cooler', label: 'CPU Cooler', x: 220, y: 60, width: 116, height: 44 },
  { id: 'cpu', label: 'CPU', x: 232, y: 112, width: 92, height: 84 },
  { id: 'ram', label: 'RAM', x: 362, y: 84, width: 118, height: 112 },
  { id: 'cmos-battery', label: 'CMOS', x: 338, y: 202, width: 52, height: 52 },
  { id: 'gpu', label: 'GPU', x: 148, y: 214, width: 184, height: 64 },
  { id: 'nic', label: 'NIC', x: 148, y: 292, width: 164, height: 46 },
  { id: 'sata-cable', label: 'SATA', x: 456, y: 298, width: 112, height: 34 },
  { id: 'ssd', label: 'SSD', x: 574, y: 72, width: 184, height: 86 },
  { id: 'hdd', label: 'HDD', x: 574, y: 192, width: 184, height: 104 },
  { id: 'psu', label: 'PSU', x: 56, y: 392, width: 310, height: 98 },
] as const;

export type HardwareQuizMode = 'CLICK_THE_PART' | 'NAME_THE_PART';

export interface HardwareQuizQuestion {
  index: number;
  partId: string;
  partName: string;
  partFunction: string;
  partCategory: string;
  options: string[];
}

function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function generateHardwareQuizQuestions(
  parts: readonly HardwarePart[],
  mode: HardwareQuizMode,
  count = 10,
  rng: () => number = Math.random
): HardwareQuizQuestion[] {
  if (parts.length === 0) return [];
  const shuffledParts = shuffleArray(parts, rng);
  const selected: HardwarePart[] = [];
  for (let i = 0; i < count; i++) {
    selected.push(shuffledParts[i % shuffledParts.length]!);
  }
  return selected.map((target, index) => {
    let options: string[] = [];
    if (mode === 'NAME_THE_PART') {
      const distractors = shuffleArray(
        parts.filter((p) => p.id !== target.id).map((p) => p.name),
        rng
      ).slice(0, 3);
      options = shuffleArray([target.name, ...distractors], rng);
    }
    return {
      index,
      partId: target.id,
      partName: target.name,
      partFunction: target.function,
      partCategory: target.category,
      options,
    };
  });
}

// ─── LAN Cable Tester Simulation ─────────────────────────────────────────────

export type CableTesterResultKind =
  | 'straight-through'
  | 'crossover'
  | 'open'
  | 'short'
  | 'miswire';

export interface CableTesterPinStep {
  pinA: number;
  wireA: string | null;
  ledsA: number[];
  ledsB: number[];
  mappingLabel: string;
  status: 'ok' | 'open' | 'short';
}

export interface CableTesterSimulationResult {
  classification: CableTesterResultKind;
  matchedCableType: LanCableType | null;
  matchedFault: LanFault | null;
  steps: CableTesterPinStep[];
  wrongPins: { pinA: number; actualPinB: number | null; reason: string }[];
  openPins: number[];
  shortedPins: [number, number] | null;
}

function patternsMatch(
  actualPairs: readonly [number, number][],
  expectedPattern: readonly [number, number][]
): boolean {
  if (actualPairs.length !== expectedPattern.length) return false;
  return expectedPattern.every(([pinA, pinB]) => {
    const found = actualPairs.find(([a]) => a === pinA);
    return found !== undefined && found[1] === pinB;
  });
}

export function simulateCableTester(params: {
  endAPins: readonly (string | null)[];
  endBPins: readonly (string | null)[];
  openPins?: readonly number[];
  shortedPinPair?: readonly [number, number] | null;
  cableTypes: readonly LanCableType[];
  faults: readonly LanFault[];
}): CableTesterSimulationResult {
  const {
    endAPins,
    endBPins,
    openPins = [],
    shortedPinPair = null,
    cableTypes,
    faults,
  } = params;

  const openPinSet = new Set(openPins);
  const steps: CableTesterPinStep[] = [];
  const discoveredPairs: [number, number][] = [];
  const wrongPins: { pinA: number; actualPinB: number | null; reason: string }[] = [];
  const detectedOpenPins: number[] = [];

  for (let idx = 0; idx < 8; idx++) {
    const pinA = idx + 1;
    const wireA = endAPins[idx] ?? null;
    const isSimulatedOpen = openPinSet.has(pinA);

    if (!wireA || isSimulatedOpen) {
      detectedOpenPins.push(pinA);
      wrongPins.push({
        pinA,
        actualPinB: null,
        reason: `Pin ${pinA} has no continuity (open contact).`,
      });
      steps.push({
        pinA,
        wireA,
        ledsA: [],
        ledsB: [],
        mappingLabel: `${pinA}-OPEN`,
        status: 'open',
      });
      continue;
    }

    const matchingPinsB: number[] = [];
    for (let bIdx = 0; bIdx < 8; bIdx++) {
      const pinB = bIdx + 1;
      if (endBPins[bIdx] === wireA && !openPinSet.has(pinB)) {
        matchingPinsB.push(pinB);
      }
    }

    if (matchingPinsB.length === 0) {
      detectedOpenPins.push(pinA);
      wrongPins.push({
        pinA,
        actualPinB: null,
        reason: `Wire "${wireA}" at End A Pin ${pinA} is not connected on End B.`,
      });
      steps.push({
        pinA,
        wireA,
        ledsA: [pinA],
        ledsB: [],
        mappingLabel: `${pinA}-OPEN`,
        status: 'open',
      });
      continue;
    }

    const isShorted =
      shortedPinPair !== null &&
      (shortedPinPair[0] === pinA || shortedPinPair[1] === pinA);

    if (isShorted && shortedPinPair) {
      const otherPinA = shortedPinPair[0] === pinA ? shortedPinPair[1] : shortedPinPair[0];
      const otherWireA = endAPins[otherPinA - 1] ?? null;
      const shortedPinsB = new Set<number>(matchingPinsB);
      if (otherWireA && !openPinSet.has(otherPinA)) {
        for (let bIdx = 0; bIdx < 8; bIdx++) {
          const pinB = bIdx + 1;
          if (endBPins[bIdx] === otherWireA && !openPinSet.has(pinB)) {
            shortedPinsB.add(pinB);
          }
        }
      }
      const ledsA = [pinA, otherPinA].sort((a, b) => a - b);
      const ledsB = Array.from(shortedPinsB).sort((a, b) => a - b);
      steps.push({
        pinA,
        wireA,
        ledsA,
        ledsB,
        mappingLabel: `${pinA}-${ledsB.join('&')} (SHORT)`,
        status: 'short',
      });
      wrongPins.push({
        pinA,
        actualPinB: matchingPinsB[0] ?? null,
        reason: `Pin ${ledsA[0]} and Pin ${ledsA[1]} are shorted together.`,
      });
      continue;
    }

    const primaryPinB = matchingPinsB[0]!;
    discoveredPairs.push([pinA, primaryPinB]);
    steps.push({
      pinA,
      wireA,
      ledsA: [pinA],
      ledsB: matchingPinsB,
      mappingLabel: `${pinA}-${primaryPinB}`,
      status: 'ok',
    });
  }

  if (shortedPinPair !== null) {
    return {
      classification: 'short',
      matchedCableType: null,
      matchedFault: faults.find((f) => f.id === 'short') ?? null,
      steps,
      wrongPins,
      openPins: detectedOpenPins,
      shortedPins: [shortedPinPair[0], shortedPinPair[1]],
    };
  }

  if (detectedOpenPins.length > 0) {
    return {
      classification: 'open',
      matchedCableType: null,
      matchedFault: faults.find((f) => f.id === 'open') ?? null,
      steps,
      wrongPins,
      openPins: detectedOpenPins,
      shortedPins: null,
    };
  }

  const straightType = cableTypes.find((c) => c.id === 'straight-through') ?? null;
  if (straightType && patternsMatch(discoveredPairs, straightType.testerPattern)) {
    return {
      classification: 'straight-through',
      matchedCableType: straightType,
      matchedFault: null,
      steps,
      wrongPins: [],
      openPins: [],
      shortedPins: null,
    };
  }

  const crossoverType = cableTypes.find((c) => c.id === 'crossover') ?? null;
  if (crossoverType && patternsMatch(discoveredPairs, crossoverType.testerPattern)) {
    return {
      classification: 'crossover',
      matchedCableType: crossoverType,
      matchedFault: null,
      steps,
      wrongPins: [],
      openPins: [],
      shortedPins: null,
    };
  }

  const miswirePins = discoveredPairs
    .filter(([a, b]) => a !== b)
    .map(([pinA, pinB]) => ({
      pinA,
      actualPinB: pinB,
      reason: `End A Pin ${pinA} reaches End B Pin ${pinB}.`,
    }));

  return {
    classification: 'miswire',
    matchedCableType: null,
    matchedFault: faults.find((f) => f.id === 'miswire') ?? null,
    steps,
    wrongPins: miswirePins,
    openPins: [],
    shortedPins: null,
  };
}
