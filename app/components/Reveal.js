"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Lets its content rise into place when it is first seen. What is on screen at load animates
 * straight from the stylesheet; only content further down is held back until it is scrolled to.
 */
export default function Reveal({ children, className = "", delay = 0 }) {
  const ref = useRef(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    setWaiting(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setWaiting(false);
      observer.disconnect();
    }, { rootMargin: "0px 0px -10% 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`rise ${waiting ? "rise-waiting" : ""} ${className}`} style={{ "--delay": `${delay}ms` }}>
      {children}
    </div>
  );
}
