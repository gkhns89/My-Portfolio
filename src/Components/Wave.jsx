// Bölüm geçişi için yumuşak dalga. Rengi currentColor'dan alır (text-* ile verilir);
// flip: ters çevrilmiş hali (alttaki bölüme doğru açılır — Footer'ın üstü).
const Wave = ({ flip = false, className = "" }) => (
  <svg
    viewBox="0 0 1440 90"
    preserveAspectRatio="none"
    aria-hidden="true"
    focusable="false"
    className={`block h-10 w-full transition-colors duration-1000 sm:h-14 lg:h-20 ${flip ? "rotate-180" : ""} ${className}`}
  >
    <path
      fill="currentColor"
      d="M0,0H1440V38C1320,62 1180,82 1010,72C840,62 700,26 520,26C340,26 180,60 0,52Z"
    />
  </svg>
);

export default Wave;
