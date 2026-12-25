import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Landmark,
  MessageSquareText,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import { useAuth } from '@/src/hooks/useAuth';
import { AuraButton } from '@/src/components/common/GlassMotion';
import {
  FormField,
  PageHeader,
  SampleDataNotice,
  inputClassName,
} from '@/src/components/common/UiPrimitives';
import {
  DEFAULT_MESSAGE_TEMPLATES,
  buildWhatsAppClickToChatUrl,
  isRealConfiguredEmail,
  isRealConfiguredPhone,
  isRealConfiguredTelegram,
} from '@/src/services/business/businessConfig';
import type {
  AppLocale,
  BusinessProfile,
  MessageTemplateKey,
  PaymentMethodConfig,
  PaymentProofStatus,
} from '@/src/types';

const TEMPLATE_KEYS: MessageTemplateKey[] = [
  'booking_details',
  'payment_instructions',
  'proof_received',
  'booking_confirmed',
  'reminder',
  'reschedule_updated',
];

const TEMPLATE_LABELS: Record<MessageTemplateKey, string> = {
  booking_details: 'Booking Details',
  payment_instructions: 'Payment Instructions',
  proof_received: 'Payment Proof Received',
  booking_confirmed: 'Booking Confirmed',
  reminder: 'Appointment Reminder',
  reschedule_updated: 'Reschedule Confirmation',
};

const LOCALES: Array<{ code: AppLocale; label: string; dir?: 'rtl' | 'ltr' }> = [
  { code: 'en', label: 'English (EN)', dir: 'ltr' },
  { code: 'am', label: 'አማርኛ (AM)', dir: 'ltr' },
  { code: 'fr', label: 'Français (FR)', dir: 'ltr' },
  { code: 'ar', label: 'العربية (AR)', dir: 'rtl' },
];

