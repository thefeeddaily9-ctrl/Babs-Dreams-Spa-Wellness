import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, X } from 'lucide-react';
import { triggerHaptic } from '@/src/utils/haptics';

/**
 * AURA Spa & Wellness — Phase 1.03 Reusable Glass UI System
 * Calibrated for grass green (#65A84F), botanical green (#315B36),
 * dark green (#203D2A), warm golden LED (#D5AA55), natural wood (#A8794F),
 * and warm ivory (#F5F1E7). Tables, forms, and financial numbers use
 * crisp near-solid readable surfaces while navigation, drawers, overlays,
 * and floating chrome carry controlled frosted translucency.
 */

export type GlassTone = 'light' | 'strong' | 'subtle' | 'solid' | 'forest' | 'island';

const TONE_CLASS: Record<GlassTone, string> = {
  light: 'glass-light',
  strong: 'glass-light-strong',
  subtle: 'glass-surface-subtle',
  solid:
    'bg-white/95 border border-[#E8E5DA] shadow-[0_8px_28px_-18px_rgba(32,61,42,0.14)]',
  forest: 'glass-forest text-[#F5F1E7]',
  island: 'glass-island',
};

export interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: GlassTone;
  accentLine?: boolean;
  as?: 'div' | 'section' | 'article' | 'aside';
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  tone = 'light',
  accentLine = false,
  as: Tag = 'div',
  className = '',
  children,
  ...props
}) => (
  <Tag className={`relative rounded-2xl ${TONE_CLASS[tone]} ${className}`} {...props}>
    {accentLine && (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-[1.5px] led-glow-line opacity-80"
      />
    )}
    {children}
  </Tag>
);

export const GlassNavigation: React.FC<React.HTMLAttributes<HTMLElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <nav className={`glass-light-strong rounded-2xl px-2 py-1.5 ${className}`} {...props}>
    {children}
  </nav>
);

export const GlassSidebar: React.FC<React.HTMLAttributes<HTMLElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <aside
    className={`hidden lg:flex lg:flex-col w-64 shrink-0 sticky top-0 h-screen glass-light border-e border-[#E8E5DA]/90 px-4 py-5 z-20 text-start ${className}`}
    {...props}
  >
    {children}
  </aside>
);

export const GlassTopbar: React.FC<React.HTMLAttributes<HTMLElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <header
    className={`sticky top-0 z-30 glass-light-strong border-b border-[#E8E5DA]/85 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 ${className}`}
    {...props}
  >
    {children}
  </header>
);

export const GlassFloatingIsland: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <div className={`glass-island rounded-full px-3 py-2 ${className}`} {...props}>
    {children}
  </div>
);

export const GlassFilterPanel: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => (
  <div
    className={`bg-white/92 backdrop-blur-md border border-[#E8E5DA] rounded-2xl p-4 shadow-[0_8px_24px_-18px_rgba(32,61,42,0.12)] ${className}`}
    {...props}
  >
    {children}
  </div>
);

export const GlassSegmentIndicator: React.FC<{
  active: boolean;
  layoutId: string;
  className?: string;
}> = ({ active, layoutId, className = '' }) =>
  active ? (
    <motion.span
      layoutId={layoutId}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      className={`absolute inset-0 rounded-xl bg-[#65A84F] shadow-[0_8px_18px_-10px_rgba(49,91,54,0.55)] ${className}`}
      aria-hidden="true"
    />
  ) : null;

export interface GlassPopoverProps {
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: 'start' | 'end';
  widthClassName?: string;
  ariaLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const GlassPopover: React.FC<GlassPopoverProps> = ({
  trigger,
  children,
  align = 'end',
  widthClassName = 'w-72',
  ariaLabel,
  open: controlledOpen,
  onOpenChange,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <div
        onClick={() => {
          triggerHaptic('selection');
          setOpen(!open);
        }}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={ariaLabel}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen(!open);
          }
        }}
        className="inline-flex items-center cursor-pointer"
      >
        {trigger}
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute top-full mt-2 z-50 ${
              align === 'end' ? 'end-0' : 'start-0'
            } ${widthClassName} max-w-[calc(100vw-2rem)] glass-light-strong rounded-2xl p-3 text-start`}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export interface GlassDropdownItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  danger?: boolean;
}

export const GlassDropdown: React.FC<{
  trigger: React.ReactNode;
  items: GlassDropdownItem[];
  header?: React.ReactNode;
  align?: 'start' | 'end';
  ariaLabel?: string;
}> = ({ trigger, items, header, align = 'end', ariaLabel }) => {
  const [open, setOpen] = useState(false);
  return (
    <GlassPopover
      trigger={trigger}
      align={align}
      widthClassName="w-60"
      ariaLabel={ariaLabel}
      open={open}
      onOpenChange={setOpen}
    >
      {header && <div className="px-2.5 pb-2.5 mb-1.5 border-b border-[#E8E5DA]">{header}</div>}
      <div className="flex flex-col gap-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setOpen(false);
                item.onClick();
              }}
              className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-start transition-colors cursor-pointer ${
                item.danger
                  ? 'text-[#991B1B] hover:bg-[#991B1B]/10'
                  : 'text-[#292E29] hover:bg-[#65A84F]/10 hover:text-[#203D2A]'
              }`}
            >
              {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </GlassPopover>
  );
};

