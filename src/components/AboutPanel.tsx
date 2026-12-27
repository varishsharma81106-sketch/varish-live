"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ABOUT_ME } from "@/content/aboutMe";

/**
 * The "About Me" text panel: the tagline types itself in once (Silkscreen
 * pixel font), the bio is stacked into numbered "layers" that slide in one
 * after another on scroll along a thin neural-network line with a pulse
 * travelling down it, the key sentence is a large highlighted quote, and the
 * interests are colourful blocks (matching the falling puzzle pieces) that
 * lift and highlight their related words in the text on hover/tap.
 *
 * The wording lives verbatim in src/content/aboutMe.ts — nothing added,
 * nothing changed. No libraries, no glow; under prefers-reduced-motion every
 * piece of text is simply visible (no typing, no slides, no pulse).
 */

/** Layer structure: labels + which paragraphs live in each layer. */
const ABOUT_LAYERS = [
  { number: "01", label: "WHO I AM", paragraphs: [0] },
  { number: "02", label: "WHAT MAKES ME CURIOUS", paragraphs: [1] },
  { number: "03", label: "WHAT I'M BUILDING UP", paragraphs: [2] },
  { number: "04", label: "WHERE I'M HEADING", paragraphs: [3, 4] },
] as const;

/** The large highlighted quote (paragraph index 4 of the bio). */
const QUOTE_PARAGRAPH_INDEX = 3;

/** Interest block colours — matching the falling puzzle pieces. */
const INTEREST_COLORS: Record<string, string> = {
  "AI and Machine Learning": "#32cd32",
  "Systems Engineering": "#22d3ee",
  "Research and Exploration": "#ec4899",
  "Open Source": "#ff8a00",
  "CS Foundations": "#ffb800",
};

/** Words highlighted in yellow all the time. */
const STATIC_HIGHLIGHTS = [
  "Computer Science",
  "Computer Vision",
  "intelligent technologies",
];

/** Words that light up while their interest block is hovered/tapped. */
const TAG_PHRASES: Record<string, readonly string[]> = {
  "AI and Machine Learning": [
    "Artificial Intelligence",
    "Machine Learning",
    "machines learn",
    "Deep Learning",
  ],
  "Systems Engineering": [
    "engineering of intelligent systems",
    "complex systems are built",
    "AI systems",
  ],
  "Research and Exploration": ["curious", "beneath the surface", "exploring"],
  "Open Source": ["experimenting", "building"],
  "CS Foundations": [
    "foundations",
    "Mathematics, Data Structures and Algorithms",
    "algorithms are designed",
    "mathematical ideas",
  ],
};

interface HighlightPhrase {
  text: string;
  /** Interest tag this phrase belongs to; undefined = always-on yellow. */
  tag?: string;
}

const ALL_PHRASES: readonly HighlightPhrase[] = [
  ...STATIC_HIGHLIGHTS.map((text) => ({ text })),
  ...Object.entries(TAG_PHRASES).flatMap(([tag, texts]) =>
    texts.map((text) => ({ text, tag }))
  ),
];

/**
 * Splits `text` around every known phrase (longest match wins at each
 * position) and wraps matches in spans. Static phrases are always yellow;
 * tag phrases light up only while their interest block is active. The text
 * content itself is never altered.
 */
function renderHighlighted(
  text: string,
  activeInterest: string | null
): ReactNode[] {
  const parts: ReactNode[] = [];
  let remaining = text;
  let key = 0;
  while (remaining.length > 0) {
    let bestIndex = -1;
    let bestPhrase: HighlightPhrase | null = null;
    for (const phrase of ALL_PHRASES) {
      const index = remaining.indexOf(phrase.text);
      if (index < 0) {
        continue;
      }
      if (
        bestIndex === -1 ||
        index < bestIndex ||
        (index === bestIndex &&
          bestPhrase &&
          phrase.text.length > bestPhrase.text.length)
      ) {
        bestIndex = index;
        bestPhrase = phrase;
      }
    }
    if (!bestPhrase || bestIndex < 0) {
      parts.push(remaining);
      break;
    }
    if (bestIndex > 0) {
      parts.push(remaining.slice(0, bestIndex));
    }
    const isActive =
      bestPhrase.tag !== undefined && bestPhrase.tag === activeInterest;
    parts.push(
      <span
        key={key++}
        className={
          bestPhrase.tag === undefined
            ? "font-medium text-[#ffb800]"
            : isActive
              ? "bg-[#ffb800] px-0.5 font-medium text-[#0e0e0e]"
              : undefined
        }
      >
        {bestPhrase.text}
      </span>
    );
    remaining = remaining.slice(bestIndex + bestPhrase.text.length);
  }
  return parts;
}