export const AdminBusinessConfigPage: React.FC = () => {
  const { businessProfile, updateBusinessProfile } = useAura();
  const { t } = useTranslation();
  const [draft, setDraft] = useState<BusinessProfile>(businessProfile);

  const phoneOk = isRealConfiguredPhone(draft.phoneNumber);
  const waOk = isRealConfiguredPhone(draft.whatsappNumber);
  const tgOk = isRealConfiguredTelegram(draft.telegramHandle);
  const emailOk = isRealConfiguredEmail(draft.email);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessProfile({
      ...draft,
      phoneNumberConfigured: phoneOk,
      whatsappConfigured: waOk,
      telegramConfigured: tgOk,
      emailConfigured: emailOk,
    });
  };

  const StatusBadge = ({ configured }: { configured: boolean }) => (
    <span
      className={`ms-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
        configured
          ? 'bg-[#65A84F]/18 text-[#203D2A]'
          : 'bg-[#D5AA55]/20 text-[#6B4F19]'
      }`}
    >
      {configured ? 'Configured (Live link enabled)' : 'Placeholder (Link hidden publicly)'}
    </span>
  );

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl text-start">
      <PageHeader
        title={t('babs.navBusinessContact', 'Business & Contact')}
        subtitle="Configure official Bab's Dreams contact channels, opening hours (24H), and booking policies. Placeholder entries never appear as broken public links."
        action={
          <AuraButton type="submit" variant="primary" size="sm">
            <Save className="h-3.5 w-3.5" /> {t('common.save', 'Save')}
          </AuraButton>
        }
      />

      <SampleDataNotice text="Saved locally in preview mode. Do not enter placeholder or fake phone numbers — leave unconfirmed fields marked clearly until the official business number is ready." />

      <div className="glass-light rounded-2xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Business Name" required>
            <input
              value={draft.businessName}
              onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Timezone (Locked)">
            <input value={draft.timezone} disabled className={`${inputClassName} opacity-70 font-mono`} />
          </FormField>
        </div>

        <FormField label="Tagline">
          <input
            value={draft.tagline}
            onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
            className={inputClassName}
          />
        </FormField>

        <div className="pt-3 border-t border-[#E8E5DA] space-y-4">
          <FormField
            label="Reception Phone Number (Local Calling Line)"
            hint={phoneOk ? 'Configured — every "Call to Book" button dials this local line (tel:).' : 'Placeholder — public tel: link hidden until configured.'}
          >
            <input
              dir="ltr"
              value={draft.phoneNumber}
              onChange={(e) => setDraft({ ...draft, phoneNumber: e.target.value })}
              placeholder="+251911000000"
              className={`${inputClassName} font-mono`}
            />
          </FormField>

          <FormField
            label="WhatsApp Number (Messaging Only)"
            hint={
              waOk
                ? 'Configured — every "Message Us" and WhatsApp button opens this WhatsApp chat.'
                : 'Placeholder — enter your real WhatsApp number (e.g. +251 9X XXX XXXX) to activate direct WhatsApp redirects.'
            }
          >
            <input
              dir="ltr"
              value={draft.whatsappNumber}
              onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })}
              placeholder="+251 9X XXX XXXX"
              className={`${inputClassName} font-mono`}
            />
            {waOk && (() => {
              const testWa = buildWhatsAppClickToChatUrl(
                draft.whatsappNumber,
                "Hello Bab's Dreams, I would like to book an appointment."
              );
              return testWa ? (
                <a
                  href={testWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#315B36] hover:underline"
                >
                  Test WhatsApp redirect → <span className="font-mono font-normal opacity-80">{testWa.split('?')[0]}</span>
                </a>
              ) : null;
            })()}
          </FormField>

          <FormField
            label="Telegram Handle or Link"
            hint={tgOk ? 'Configured — live t.me link enabled.' : 'Placeholder — Telegram link hidden until configured.'}
          >
            <input
              dir="ltr"
              value={draft.telegramHandle}
              onChange={(e) => setDraft({ ...draft, telegramHandle: e.target.value })}
              placeholder="Telegram username to be confirmed"
              className={`${inputClassName} font-mono`}
            />
          </FormField>

          <FormField
            label="Public Email Address"
            hint={emailOk ? 'Configured — live mailto link enabled.' : 'Placeholder — email link hidden until configured.'}
          >
            <input
              dir="ltr"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              placeholder="Email address to be confirmed"
              className={inputClassName}
            />
          </FormField>
        </div>

        <div className="pt-3 border-t border-[#E8E5DA] space-y-4">
          <FormField label="Location Label">
            <input
              value={draft.locationLabel}
              onChange={(e) => setDraft({ ...draft, locationLabel: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Official Google Maps URL">
            <input
              dir="ltr"
              value={draft.googleMapsUrl}
              onChange={(e) => setDraft({ ...draft, googleMapsUrl: e.target.value })}
              className={`${inputClassName} font-mono text-xs`}
            />
          </FormField>
        </div>

        <div className="pt-3 border-t border-[#E8E5DA] space-y-4">
          <FormField label="Deposit Policy Note">
            <textarea
              rows={2}
              value={draft.depositPolicyNote}
              onChange={(e) => setDraft({ ...draft, depositPolicyNote: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Cancellation Policy Note">
            <textarea
              rows={2}
              value={draft.cancellationPolicyNote}
              onChange={(e) => setDraft({ ...draft, cancellationPolicyNote: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <label className="flex items-center gap-2.5 text-sm text-[#203D2A] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.confirmationRequiresVerifiedPayment}
              onChange={(e) =>
                setDraft({ ...draft, confirmationRequiresVerifiedPayment: e.target.checked })
              }
              className="accent-[#315B36]"
            />
            <span>Require manual payment verification before confirming deposit-required bookings</span>
          </label>

          <div className="rounded-xl border border-[#E8E5DA] bg-[#FAF9F4] p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-[#203D2A] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.holdEnabled)}
                onChange={(e) => setDraft({ ...draft, holdEnabled: e.target.checked })}
                className="accent-[#315B36]"
              />
              <span className="font-medium">Enable Temporary Capacity Hold for Unpaid Phone Requests</span>
            </label>
            <p className="text-xs text-[#777B73]">
              Disabled by default (recommended). When disabled, pending phone requests do not block capacity until payment is verified.
            </p>
            {draft.holdEnabled && (
              <div className="max-w-[200px]">
                <FormField label="Hold Duration (Minutes)">
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={draft.holdMinutes ?? 30}
                    onChange={(e) =>
                      setDraft({ ...draft, holdMinutes: Math.max(5, Number(e.target.value) || 30) })
                    }
                    className={`${inputClassName} font-mono tabular-nums`}
                  />
                </FormField>
              </div>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-[#E8E5DA] space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A8794F]">
            Opening Hours (24/7 supported · Strict 24-hour HH:mm)
          </p>
          <div className="space-y-2">
            {draft.openingHours.map((h, idx) => {
              const is24h = !h.closed && h.open === '00:00' && h.close === '24:00';
              return (
                <div key={h.day} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-3 font-medium text-[#203D2A]">{h.day}</span>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={h.closed || is24h}
                    value={h.open}
                    placeholder="00:00"
                    onChange={(e) => {
                      const next = [...draft.openingHours];
                      next[idx] = { ...h, open: e.target.value };
                      setDraft({ ...draft, openingHours: next });
                    }}
                    className={`${inputClassName} col-span-2 font-mono py-1.5`}
                  />
                  <input
                    type="text"
                    dir="ltr"
                    disabled={h.closed || is24h}
                    value={h.close}
                    placeholder="24:00"
                    onChange={(e) => {
                      const next = [...draft.openingHours];
                      next[idx] = { ...h, close: e.target.value };
                      setDraft({ ...draft, openingHours: next });
                    }}
                    className={`${inputClassName} col-span-2 font-mono py-1.5`}
                  />
                  <label className="col-span-3 flex items-center justify-end gap-1 text-[11px] text-[#315B36] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={is24h}
                      onChange={(e) => {
                        const next = [...draft.openingHours];
                        next[idx] = e.target.checked
                          ? { ...h, closed: false, open: '00:00', close: '24:00' }
                          : { ...h, open: '08:00', close: '22:00' };
                        setDraft({ ...draft, openingHours: next });
                      }}
                      className="accent-[#315B36]"
                    />
                    Open 24H
                  </label>
                  <label className="col-span-2 flex items-center justify-end gap-1 text-[11px] text-[#5C615B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={h.closed}
                      onChange={(e) => {
                        const next = [...draft.openingHours];
                        next[idx] = { ...h, closed: e.target.checked };
                        setDraft({ ...draft, openingHours: next });
                      }}
                      className="accent-[#315B36]"
                    />
                    Closed
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </form>
  );
};

export const AdminPaymentInstructionsPage: React.FC = () => {
  const { paymentMethods, updatePaymentMethods } = useAura();
  const { t } = useTranslation();
  const [methods, setMethods] = useState<PaymentMethodConfig[]>(paymentMethods);

  const addMethod = () => {
    setMethods((prev) => [
      ...prev,
      {
        id: `pm-custom-${Date.now()}`,
        label: 'New Payment Method',
        methodType: 'bank_transfer',
        accountHolder: 'To be configured',
        accountDetails: 'Account details to be configured by Admin',
        instructions: 'Send receipt screenshot and transaction reference via WhatsApp or Telegram.',
        active: false,
        isPlaceholder: true,
      },
    ]);
  };

  const updateRow = (id: string, patch: Partial<PaymentMethodConfig>) => {
    setMethods((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const removeRow = (id: string) => {
    setMethods((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-6 max-w-4xl text-start">
      <PageHeader
        title={t('babs.navPaymentInstructions', 'Payment Instructions')}
        subtitle="Manage manual bank transfer, Telebirr, and cash payment details shared by reception. Placeholder entries are excluded from guest templates."
        action={
          <>
            <AuraButton variant="secondary" size="sm" onClick={addMethod}>
              <Plus className="h-3.5 w-3.5" /> Add Method
            </AuraButton>
            <AuraButton variant="primary" size="sm" onClick={() => updatePaymentMethods(methods)}>
              <Save className="h-3.5 w-3.5" /> {t('common.save', 'Save')}
            </AuraButton>
          </>
        }
      />

      <div className="rounded-2xl border border-[#D5AA55]/45 bg-[#D5AA55]/12 p-4 flex items-start gap-2.5 text-xs text-[#6B4F19]">
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          No real bank account numbers, Telebirr merchant codes, or QR codes are pre-filled. Uncheck &ldquo;Placeholder&rdquo; and activate a method only after entering verified Bab&apos;s Dreams payment details.
        </span>
      </div>

      <div className="space-y-4">
        {methods.map((m) => (
          <div key={m.id} className="glass-light rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#A8794F]" />
                <span className="font-semibold text-[#203D2A]">{m.label}</span>
                {m.isPlaceholder && (
                  <span className="rounded-full bg-[#D5AA55]/20 border border-[#D5AA55]/40 px-2 py-0.5 text-[10px] font-semibold text-[#6B4F19]">
                    Placeholder
                  </span>
                )}
                {m.active && !m.isPlaceholder && (
                  <span className="rounded-full bg-[#65A84F]/18 border border-[#65A84F]/40 px-2 py-0.5 text-[10px] font-semibold text-[#203D2A]">
                    Active in Templates
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeRow(m.id)}
                className="inline-flex items-center gap-1 text-xs text-[#8C2F26] hover:underline cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Display Label">
                <input
                  value={m.label}
                  onChange={(e) => updateRow(m.id, { label: e.target.value })}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Method Type">
                <select
                  value={m.methodType}
                  onChange={(e) =>
                    updateRow(m.id, { methodType: e.target.value as PaymentMethodConfig['methodType'] })
                  }
                  className={inputClassName}
                >
                  <option value="bank_transfer">Bank Transfer (Manual)</option>
                  <option value="telebirr">Telebirr (Manual)</option>
                  <option value="cash_in_person">Cash at Reception</option>
                  <option value="other">Other Manual Method</option>
                </select>
              </FormField>
              <FormField label="Account Holder / Name">
                <input
                  value={m.accountHolder}
                  onChange={(e) => updateRow(m.id, { accountHolder: e.target.value })}
                  className={inputClassName}
                />
              </FormField>
              <FormField label="Account / Number Details">
                <input
                  value={m.accountDetails}
                  onChange={(e) => updateRow(m.id, { accountDetails: e.target.value })}
                  className={inputClassName}
                />
              </FormField>
            </div>
            <FormField label="Guest Instructions">
              <textarea
                rows={2}
                value={m.instructions}
                onChange={(e) => updateRow(m.id, { instructions: e.target.value })}
                className={inputClassName}
              />
            </FormField>
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.active}
                  onChange={(e) => updateRow(m.id, { active: e.target.checked })}
                  className="accent-[#315B36]"
                />
                <span>Active</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.isPlaceholder}
                  onChange={(e) => updateRow(m.id, { isPlaceholder: e.target.checked })}
                  className="accent-[#A8794F]"
                />
                <span>Mark as placeholder (exclude from guest messages)</span>
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AdminCommunicationTemplatesPage: React.FC = () => {
  const { messageTemplates, updateMessageTemplates } = useAura();
  const { t } = useTranslation();
  const [draft, setDraft] = useState(messageTemplates);
  const [locale, setLocale] = useState<AppLocale>('en');
  const [templateKey, setTemplateKey] = useState<MessageTemplateKey>('booking_details');

  const activeDir = LOCALES.find((l) => l.code === locale)?.dir ?? 'ltr';

  const handleReset = () => {
    setDraft((prev) => ({
      ...prev,
      [locale]: {
        ...prev[locale],
        [templateKey]: DEFAULT_MESSAGE_TEMPLATES[locale][templateKey],
      },
    }));
  };

  return (
    <div className="space-y-6 max-w-4xl text-start">
      <PageHeader
        title={t('babs.navTemplates', 'Message Templates')}
        subtitle="Edit manual WhatsApp & Telegram templates in English, Amharic, French, and Arabic (RTL). Receptionists can edit the text before copying or sending."
        action={
          <>
            <AuraButton variant="secondary" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Current
            </AuraButton>
            <AuraButton variant="primary" size="sm" onClick={() => updateMessageTemplates(draft)}>
              <Save className="h-3.5 w-3.5" /> {t('common.save', 'Save')}
            </AuraButton>
          </>
        }
      />

      <div className="glass-light rounded-2xl p-5 sm:p-6 space-y-4">
        {/* Locale tabs */}
        <div className="flex flex-wrap gap-2">
          {LOCALES.map((loc) => (
            <button
              key={loc.code}
              type="button"
              onClick={() => setLocale(loc.code)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                locale === loc.code
                  ? 'border-[#315B36] bg-[#315B36] text-white'
                  : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>

        {/* Template selector tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E5DA]">
          {TEMPLATE_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTemplateKey(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                templateKey === key
                  ? 'border-[#A8794F] bg-[#FAF6EC] text-[#203D2A]'
                  : 'border-[#E8E5DA] bg-[#FCFBF7] text-[#5C615B]'
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5 text-[#A8794F]" />
              {TEMPLATE_LABELS[key]}
            </button>
          ))}
        </div>

        <textarea
          rows={10}
          dir={activeDir}
          value={draft[locale]?.[templateKey] ?? ''}
          onChange={(e) =>
            setDraft((prev) => ({
              ...prev,
              [locale]: {
                ...prev[locale],
                [templateKey]: e.target.value,
              },
            }))
          }
          className={`${inputClassName} leading-relaxed`}
        />

        <div className="rounded-xl bg-[#FAF8F2] border border-[#E8E5DA] p-3 text-[11px] text-[#5C615B] space-y-1">
          <p className="font-semibold text-[#203D2A]">Available placeholders:</p>
          <p className="font-mono ltr-isolate leading-relaxed">
            {'{{customerName}} {{reference}} {{serviceName}} {{guests}} {{date}} {{startTime}} {{endTime}} {{totalAmount}} {{depositAmount}} {{remainingBalance}} {{paymentInstructions}} {{location}} {{mapsUrl}}'}
          </p>
        </div>
      </div>
    </div>
  );
};

export const AdminPaymentProofsPage: React.FC = () => {
  const { paymentProofs, reviewPaymentProof } = useAura();
  const { identity, effectiveRole } = useAuth();
  const { t } = useTranslation();
  const [statusFilter, setStatusFilter] = useState<'ALL' | PaymentProofStatus>('ALL');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [verifiedAmount, setVerifiedAmount] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [confirmBooking, setConfirmBooking] = useState(true);

  const actorName = identity?.displayName || 'Administrator';
  const actorRole = effectiveRole || 'SUPER_ADMIN';

  const filtered = useMemo(
    () =>
      statusFilter === 'ALL'
        ? paymentProofs
        : paymentProofs.filter((p) => p.status === statusFilter),
    [paymentProofs, statusFilter]
  );

  const handleDecision = (
    proofId: string,
    decision: Exclude<PaymentProofStatus, 'Proof received'>,
    fallbackAmount: number | null
  ) => {
    const parsed = verifiedAmount.trim() ? Number(verifiedAmount) : fallbackAmount;
    const res = reviewPaymentProof({
      proofId,
      decision,
      verifiedAmountETB: parsed !== null && !Number.isNaN(parsed) ? parsed : null,
      reviewNotes: reviewNotes.trim(),
      confirmBookingIfVerified: decision === 'Verified' ? confirmBooking : false,
      reviewedBy: actorName,
      reviewedByRole: actorRole,
    });
    if (res.ok) {
      setReviewingId(null);
      setVerifiedAmount('');
      setReviewNotes('');
    }
  };

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title={t('babs.navPaymentProofs', 'Payment Proofs')}
        subtitle="Audit and verify customer payment screenshots submitted via WhatsApp or Telegram. Every decision is logged with staff name, role, and timestamp."
      />

      <SampleDataNotice text="Private Storage rules restrict live proof files to authenticated active staff reviewers. Preview mode stores sample records in browser storage only." />

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'Proof received', 'Under review', 'New proof requested', 'Verified', 'Rejected'] as const).map(
          (st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'border-[#315B36] bg-[#315B36] text-white'
                  : 'border-[#E8E5DA] bg-white text-[#5C615B] hover:bg-[#F5F1E7]'
              }`}
            >
              {st}
            </button>
          )
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="glass-light rounded-2xl p-10 text-center space-y-2">
          <ShieldCheck className="h-7 w-7 text-[#A8794F] mx-auto" />
          <p className="text-sm font-medium text-[#203D2A]">No payment proofs match this filter</p>
          <p className="text-xs text-[#777B73]">
            Proofs attached by reception from the calendar or bookings page will appear here for audit.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((proof) => {
            const isOpen = reviewingId === proof.id;
            return (
              <div key={proof.id} className="glass-light rounded-2xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[#203D2A] ltr-isolate">
                        {proof.bookingReference}
                      </span>
                      <span className="font-semibold text-[#292E29]">{proof.customerName}</span>
                      <span className="rounded-md bg-[#F5F1E7] border border-[#E8E5DA] px-2 py-0.5 text-[10px]">
                        {proof.paymentMethodName}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[#777B73] ltr-isolate">
                      TxRef: {proof.transactionReference} · {proof.fileName}
                    </p>
                    <p className="text-[#5C615B]">
                      Claimed:{' '}
                      <strong className="font-mono text-[#203D2A]">
                        {proof.amountClaimedETB !== null ? `ETB ${proof.amountClaimedETB.toLocaleString()}` : 'TBD'}
                      </strong>
                      {proof.verifiedAmountETB !== null && (
                        <>
                          {' · '}Verified:{' '}
                          <strong className="font-mono text-[#315B36]">
                            ETB {proof.verifiedAmountETB.toLocaleString()}
                          </strong>
                        </>
                      )}
                    </p>
                    <p className="text-[11px] text-[#777B73]">
                      Uploaded by {proof.uploadedBy} at {proof.uploadedAt}
                      {proof.reviewedBy
                        ? ` · Reviewed by ${proof.reviewedBy} (${proof.reviewedByRole}) at ${proof.reviewedAt}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        proof.status === 'Verified'
                          ? 'bg-[#65A84F]/18 text-[#203D2A] border-[#65A84F]/45'
                          : proof.status === 'Rejected'
                          ? 'bg-[#991B1B]/12 text-[#7F1D1D] border-[#991B1B]/30'
                          : 'bg-[#D5AA55]/20 text-[#6B4F19] border-[#D5AA55]/50'
                      }`}
                    >
                      {proof.status}
                    </span>
                    {proof.status !== 'Verified' && (
                      <AuraButton
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setReviewingId(isOpen ? null : proof.id);
                          setVerifiedAmount(
                            proof.amountClaimedETB !== null ? String(proof.amountClaimedETB) : ''
                          );
                          setReviewNotes(proof.reviewNotes ?? '');
                        }}
                      >
                        Review
                      </AuraButton>
                    )}
                  </div>
                </div>

                {proof.previewDataUrl && (
                  <img
                    src={proof.previewDataUrl}
                    alt={proof.fileName}
                    className="max-h-60 rounded-xl border border-[#E8E5DA] object-contain bg-black/5"
                  />
                )}

                {isOpen && (
                  <div className="pt-3 border-t border-[#E8E5DA] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField label="Verified Amount (ETB)">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={verifiedAmount}
                          onChange={(e) => setVerifiedAmount(e.target.value)}
                          className={inputClassName}
                        />
                      </FormField>
                      <FormField label="Review Notes">
                        <input
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          className={inputClassName}
                        />
                      </FormField>
                    </div>
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmBooking}
                        onChange={(e) => setConfirmBooking(e.target.checked)}
                        className="accent-[#315B36]"
                      />
                      Also confirm booking when verifying payment
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <AuraButton
                        variant="primary"
                        size="sm"
                        onClick={() => handleDecision(proof.id, 'Verified', proof.amountClaimedETB)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verify Payment
                      </AuraButton>
                      <AuraButton
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDecision(proof.id, 'Under review', proof.amountClaimedETB)}
                      >
                        <Clock className="h-3.5 w-3.5" /> Under review
                      </AuraButton>
                      <AuraButton
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          handleDecision(proof.id, 'New proof requested', proof.amountClaimedETB)
                        }
                      >
                        Request new proof
                      </AuraButton>
                      <AuraButton
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDecision(proof.id, 'Rejected', proof.amountClaimedETB)}
                      >
                        <XCircle className="h-3.5 w-3.5 text-[#8C2F26]" /> Reject Proof
                      </AuraButton>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
