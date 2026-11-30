import React, { Suspense, lazy, useRef, useState } from "react";
import codingCat from "../Sources/Animations/coding-cat.json";

// Oynatıcı ayrı dosyada yüklenir; blob ve daireler beklemeden görünür
const Lottie = lazy(() => import("lottie-react"));

// Süzülen daireler: konum, boyut, renk ve animasyon gecikmesi
const circles = [
  { className: "w-6 h-6 top-[8%] right-[14%] bg-brand-slate", delay: "0s" },
  { className: "w-3 h-3 top-[22%] right-[6%] bg-brand", delay: "1s" },
  { className: "w-10 h-10 bottom-[6%] left-[4%] bg-brand-charcoal", delay: "0.5s" },
  { className: "w-4 h-4 top-[12%] left-[10%] bg-brand", delay: "1.5s" },
  { className: "w-8 h-8 bottom-[14%] right-[2%] bg-brand-slate", delay: "2s" },
];

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const HeroArt = () => {
  const lottieRef = useRef();
  const [reducedMotion] = useState(prefersReducedMotion);

  return (
    <div className="relative w-full aspect-[5/4]" aria-hidden="true">
      {/* Arka plan blob'u */}
      <svg
        className="absolute inset-0 w-full h-full text-brand-mist dark:text-brand/20 duration-1000"
        viewBox="0 0 200 200"
        preserveAspectRatio="none"
      >
        <path
          fill="currentColor"
          transform="translate(100 100)"
          d="M43.1,-58.5C55.4,-49.6,64.6,-36.6,69.3,-21.9C74,-7.2,74.2,9.2,68.6,23.1C63,37,51.6,48.4,38.3,56.9C25,65.4,9.8,71,-6.6,73.3C-23,75.6,-40.6,74.6,-52.4,65.6C-64.2,56.6,-70.2,39.6,-72.3,23C-74.4,6.4,-72.6,-9.8,-65.9,-23.1C-59.2,-36.4,-47.6,-46.8,-34.8,-55.6C-22,-64.4,-11,-71.6,2.3,-74.8C15.6,-78,30.8,-67.4,43.1,-58.5Z"
        />
      </svg>

      {circles.map((circle, index) => (
        <span
          key={index}
          className={`absolute rounded-full motion-safe:animate-floating ${circle.className}`}
          style={{ animationDelay: circle.delay }}
        />
      ))}

      <Suspense fallback={null}>
        <Lottie
          lottieRef={lottieRef}
          animationData={codingCat}
          loop
          autoplay={!reducedMotion}
          onDOMLoaded={() => lottieRef.current?.setSpeed(0.7)}
          className="absolute inset-x-[4%] top-[12%]"
        />
      </Suspense>
    </div>
  );
};

export default HeroArt;