export const GlassProfileMenu: React.FC<{
  avatar: React.ReactNode;
  name: string;
  roleLabel: string;
  email?: string;
  items: GlassDropdownItem[];
  ariaLabel: string;
}> = ({ avatar, name, roleLabel, email, items, ariaLabel }) => (
  <GlassDropdown
    ariaLabel={ariaLabel}
    align="end"
    trigger={
      <span className="inline-flex items-center gap-2 rounded-full p-0.5 pe-1 sm:pe-2 hover:bg-[#65A84F]/10 transition-colors">
        {avatar}
        <span className="hidden xl:block text-start max-w-[120px]">
          <span className="block text-[11px] font-semibold text-[#203D2A] truncate leading-tight">
            {name}
          </span>
          <span className="block text-[10px] text-[#777B73] truncate leading-tight">
            {roleLabel}
          </span>
        </span>
      </span>
    }
    header={
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#203D2A] truncate">{name}</p>
        <p className="text-[11px] text-[#777B73] truncate">{roleLabel}</p>
        {email && <p className="mt-0.5 text-[10px] text-[#777B73] truncate ltr-isolate">{email}</p>}
      </div>
    }
    items={items}
  />
);

export interface NotificationItem {
  id: string;
  title: string;
  description?: string;
  tone?: 'info' | 'warning' | 'success';
  onClick?: () => void;
}

export const GlassNotificationPanel: React.FC<{
  title: string;
  emptyText: string;
  items: NotificationItem[];
  ariaLabel: string;
}> = ({ title, emptyText, items, ariaLabel }) => {
  const [open, setOpen] = useState(false);
  return (
    <GlassPopover
      open={open}
      onOpenChange={setOpen}
      ariaLabel={ariaLabel}
      align="end"
      widthClassName="w-80"
      trigger={
        <span className="relative inline-flex items-center justify-center h-9 w-9 rounded-xl text-[#203D2A] hover:bg-[#65A84F]/10 transition-colors">
          <Bell className="h-4 w-4" />
          {items.length > 0 && (
            <span className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-[#D5AA55] ring-2 ring-white" />
          )}
        </span>
      }
    >
      <div className="flex items-center justify-between px-2 pb-2 mb-2 border-b border-[#E8E5DA]">
        <span className="text-xs font-semibold text-[#203D2A]">{title}</span>
        {items.length > 0 && (
          <span className="font-mono text-[10px] text-[#777B73] tabular-nums">{items.length}</span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="px-2 py-4 text-xs text-[#777B73] text-center">{emptyText}</p>
      ) : (
        <div className="space-y-1 max-h-72 overflow-y-auto aura-scrollbar">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setOpen(false);
                n.onClick?.();
              }}
              className="w-full text-start rounded-xl px-2.5 py-2 hover:bg-[#65A84F]/8 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#203D2A]">{n.title}</p>
              {n.description && (
                <p className="mt-0.5 text-[11px] text-[#777B73] leading-snug">{n.description}</p>
              )}
            </button>
          ))}
        </div>
      )}
    </GlassPopover>
  );
};

export interface GlassMetricCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone?: 'default' | 'positive' | 'warning' | 'neutral';
  onClick?: () => void;
  className?: string;
}

export const GlassMetricCard: React.FC<GlassMetricCardProps> = ({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  onClick,
  className = '',
}) => {
  const iconTone = {
    default: 'bg-[#65A84F]/12 text-[#315B36]',
    positive: 'bg-[#65A84F]/16 text-[#203D2A]',
    warning: 'bg-[#D5AA55]/20 text-[#6B4F19]',
    neutral: 'bg-[#E8E5DA]/80 text-[#777B73]',
  }[tone];

  const interactive = Boolean(onClick);
  const Tag = interactive ? 'button' : 'div';

  return (
    <Tag
      {...(interactive
        ? {
            type: 'button' as const,
            onClick: () => {
              triggerHaptic('selection');
              onClick?.();
            },
          }
        : {})}
      className={`group bg-white/94 backdrop-blur-md border border-[#E8E5DA] rounded-2xl p-4 sm:p-5 flex flex-col justify-between text-start transition-all ${
        interactive
          ? 'hover:border-[#65A84F]/60 hover:shadow-[0_12px_28px_-16px_rgba(32,61,42,0.2)] cursor-pointer tactile-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5AA55]'
          : 'shadow-[0_6px_20px_-16px_rgba(32,61,42,0.12)]'
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <span className="text-[11px] font-medium text-[#777B73] leading-snug">{label}</span>
        {Icon && (
          <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </span>
        )}
      </div>
      <span className="mt-3 font-serif text-2xl sm:text-3xl font-medium text-[#203D2A] tabular-nums leading-none ltr-isolate">
        {value}
      </span>
      {hint && <span className="mt-2 text-[11px] text-[#777B73] leading-snug">{hint}</span>}
    </Tag>
  );
};

export const GlassModal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
  closeLabel?: string;
}> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
  closeLabel = 'Close',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#203D2A]/45 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`relative z-10 w-full ${maxWidth} max-h-[90vh] flex flex-col bg-white/96 backdrop-blur-xl border border-[#E8E5DA] shadow-[0_28px_64px_-22px_rgba(32,61,42,0.34)] rounded-2xl text-start`}
          >
            <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-[#E8E5DA] shrink-0">
              <div className="min-w-0">
                <h2 className="font-serif text-2xl font-medium text-[#203D2A] leading-tight">
                  {title}
                </h2>
                {subtitle && <p className="mt-1 text-xs text-[#777B73]">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onClose();
                }}
                aria-label={closeLabel}
                className="rounded-xl p-1.5 text-[#777B73] hover:bg-[#65A84F]/12 hover:text-[#203D2A] transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 sm:px-6 py-5 overflow-y-auto aura-scrollbar flex-1 min-h-0">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
