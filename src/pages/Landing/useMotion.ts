import { useEffect, type RefObject } from "react";

/**
 * Starts the motion of every [data-move] part when it comes into view. Only
 * parts below the first screen wait for it, so without JavaScript, for search
 * engines and for people who prefer no motion everything is simply there.
 */
export function useMotion(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!root.current || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        (target as HTMLElement).dataset.move = "go";
      }
    }, { threshold: 0.2, rootMargin: "0px 0px -8% 0px" });
    const parts = [...root.current.querySelectorAll<HTMLElement>("[data-move]")]
      .filter((part) => part.getBoundingClientRect().top > window.innerHeight * 0.9);
    for (const part of parts) {
      part.dataset.move = "wait";
      observer.observe(part);
    }
    return () => {
      observer.disconnect();
      for (const part of parts) part.dataset.move = "";
    };
  }, [root]);
}
