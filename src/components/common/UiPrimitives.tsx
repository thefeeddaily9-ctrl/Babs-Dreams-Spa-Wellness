import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AuraButton } from './GlassMotion';
import { useAura } from '@/src/app/providers/AuraProvider';
import { triggerHaptic } from '@/src/utils/haptics';

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  breadcrumb?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, breadcrumb, action }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-[#E8E5DA] text-start">
    <div className="min-w-0">
      {breadcrumb && (
        <p className="text-xs font-medium text-[#777B73] mb-1.5 tracking-wide">{breadcrumb}</p>
      )}
      <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#203D2A] tracking-tight leading-tight">
        {title}
      </h1>
      {subtitle && <p className="mt-1.5 text-sm text-[#777B73] max-w-2xl">{subtitle}</p>}
    </div>
    {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
  </div>
);

export const SummaryCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
}> = ({ label, value, hint, className = '' }) => (
  <div className={`glass-light rounded-2xl p-5 flex flex-col justify-between text-start ${className}`}>
    <span className="text-xs font-medium text-[#777B73] tracking-wide">{label}</span>
    <span className="mt-2 num-display text-2xl sm:text-[1.75rem] font-semibold text-[#203D2A] leading-none ltr-isolate">
      {value}
    </span>
    {hint && <span className="mt-2 text-[11px] text-[#777B73]">{hint}</span>}
  </div>
);

export const SampleDataNotice: React.FC<{ text?: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const { t } = useTranslation();
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl bg-[#D5AA55]/14 border border-[#D5AA55]/40 px-4 py-2.5 text-xs text-[#6B4F19] text-start ${className}`}
    >
      <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#A8794F]" />
      <span className="leading-relaxed">{text ?? t('common.sampleNotice')}</span>
    </div>
  );
};

export const FormField: React.FC<{
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ label, error, hint, required, children, className = '' }) => (
  <div className={`flex flex-col gap-1.5 text-start ${className}`}>
    <label className="text-xs font-medium text-[#292E29]">
      {label}
      {required && <span className="text-[#991B1B] ms-1">*</span>}
    </label>
    {children}
    {hint && !error && <p className="text-[11px] text-[#777B73]">{hint}</p>}
    {error && <p className="text-[11px] text-[#991B1B] font-medium">{error}</p>}
  </div>
);

export const inputClassName =
  'w-full rounded-xl bg-white/88 backdrop-blur-md border border-[#E8E5DA] px-3.5 py-2.5 text-sm text-[#292E29] text-start placeholder:text-[#777B73]/70 transition-colors focus:outline-none focus:border-[#65A84F] focus:ring-2 focus:ring-[#65A84F]/15';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="glass-surface-subtle rounded-2xl p-10 text-center flex flex-col items-center justify-center">
    <p className="font-serif text-2xl text-[#203D2A]">{title}</p>
    <p className="mt-2 text-sm text-[#777B73] max-w-md">{description}</p>
    {actionLabel && onAction && (
      <AuraButton variant="secondary" size="sm" onClick={onAction} className="mt-5">
        {actionLabel}
      </AuraButton>
    )}
  </div>
);

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="space-y-3" aria-label="Loading preview">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-14 rounded-xl bg-[#E8E5DA]/60 animate-pulse" />
    ))}
  </div>
);

export const ProfileAvatar: React.FC<{ name: string; size?: 'sm' | 'md' | 'lg' }> = ({
  name,
  size = 'md',
}) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');

  const dims =
    size === 'lg' ? 'h-12 w-12 text-sm' : size === 'sm' ? 'h-7 w-7 text-[11px]' : 'h-9 w-9 text-xs';

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full bg-[#315B36] text-[#F5F1E7] font-medium shrink-0 select-none ${dims}`}
      aria-hidden="true"
    >
      {initials || 'AU'}
    </div>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) => (
  <AnimatePresence>
    {open && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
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
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className={`relative z-10 w-full ${maxWidth} max-h-[88vh] overflow-y-auto glass-light-strong rounded-2xl p-6 aura-scrollbar text-start`}
        >
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E8E5DA]">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#203D2A]">{title}</h2>
              {subtitle && <p className="mt-1 text-xs text-[#777B73]">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onClose();
              }}
              aria-label="Close dialog"
              className="rounded-lg p-1.5 text-[#777B73] hover:bg-[#65A84F]/12 hover:text-[#203D2A] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="pt-5">{children}</div>
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
}> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
}) => {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#292E29] leading-relaxed">{description}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <AuraButton variant="secondary" size="sm" onClick={onClose}>
          {cancelLabel ?? t('common.cancel')}
        </AuraButton>
        <AuraButton
          variant={tone === 'danger' ? 'danger' : 'primary'}
          size="sm"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel ?? t('common.confirm')}
        </AuraButton>
      </div>
    </Modal>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useAura();
  return (
    <div
      className="fixed bottom-28 lg:bottom-6 end-4 z-[60] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto glass-light-strong rounded-2xl p-4 flex items-start gap-3 text-start"
          >
            {toast.tone === 'success' && <CheckCircle2 className="h-4 w-4 text-[#65A84F] shrink-0 mt-0.5" />}
            {toast.tone === 'warning' && <AlertCircle className="h-4 w-4 text-[#A8794F] shrink-0 mt-0.5" />}
            {toast.tone === 'error' && <AlertCircle className="h-4 w-4 text-[#991B1B] shrink-0 mt-0.5" />}
            {toast.tone === 'neutral' && <Info className="h-4 w-4 text-[#315B36] shrink-0 mt-0.5" />}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#203D2A]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-[11px] text-[#777B73] leading-snug">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#777B73] hover:text-[#292E29] p-0.5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
