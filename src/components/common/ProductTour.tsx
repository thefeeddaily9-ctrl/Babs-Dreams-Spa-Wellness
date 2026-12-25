import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';

export interface TourStep {
  id: string;
  /** CSS selector (e.g. `[data-tour="nav-payments"]`). Omit or missing element falls back to centered card. */
  selector?: string;
  title: string;
  description: string;
  tip?: string;
  badge?: string;
}

interface ProductTourProps {
  open: boolean;
  steps: TourStep[];
  tourTitle: string;
  onClose: (completed: boolean) => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const ProductTour: React.FC<ProductTourProps> = ({
  open,
  steps,
  tourTitle,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 720 });

  const currentStep = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  const measureTarget = useCallback(() => {
    if (typeof window === 'undefined') return;
    setViewport({ w: window.innerWidth, h: window.innerHeight });

    if (!open || !currentStep?.selector) {
      setRect(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(currentStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const bounds = el.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) {
      setRect(null);
      return;
    }

    setRect({
      top: bounds.top - PADDING,
      left: bounds.left - PADDING,
      width: bounds.width + PADDING * 2,
      height: bounds.height + PADDING * 2,
    });
  }, [open, currentStep]);

  useLayoutEffect(() => {
    if (!open || !currentStep) return;

    if (currentStep.selector) {
      const el = document.querySelector<HTMLElement>(currentStep.selector);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }

    measureTarget();
    const t1 = window.setTimeout(measureTarget, 180);
    const t2 = window.setTimeout(measureTarget, 420);

    window.addEventListener('resize', measureTarget);
    window.addEventListener('scroll', measureTarget, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, true);
    };
  }, [open, currentStep, measureTarget]);

  const handleNext = useCallback(() => {
    if (isLast) {
      onClose(true);
    } else {
      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
    }
  }, [isLast, onClose, steps.length]);

  const handlePrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(false);
      else if (e.key === 'ArrowRight' || e.key === 'Enter') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, handleNext, handlePrev]);

  if (!open || !currentStep) return null;

  const isMobile = viewport.w < 640;
  const cardWidth = Math.min(360, viewport.w - 32);
  const estimatedCardHeight = 250;

  let cardStyle: React.CSSProperties;
  if (!rect || isMobile) {
    cardStyle = {
      width: cardWidth,
      left: '50%',
      bottom: isMobile ? 'max(16px, env(safe-area-inset-bottom))' : undefined,
      top: isMobile ? undefined : '50%',
      transform: isMobile ? 'translateX(-50%)' : 'translate(-50%, -50%)',
    };
  } else {
    const spaceRight = viewport.w - (rect.left + rect.width);
    const spaceLeft = rect.left;
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;

    if (spaceRight >= cardWidth + 24) {
      cardStyle = {
        width: cardWidth,
        left: rect.left + rect.width + 16,
        top: clamp(rect.top, 16, Math.max(16, viewport.h - estimatedCardHeight - 16)),
      };
    } else if (spaceLeft >= cardWidth + 24) {
      cardStyle = {
        width: cardWidth,
        left: rect.left - cardWidth - 16,
        top: clamp(rect.top, 16, Math.max(16, viewport.h - estimatedCardHeight - 16)),
      };
    } else if (spaceBelow >= estimatedCardHeight + 20) {
      cardStyle = {
        width: cardWidth,
        left: clamp(rect.left, 16, Math.max(16, viewport.w - cardWidth - 16)),
        top: rect.top + rect.height + 14,
      };
    } else if (spaceAbove >= estimatedCardHeight + 20) {
      cardStyle = {
        width: cardWidth,
        left: clamp(rect.left, 16, Math.max(16, viewport.w - cardWidth - 16)),
        top: Math.max(16, rect.top - estimatedCardHeight - 14),
      };
    } else {
      cardStyle = {
        width: cardWidth,
        left: '50%',
        top: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }
  }

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[120]"
        role="dialog"
        aria-modal="true"
        aria-label={tourTitle}
      >
        {/* Dimmed click-catching overlay when no spotlight target is visible */}
        {!rect && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => onClose(false)}
            className="fixed inset-0 bg-[#132318]/65 backdrop-blur-[2px]"
          />
        )}

        {/* Spotlight cutout ring (box-shadow dims everything outside the element) */}
        {rect && (
          <>
            <div
              onClick={() => onClose(false)}
              className="fixed inset-0 bg-transparent"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{
                opacity: 1,
                scale: 1,
                top: Math.max(4, rect.top),
                left: Math.max(4, rect.left),
                width: rect.width,
                height: rect.height,
              }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="fixed rounded-2xl border-2 border-[#D5AA55] pointer-events-none"
              style={{
                boxShadow:
                  '0 0 0 9999px rgba(15, 29, 20, 0.68), 0 0 28px rgba(213, 170, 85, 0.45)',
              }}
            />
          </>
        )}

        {/* Floating Canva-style Walkthrough Card */}
        <motion.div
          key={currentStep.id}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          style={cardStyle}
          className="fixed z-[121] rounded-2xl bg-[#FCFBF7] border border-[#D5AA55]/55 shadow-[0_24px_60px_-16px_rgba(12,26,17,0.55)] overflow-hidden text-start"
        >
          <div className="bg-[#203D2A] text-[#F5F1E7] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#D5AA55]/25 text-[#F7E39B] shrink-0">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#F7E39B] truncate">
                {currentStep.badge || tourTitle}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onClose(false)}
              aria-label="Close tour"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#F5F1E7]/75 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#777B73]">
              <span className="tabular-nums">
                Step {stepIndex + 1} of {steps.length}
              </span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {steps.map((s, idx) => (
                  <span
                    key={s.id}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === stepIndex
                        ? 'w-5 bg-[#315B36]'
                        : idx < stepIndex
                        ? 'w-1.5 bg-[#65A84F]'
                        : 'w-1.5 bg-[#DDD8CC]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-serif text-xl sm:text-2xl font-medium text-[#203D2A] leading-snug">
                {currentStep.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#4C5149] leading-relaxed">
                {currentStep.description}
              </p>
            </div>

            {currentStep.tip && (
              <div className="rounded-xl bg-[#D5AA55]/14 border border-[#D5AA55]/40 px-3 py-2 text-[11px] text-[#5E4514] leading-relaxed">
                <strong className="font-semibold text-[#203D2A]">Tip: </strong>
                {currentStep.tip}
              </div>
            )}

            <div className="pt-2 border-t border-[#E8E5DA] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onClose(false)}
                className="text-xs font-medium text-[#777B73] hover:text-[#203D2A] cursor-pointer px-1.5 py-1"
              >
                Skip tour
              </button>

              <div className="flex items-center gap-2">
                {!isFirst && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DDD8CC] bg-white px-3 py-1.5 text-xs font-semibold text-[#203D2A] hover:bg-[#F5F1E7] cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    Back
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#315B36] hover:bg-[#203D2A] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  {isLast ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Done
                    </>
                  ) : (
                    <>
                      Next
                      <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export const RECEPTION_TOUR_STEPS: TourStep[] = [
  {
    id: 'rec-welcome',
    badge: 'Reception Guide',
    title: "Welcome to Bab's Dreams Reception",
    description:
      'Everything runs on 24/7 room & station availability — no staff assignment needed. Let’s take a quick 30-second tour of your daily tools.',
    tip: 'You can replay this guide anytime from the "Guide" button in the top bar.',
  },
  {
    id: 'rec-overview',
    selector: '[data-tour="nav-/reception"]',
    title: 'Daily Overview & Free Rooms',
    description:
      'Start each shift here to check today’s bookings, pending payments, and how many rooms or stations are free at any 24-hour time.',
  },
  {
    id: 'rec-calendar',
    selector: '[data-tour="nav-/reception/calendar"]',
    title: '24-Hour Calendar & Extending Hours',
    description:
      'See every booking visually across the day or week. Drag a booking to move it, or drag its bottom edge down to expand its hours if a guest wants extra time.',
    tip: 'You can also tap any booking and click +30m, +1h, +2h, or +3h inside its details.',
  },
  {
    id: 'rec-new-booking',
    selector: '[data-tour="nav-/reception/new-booking"]',
    title: 'New Phone Booking & Walk-ins',
    description:
      'When a guest calls or walks in, record their name, phone number, number of people, and service for each person. The system checks live capacity automatically.',
  },
  {
    id: 'rec-checkin',
    selector: '[data-tour="nav-/reception/bookings"]',
    title: 'Search Bookings & Reschedule Fast',
    description:
      'Find any guest by phone number, name, or booking reference. Sort by date, confirm arrivals, or reschedule to the next free slot in seconds.',
  },
  {
    id: 'rec-payments',
    selector: '[data-tour="nav-/reception/payments"]',
    title: 'One-Click Bank Confirmation',
    description:
      'Once you see the guest’s transfer SMS from your bank or Telebirr, tap "Confirm Booking". The system checks free rooms, confirms the slot, and records the receipt automatically.',
    tip: 'Open Payments to launch a quick step-by-step Payments Tour anytime.',
  },
];

export const ADMIN_TOUR_STEPS: TourStep[] = [
  {
    id: 'adm-welcome',
    badge: 'Super Admin Guide',
    title: "Welcome to Bab's Dreams Command Center",
    description:
      'A simpler, faster workspace to manage bookings, VIP guests, prices, bank details, and verified payments — all in one place.',
    tip: 'Replay this tour anytime by clicking "Guide" in the top bar.',
  },
  {
    id: 'adm-overview',
    selector: '[data-tour="nav-/admin"]',
    title: 'Daily Overview',
    description:
      'See today’s bookings, verified ETB revenue, and free room capacity at a glance.',
  },
  {
    id: 'adm-vip',
    selector: '[data-tour="nav-/admin/vip"]',
    title: 'VIP Memberships & Discounts',
    description:
      'Reward frequent guests with Silver, Gold, or Platinum VIP tiers. Set automatic visit thresholds, exclusive discount rates, and priority booking privileges.',
    tip: 'Discounts apply automatically when reception books a VIP guest.',
  },
  {
    id: 'adm-business',
    selector: '[data-tour="nav-/admin/business"]',
    title: 'WhatsApp, Phone & Hours',
    description:
      'Keep your official phone number, WhatsApp link, email, and 24/7 opening hours updated across the whole website.',
  },
  {
    id: 'adm-payments',
    selector: '[data-tour="nav-/admin/payment-instructions"]',
    title: 'Bank & Telebirr Accounts',
    description:
      'Manage the bank accounts guests transfer to so reception can copy payment details in one tap.',
  },
  {
    id: 'adm-ledger',
    selector: '[data-tour="nav-/admin/ledger"]',
    title: 'Financial Ledger',
    description:
      'Every confirmed booking payment is saved permanently in exact ETB. Mistakes are corrected safely with documented reversals.',
  },
  {
    id: 'adm-services',
    selector: '[data-tour="nav-/admin/services"]',
    title: 'Services & Room Capacities',
    description:
      'Update prices, durations, and how many rooms or stations each service has (standard and VIP suites stay separate).',
  },
];

export const PAYMENTS_TOUR_STEPS: TourStep[] = [
  {
    id: 'pay-workflow',
    selector: '[data-tour="payments-workflow"]',
    badge: 'How It Works',
    title: '3 Simple Steps — No Screenshots Needed',
    description:
      '1) Guest calls & receptionist creates the booking → 2) Guest transfers & you check the real SMS from your bank/Telebirr → 3) Tap "Confirm Booking" once.',
    tip: 'Clicking Confirm Booking automatically checks room space, marks the booking Confirmed, and posts the receipt.',
  },
  {
    id: 'pay-proofs-tab',
    selector: '[data-tour="payments-tab-proofs"]',
    title: 'Waiting for Bank SMS',
    description:
      'Every unpaid booking sits here in one clean list. As soon as your phone receives the bank SMS, pick the bank channel (optional) and click "Confirm Booking".',
  },
  {
    id: 'pay-ledger-tab',
    selector: '[data-tour="payments-tab-ledger"]',
    title: 'Confirmed Receipts (Read-Only)',
    description:
      'Every confirmed payment is saved permanently in exact ETB. Nobody can accidentally delete a receipt — if you ever need a correction, ask Super Admin for a reversal.',
  },
  {
    id: 'pay-record-tab',
    selector: '[data-tour="payments-tab-record"]',
    title: 'Partial Deposit or Walk-In Cash?',
    description:
      'Need to record a partial deposit or extra cash payment separately? Tap "+ Partial / Cash" anytime to enter a custom ETB amount.',
  },
];

export function hasSeenTour(storageKey: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(storageKey) === '1';
  } catch {
    return true;
  }
}

export function markTourSeen(storageKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, '1');
  } catch {
    // ignore storage errors
  }
}