export function AboutPanel() {
  const panelRef = useRef<HTMLDivElement>(null);
  const layersRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const typingStartedRef = useRef(false);
  // Tracks whether the last pointerdown came from touch, so the click
  // handler can toggle for taps/keyboard without fighting hover.
  const touchDownRef = useRef(false);

  const [reducedMotion, setReducedMotion] = useState(false);
  // Start at the full tagline so server and first client render match; the
  // typing run resets to 0 only when the panel scrolls into view.
  const [typedCount, setTypedCount] = useState(ABOUT_ME.tagline.length);
  const [activeInterest, setActiveInterest] = useState<string | null>(null);

  const tagline = ABOUT_ME.tagline;
  const displayedTagline = reducedMotion ? tagline : tagline.slice(0, typedCount);
  const typing = !reducedMotion && typedCount < tagline.length;

  // Track reduced motion live.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // The tagline types itself in once when the panel scrolls into view.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || reducedMotion || typingStartedRef.current) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        observer.disconnect();
        if (typingStartedRef.current) {
          return;
        }
        // Re-check at fire time: reduced motion may have been enabled since.
        if (
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          return;
        }
        typingStartedRef.current = true;
        setTypedCount(0);
        let index = 0;
        typingTimerRef.current = window.setInterval(() => {
          index += 1;
          setTypedCount(index);
          if (index >= tagline.length && typingTimerRef.current !== null) {
            window.clearInterval(typingTimerRef.current);
            typingTimerRef.current = null;
          }
        }, 45);
      },
      { threshold: 0.35 }
    );
    observer.observe(panel);
    return () => {
      observer.disconnect();
      if (typingTimerRef.current !== null) {
        window.clearInterval(typingTimerRef.current);
        typingTimerRef.current = null;
      }
    };
  }, [reducedMotion, tagline]);

  // Layers slide in one after another as they scroll into view.
  useEffect(() => {
    const container = layersRef.current;
    if (!container) {
      return;
    }
    const layers = Array.from(
      container.querySelectorAll<HTMLElement>("[data-about-layer]")
    );
    if (layers.length === 0) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      layers.forEach((layer) => layer.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target as HTMLElement)
          .sort(
            (a, b) =>
              Number(a.dataset.aboutLayer) - Number(b.dataset.aboutLayer)
          );
        entering.forEach((layer, order) => {
          layer.style.setProperty("--layer-delay", `${order * 110}ms`);
          layer.classList.add("is-visible");
          observer.unobserve(layer);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -4% 0px" }
    );
    layers.forEach((layer) => observer.observe(layer));
    return () => observer.disconnect();
  }, []);

  // A small pulse travels down the neural line as the page scrolls.
  useEffect(() => {
    if (reducedMotion) {
      return;
    }
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const panel = panelRef.current;
      const line = lineRef.current;
      const pulse = pulseRef.current;
      if (!panel || !line || !pulse) {
        return;
      }
      const rect = panel.getBoundingClientRect();
      const travel = Math.max(0, line.clientHeight - 9);
      const progress = Math.min(
        1,
        Math.max(
          0,
          (window.innerHeight * 0.55 - rect.top) / Math.max(1, rect.height)
        )
      );
      pulse.style.transform = `translate3d(0, ${progress * travel}px, 0)`;
    };
    const onScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [reducedMotion]);

  return (
    <div
      ref={panelRef}
      className="rounded border border-[#2e2e2e] bg-[#1a1a1a] p-4 sm:p-6"
    >
      {/* Tagline: big Silkscreen pixel text that types itself in once.
          The invisible copy reserves the final height; the sr-only copy is
          what screen readers announce. */}
      <p className="relative font-pixel text-lg leading-snug text-[#f2f2f2] sm:text-2xl sm:leading-snug">
        <span className="sr-only">{tagline}</span>
        <span aria-hidden="true" className="invisible">
          {tagline}
        </span>
        <span aria-hidden="true" className="absolute inset-0">
          {displayedTagline}
          {typing && (
            <span className="ml-0.5 inline-block h-[0.8em] w-[0.45em] translate-y-[0.08em] bg-[#ffb800]" />
          )}
        </span>
      </p>

      {/* Numbered layers on a thin neural-network line with a scroll pulse. */}
      <div ref={layersRef} className="relative mt-6 sm:mt-7">
        <div
          ref={lineRef}
          aria-hidden="true"
          className="absolute bottom-2 left-[7px] top-2 w-px bg-[#2e2e2e]"
        />
        {!reducedMotion && (
          <div
            ref={pulseRef}
            aria-hidden="true"
            className="absolute left-[3px] top-2 h-[9px] w-[9px] bg-[#ffb800]"
          />
        )}

        {ABOUT_LAYERS.map((layer, layerIndex) => (
          <div
            key={layer.number}
            data-about-layer={layerIndex}
            className="about-layer relative pb-6 pl-7 last:pb-0 sm:pl-9"
          >
            {/* Node on the line + short connector, like a neural network. */}
            <span
              aria-hidden="true"
              className="absolute left-0 top-[3px] h-[15px] w-[15px] border-2 border-[#ffb800] bg-[#0e0e0e]"
            />
            <span
              aria-hidden="true"
              className="absolute left-[15px] top-[10px] h-px w-2.5 bg-[#2e2e2e] sm:w-4"
            />
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#ffb800]">
              {layer.number} {layer.label}
            </p>
            <div className="mt-2 max-w-[62ch] space-y-3">
              {layer.paragraphs.map((paragraphIndex) => {
                const paragraph = ABOUT_ME.paragraphs[paragraphIndex];
                if (paragraphIndex === QUOTE_PARAGRAPH_INDEX) {
                  return (
                    <blockquote
                      key={paragraphIndex}
                      className="border-l-2 border-[#ffb800] bg-[#0e0e0e] px-3 py-2.5 text-base font-semibold leading-snug text-[#f2f2f2] sm:px-4 sm:py-3 sm:text-xl"
                    >
                      {renderHighlighted(paragraph, activeInterest)}
                    </blockquote>
                  );
                }
                return (
                  <p
                    key={paragraphIndex}
                    className="text-sm leading-6 text-[#f2f2f2]/90 sm:text-[15px] sm:leading-7"
                  >
                    {renderHighlighted(paragraph, activeInterest)}
                  </p>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Interests: colourful blocks matching the falling puzzle pieces.
          Hover/tap lifts the block and highlights its related words. */}
      <div className="mt-6 border-t border-[#2e2e2e] pt-4">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#999999]">
          Interests
        </p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {ABOUT_ME.interests.map((interest) => {
            const isActive = activeInterest === interest;
            return (
              <li key={interest}>
                <button
                  type="button"
                  aria-pressed={isActive}
                  onPointerEnter={(event) => {
                    // Hover activates for mouse/pen only. Touch compatibility
                    // mouseenter events would otherwise activate the tag and
                    // the tap's click would immediately toggle it back off.
                    if (event.pointerType !== "touch") {
                      setActiveInterest(interest);
                    }
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType !== "touch") {
                      setActiveInterest((current) =>
                        current === interest ? null : current
                      );
                    }
                  }}
                  onPointerDown={(event) => {
                    touchDownRef.current = event.pointerType === "touch";
                  }}
                  onClick={(event) => {
                    // Touch taps and keyboard activation (detail 0) toggle
                    // the block; plain mouse clicks are left to hover.
                    if (event.detail === 0 || touchDownRef.current) {
                      setActiveInterest((current) =>
                        current === interest ? null : interest
                      );
                    }
                  }}
                  style={{
                    backgroundColor: INTEREST_COLORS[interest] ?? "#999999",
                  }}
                  className={`inline-flex min-h-9 items-center rounded-[3px] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#0e0e0e] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2f2f2] ${
                    isActive
                      ? "-translate-y-0.5 outline outline-2 outline-offset-2 outline-[#f2f2f2]"
                      : ""
                  }`}
                >
                  {interest}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}