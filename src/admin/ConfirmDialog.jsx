// Panelin ortak onay penceresi: window.confirm yerine.
//
//   const confirm = useConfirm();
//   if (!(await confirm({ title: "Silinsin mi?", message: "…", confirmLabel: "Sil", tone: "danger" }))) return;
//
// - Esc ve arka plana tıklama = Vazgeç; Tab pencere içinde döner; kapanınca odak eski yerine döner.
// - tone "danger": kırmızı onay düğmesi ve odak güvenli seçenekte (Vazgeç) başlar.
import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const ConfirmContext = createContext(null);

const TONES = {
  danger: {
    icon: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
    button: "bg-red-700 text-white hover:bg-red-800 focus-visible:outline-red-700",
  },
  default: {
    icon: "bg-brand-mist text-brand-deep dark:bg-brand-panel dark:text-brand-sky",
    button: "bg-brand-deep text-white hover:bg-brand-ink focus-visible:outline-brand-deep",
  },
};

function WarningIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  );
}

function QuestionIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" />
    </svg>
  );
}

function Dialog({ title, message, confirmLabel = "Onayla", cancelLabel = "Vazgeç", tone = "default", onClose }) {
  const titleId = useId();
  const messageId = useId();
  const panelRef = useRef(null);
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);
  const styles = TONES[tone] ?? TONES.default;

  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // arka plan kaymasın
    (tone === "danger" ? cancelRef : confirmRef).current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [tone]);

  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose(false);
    } else if (event.key === "Tab") {
      // Odak pencerede kalsın
      const focusables = panelRef.current.querySelectorAll("button");
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-[2px] motion-safe:animate-overlay-in sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose(false);
      }}
      onKeyDown={onKeyDown}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
        className="w-full max-w-md rounded-xl border border-brand-slate/30 bg-white p-6 text-[#1F2937] shadow-xl motion-safe:animate-dialog-in dark:bg-brand-abyss dark:text-[#e5e7eb]"
      >
        <div className="flex gap-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${styles.icon}`}>
            {tone === "danger" ? <WarningIcon /> : <QuestionIcon />}
          </span>
          <div className="min-w-0 pt-1.5">
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            {message && (
              <p id={messageId} className="mt-2 text-sm text-brand-charcoal dark:text-brand-slate">
                {message}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => onClose(false)}
            className="rounded-md border border-brand-slate/60 px-4 py-2 text-sm text-brand-deep hover:bg-brand-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-deep dark:text-brand-sky dark:hover:bg-brand-panel"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onClose(true)}
            className={`rounded-md px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${styles.button}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null); // { options, resolve }
  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setRequest({ options: typeof options === "string" ? { title: options } : options, resolve });
      }),
    []
  );
  const close = (result) => {
    request?.resolve(result);
    setRequest(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <Dialog {...request.options} onClose={close} />}
    </ConfirmContext.Provider>
  );
}

/** Onay penceresini açan fonksiyonu döndürür: (options) => Promise<boolean> */
export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm, ConfirmProvider içinde kullanılmalı.");
  return confirm;
}
