"use client";
import { Children, useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon } from "@heroicons/react/24/solid";
import { useT } from "../lib/i18n/client";

/** How long one set of cards stays before the next slides in. */
const EVERY = 6000;
/** Past this many screenfuls, a count is clearer than a dot each. */
const MOST_DOTS = 8;

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Cards in one row that slides a screenful at a time: three on a wide screen, two on a tablet, one on a
 * phone. It moves on by itself and starts over after the last. It waits while the pointer or the keyboard
 * is on it, while a finger holds it and while it is out of sight, and the visitor can stop it for good.
 * Someone who asks their device for less motion gets it standing still.
 */
export default function EventSlider({ label, children }) {
  const t = useT();
  const track = useRef(null);
  const [view, setView] = useState({ pages: 1, page: 0 });
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [held, setHeld] = useState(false);
  const [moved, setMoved] = useState(0); // any scrolling starts the wait again

  /** The width of one screenful, the gap after it included. */
  const step = () => track.current.clientWidth + (parseFloat(getComputedStyle(track.current).columnGap) || 0);

  function measure() {
    const row = track.current;
    if (!row?.firstElementChild) return;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const each = Math.max(1, Math.round(step() / (row.firstElementChild.offsetWidth + gap)));
    const pages = Math.ceil(row.children.length / each);
    // The last screenful may be a short one, so the end of the row is the last page.
    const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
    const page = pages === 1 ? 0 : end ? pages - 1 : Math.min(pages - 1, Math.round(row.scrollLeft / step()));
    setView((was) => (was.pages === pages && was.page === page ? was : { pages, page }));
  }

  /** Slides to a page, going round at either end. */
  const go = (page) => track.current.scrollTo({ left: ((page + view.pages) % view.pages) * step(), behavior: reduced() ? "auto" : "smooth" });

  useEffect(() => {
    setPlaying(!reduced());
    const size = new ResizeObserver(measure);
    size.observe(track.current);
    const sight = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.4 });
    sight.observe(track.current);
    return () => {
      size.disconnect();
      sight.disconnect();
    };
  }, []);
  useEffect(measure, [Children.count(children)]);

  const many = view.pages > 1;
  const running = many && playing && seen && !hover && !focus && !held;

  useEffect(() => {
    if (!running) return;
    // A tab in the background keeps its place.
    const timer = setTimeout(() => (document.hidden ? setMoved((n) => n + 1) : go(view.page + 1)), EVERY);
    return () => clearTimeout(timer);
  }, [running, view.page, view.pages, moved]);

  const arrow = "slider-arrow absolute z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-surface text-brand ring-1 ring-brand/20 shadow-lg hover:bg-brand hover:text-white transition-colors cursor-pointer";

  return (
    <div
      role="region"
      aria-roledescription={t("carousel")}
      aria-label={label}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => setHover(false)}
      // Only the keyboard's focus holds it: a clicked arrow keeps focus after the pointer has left.
      onFocus={(e) => e.target.matches(":focus-visible") && setFocus(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocus(false)}
    >
      <div className="slider relative">
        <div
          ref={track}
          className="slider-track"
          onScroll={() => { measure(); setMoved((n) => n + 1); }}
          onTouchStart={() => setHeld(true)}
          onTouchEnd={() => setHeld(false)}
          onTouchCancel={() => setHeld(false)}
        >
          {Children.map(children, (child) => <div className="slider-item">{child}</div>)}
        </div>
        {many && (
          <>
            <button type="button" className={`${arrow} -left-3 lg:-left-5 xl:-left-14`} aria-label={t("Previous events")} onClick={() => go(view.page - 1)}>
              <ChevronLeftIcon className="size-5" aria-hidden="true" />
            </button>
            <button type="button" className={`${arrow} -right-3 lg:-right-5 xl:-right-14`} aria-label={t("Next events")} onClick={() => go(view.page + 1)}>
              <ChevronRightIcon className="size-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {many && (
        <div className="relative mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          {view.pages > MOST_DOTS ? (
            <span className="text-sm text-ink-soft tabular-nums">{t("{page} of {pages}", { page: view.page + 1, pages: view.pages })}</span>
          ) : (
            <div className="flex items-center justify-center">
              {Array.from({ length: view.pages }, (_, i) => (
                <button key={i} type="button" className="group p-1.5 cursor-pointer" aria-label={t("Page {page} of {pages}", { page: i + 1, pages: view.pages })} aria-current={i === view.page ? "true" : undefined} onClick={() => go(i)}>
                  <span className={`block h-2 rounded-full transition-all ${i === view.page ? "w-6 bg-brand" : "w-2 bg-brand/25 group-hover:bg-brand/50"}`} />
                </button>
              ))}
            </div>
          )}
          <button type="button" className="rounded-full p-1.5 text-brand hover:bg-brand-soft cursor-pointer" aria-label={playing ? t("Stop the events sliding") : t("Let the events slide")} title={playing ? t("Pause") : t("Play")} onClick={() => setPlaying(!playing)}>
            {playing ? <PauseIcon className="size-4" aria-hidden="true" /> : <PlayIcon className="size-4" aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  );
}
