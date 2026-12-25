import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAura } from '@/src/app/providers/AuraProvider';
import {
  PAYMENT_PROOF_ALLOWED_TYPES,
  validatePaymentProofFile,
} from '@/src/services/business/businessConfig';
import type {
  BookingRecord,
  ManualPaymentStatus,
  PaymentProofRecord,
  PaymentProofStatus,
} from '@/src/types';

function proofBadgeClass(status: PaymentProofStatus): string {
  switch (status) {
    case 'Verified':
      return 'bg-[#65A84F]/18 text-[#203D2A] border-[#65A84F]/45';
    case 'Rejected':
      return 'bg-[#991B1B]/12 text-[#7F1D1D] border-[#991B1B]/30';
    case 'Under review':
      return 'bg-[#D5AA55]/20 text-[#6B4F19] border-[#D5AA55]/50';
    case 'New proof requested':
      return 'bg-[#A8794F]/18 text-[#5E3E1F] border-[#A8794F]/40';
    default:
      return 'bg-[#E8E5DA] text-[#4E534C] border-[#D8D4C7]';
  }
}

function manualStatusClass(status: ManualPaymentStatus | undefined): string {
  switch (status) {
    case 'Verified':
    case 'Fully paid':
      return 'bg-[#65A84F]/18 text-[#203D2A] border-[#65A84F]/45';
    case 'Partially paid':
      return 'bg-[#65A84F]/12 text-[#315B36] border-[#65A84F]/30';
    case 'Rejected':
      return 'bg-[#991B1B]/12 text-[#7F1D1D] border-[#991B1B]/30';
    case 'Proof received':
    case 'Under review':
    case 'Awaiting proof':
      return 'bg-[#D5AA55]/20 text-[#6B4F19] border-[#D5AA55]/50';
    default:
      return 'bg-[#F5F1E7] text-[#5C615B] border-[#E8E5DA]';
  }
}

interface PaymentProofPanelProps {
  booking: BookingRecord;
  actorName: string;
  actorRole: string;
  isDark?: boolean;
  isLiveLocked?: boolean;
}

export const PaymentProofPanel: React.FC<PaymentProofPanelProps> = ({
  booking,
  actorName,
  actorRole,
  isDark = false,
  isLiveLocked = false,
}) => {
  const { t } = useTranslation();
  const {
    paymentMethods,
    paymentProofs,
    addPaymentProof,
    reviewPaymentProof,
    pushToast,
  } = useAura();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    type: string;
    size: number;
    previewDataUrl?: string;
  } | null>(null);
  const [amountClaimed, setAmountClaimed] = useState('');
  const [methodId, setMethodId] = useState(paymentMethods[0]?.id ?? 'pm-cash-spa');
  const [txRef, setTxRef] = useState('');
  const [receivedDate, setReceivedDate] = useState(booking.date);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [reviewingProofId, setReviewingProofId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [verifiedAmount, setVerifiedAmount] = useState('');
  const [confirmBookingOnVerify, setConfirmBookingOnVerify] = useState(true);
  const [expandedProof, setExpandedProof] = useState<PaymentProofRecord | null>(null);

  const bookingProofs = useMemo(
    () => paymentProofs.filter((p) => p.bookingId === booking.id),
    [paymentProofs, booking.id]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validatePaymentProofFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      setFormError(validation.error ?? 'Invalid file.');
      setSelectedFile(null);
      return;
    }
    setFormError(null);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedFile({
          name: file.name,
          type: file.type,
          size: file.size,
          previewDataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      setSelectedFile({ name: file.name, type: file.type, size: file.size });
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLiveLocked) {
      pushToast(
        t('calWorkspace.liveActionGuardTitle', 'Server action required'),
        t('babs.proof.liveUploadNotice', 'Live proof uploads require private Firebase Storage integration.'),
        'warning'
      );
      return;
    }
    if (!selectedFile) {
      setFormError(t('babs.proof.fileRequired', 'Please attach a screenshot or PDF receipt first.'));
      return;
    }
    if (!txRef.trim()) {
      setFormError(t('babs.proof.txRefRequired', 'Enter the transaction reference number to prevent duplicates.'));
      return;
    }
    const method = paymentMethods.find((m) => m.id === methodId);
    const parsedAmount = amountClaimed.trim() ? Number(amountClaimed) : null;
    if (parsedAmount !== null && (Number.isNaN(parsedAmount) || parsedAmount < 0)) {
      setFormError(t('babs.proof.invalidAmount', 'Enter a valid non-negative ETB amount.'));
      return;
    }

    const res = addPaymentProof({
      bookingId: booking.id,
      bookingReference: booking.reference,
      customerName: booking.customerName,
      fileName: selectedFile.name,
      fileType: selectedFile.type || 'application/octet-stream',
      fileSizeBytes: selectedFile.size,
      previewDataUrl: selectedFile.previewDataUrl,
      amountClaimedETB: parsedAmount,
      paymentMethodId: methodId,
      paymentMethodName: method?.label ?? methodId,
      transactionReference: txRef.trim(),
      receivedDate,
      notes: notes.trim() || undefined,
      uploadedBy: actorName,
      uploadedByRole: actorRole,
    });

    if (!res.ok) {
      setFormError(res.error ?? 'Could not save payment proof.');
      return;
    }

    setSelectedFile(null);
    setAmountClaimed('');
    setTxRef('');
    setNotes('');
    setFormError(null);
    setShowUpload(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleReviewDecision = (
    proof: PaymentProofRecord,
    decision: Exclude<PaymentProofStatus, 'Proof received'>
  ) => {
    if (isLiveLocked) {
      pushToast(
        t('calWorkspace.liveActionGuardTitle', 'Server action required'),
        t('babs.proof.liveReviewNotice', 'Live proof verification requires authenticated backend review.'),
        'warning'
      );
      return;
    }
    const parsedVerified = verifiedAmount.trim()
      ? Number(verifiedAmount)
      : proof.amountClaimedETB;
    const res = reviewPaymentProof({
      proofId: proof.id,
      decision,
      verifiedAmountETB: parsedVerified !== null && !Number.isNaN(parsedVerified) ? parsedVerified : null,
      reviewNotes: reviewNote.trim(),
      confirmBookingIfVerified: decision === 'Verified' ? confirmBookingOnVerify : false,
      reviewedBy: actorName,
      reviewedByRole: actorRole,
    });
    if (res.ok) {
      setReviewingProofId(null);
      setReviewNote('');
      setVerifiedAmount('');
    }
  };

  const cardClass = isDark
    ? 'rounded-2xl border border-white/10 bg-[#18241c] p-4 space-y-3'
    : 'rounded-2xl border border-[#E8E5DA] bg-white p-4 space-y-3';
  const mutedText = isDark ? 'text-[#9EB2A3]' : 'text-[#777B73]';
  const headingText = isDark ? 'text-[#F1F5F1]' : 'text-[#203D2A]';
  const inputClass = isDark
    ? 'w-full rounded-xl border border-white/14 bg-[#121c15] px-3 py-2 text-xs text-[#F1F5F1] focus:border-[#65A84F] focus:outline-none'
    : 'w-full rounded-xl border border-[#E8E5DA] bg-[#FCFBF7] px-3 py-2 text-xs text-[#292E29] focus:border-[#65A84F] focus:outline-none';

  return (
    <div className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#A8794F]" />
          <h3 className={`text-xs font-semibold uppercase tracking-wider ${headingText}`}>
            {t('babs.proof.heading', 'Payment Proof & Verification')}
          </h3>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${manualStatusClass(
            booking.manualPaymentStatus
          )}`}
        >
          {booking.manualPaymentStatus || 'Not requested'}
        </span>
      </div>

      {/* Policy reminder */}
      <p className={`text-[11px] leading-relaxed ${mutedText}`}>
        {t(
          'babs.proof.policyNote',
          'Uploading a screenshot never confirms payment or the booking automatically. Staff must verify the transfer manually.'
        )}
      </p>

      {/* Upload Toggle */}
      {!showUpload && (
        <button
          type="button"
          onClick={() => setShowUpload(true)}
          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
            isDark
              ? 'border-[#D5AA55]/45 bg-[#D5AA55]/8 text-[#F3D89A] hover:bg-[#D5AA55]/15'
              : 'border-[#A8794F]/50 bg-[#FAF6EC] text-[#5E3E1F] hover:bg-[#F3EBDA]'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          {t('babs.proof.attachProof', 'Attach Payment Screenshot / Receipt')}
        </button>
      )}

      {/* Upload Form */}
      {showUpload && (
        <form
          onSubmit={handleUploadSubmit}
          className={`rounded-xl border p-3.5 space-y-2.5 ${
            isDark ? 'border-white/12 bg-[#121c15]' : 'border-[#E8E5DA] bg-[#FAF8F2]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold ${headingText}`}>
              {t('babs.proof.newRecordTitle', 'Record Immutable Payment Proof')}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowUpload(false);
                setFormError(null);
              }}
              className={`text-[11px] ${mutedText} cursor-pointer`}
            >
              {t('common.cancel', 'Cancel')}
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={PAYMENT_PROOF_ALLOWED_TYPES.join(',')}
            onChange={handleFileChange}
            className="block w-full text-[11px] file:me-3 file:rounded-lg file:border-0 file:bg-[#315B36] file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-white cursor-pointer"
          />

          {selectedFile && (
            <div className="flex items-center gap-2 rounded-lg border border-[#65A84F]/35 bg-[#65A84F]/10 p-2 text-[11px]">
              {selectedFile.previewDataUrl ? (
                <img
                  src={selectedFile.previewDataUrl}
                  alt={selectedFile.name}
                  className="h-10 w-10 rounded object-cover shrink-0 border border-white/40"
                />
              ) : (
                <FileText className="h-5 w-5 text-[#315B36] shrink-0" />
              )}
              <div className="min-w-0">
                <p className={`font-medium truncate ${headingText}`}>{selectedFile.name}</p>
                <p className={`font-mono text-[10px] ${mutedText}`}>
                  {(selectedFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              step="any"
              placeholder={t('babs.proof.amountClaimed', 'Claimed amount (ETB)')}
              value={amountClaimed}
              onChange={(e) => setAmountClaimed(e.target.value)}
              className={inputClass}
            />
            <select
              value={methodId}
              onChange={(e) => setMethodId(e.target.value)}
              className={inputClass}
            >
              {paymentMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}{m.isPlaceholder ? ' (Placeholder)' : ''}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder={t('babs.proof.txRef', 'Transaction ref *')}
              value={txRef}
              onChange={(e) => setTxRef(e.target.value)}
              className={`${inputClass} font-mono`}
            />
            <input
              type="date"
              dir="ltr"
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <textarea
            rows={2}
            placeholder={t('babs.proof.notesPlaceholder', 'Sender name or notes (optional)')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
          />

          {formError && (
            <div className="flex items-start gap-1.5 rounded-lg bg-[#991B1B]/10 border border-[#991B1B]/25 px-2.5 py-1.5 text-[11px] text-[#7F1D1D]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-[#315B36] py-2 text-xs font-semibold text-white hover:bg-[#203D2A] transition-colors cursor-pointer"
          >
            {t('babs.proof.saveProof', 'Save Proof as Under Review')}
          </button>
        </form>
      )}

      {/* Existing Immutable Proofs */}
      {bookingProofs.length === 0 ? (
        <p className={`text-[11px] italic ${mutedText}`}>
          {t('babs.proof.emptyForBooking', 'No payment proofs uploaded for this booking yet.')}
        </p>
      ) : (
        <div className="space-y-2.5">
          {bookingProofs.map((proof) => {
            const isReviewing = reviewingProofId === proof.id;
            return (
              <div
                key={proof.id}
                className={`rounded-xl border p-3 space-y-2 text-xs ${
                  isDark
                    ? 'border-white/10 bg-[#121c15]'
                    : 'border-[#E8E5DA] bg-[#FAF8F2]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      {proof.previewDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setExpandedProof(expandedProof?.id === proof.id ? null : proof)}
                          className="inline-flex items-center gap-1 text-[#315B36] hover:underline font-medium cursor-pointer"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span className="truncate max-w-[160px]">{proof.fileName}</span>
                        </button>
                      ) : (
                        <span className={`font-medium truncate max-w-[180px] ${headingText}`}>
                          {proof.fileName}
                        </span>
                      )}
                    </div>
                    <p className={`text-[11px] font-mono ltr-isolate ${mutedText}`}>
                      Ref: {proof.transactionReference} · {proof.paymentMethodName}
                    </p>
                    <p className={`text-[11px] ${mutedText}`}>
                      Claimed:{' '}
                      <strong className={`font-mono ${headingText}`}>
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
                    <p className={`text-[10px] ${mutedText}`}>
                      Uploaded by {proof.uploadedBy} ({proof.uploadedAt})
                    </p>
                    {proof.reviewedBy && (
                      <p className={`text-[10px] ${mutedText}`}>
                        Reviewed by {proof.reviewedBy} · {proof.reviewedByRole} ({proof.reviewedAt})
                      </p>
                    )}
                    {proof.reviewNotes && (
                      <p className={`text-[11px] italic ${mutedText}`}>“{proof.reviewNotes}”</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${proofBadgeClass(
                      proof.status
                    )}`}
                  >
                    {proof.status}
                  </span>
                </div>

                {expandedProof?.id === proof.id && proof.previewDataUrl && (
                  <img
                    src={proof.previewDataUrl}
                    alt={proof.fileName}
                    className="w-full max-h-64 object-contain rounded-lg border border-[#E8E5DA] bg-black/5"
                  />
                )}

                {proof.status !== 'Verified' && (
                  <div className="pt-1.5 border-t border-[#E8E5DA]/60 space-y-2">
                    {!isReviewing ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingProofId(proof.id);
                          setVerifiedAmount(proof.amountClaimedETB !== null ? String(proof.amountClaimedETB) : '');
                          setReviewNote('');
                        }}
                        className="text-[11px] font-semibold text-[#315B36] hover:underline cursor-pointer"
                      >
                        {t('babs.proof.reviewAction', 'Review this proof')}
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="Verified amount (ETB)"
                            value={verifiedAmount}
                            onChange={(e) => setVerifiedAmount(e.target.value)}
                            className={inputClass}
                          />
                          <input
                            type="text"
                            placeholder="Review notes"
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmBookingOnVerify}
                            onChange={(e) => setConfirmBookingOnVerify(e.target.checked)}
                            className="rounded border-[#C8C2B4] accent-[#315B36]"
                          />
                          <span>
                            {t('babs.proof.confirmOnVerify', 'Also confirm booking when verifying payment')}
                          </span>
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReviewDecision(proof, 'Verified')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#315B36] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Verify Payment
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewDecision(proof, 'Under review')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D5AA55]/60 bg-[#D5AA55]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#6B4F19] cursor-pointer"
                          >
                            <Clock className="h-3 w-3" /> Under review
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewDecision(proof, 'New proof requested')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#A8794F]/50 bg-[#A8794F]/12 px-2.5 py-1.5 text-[11px] font-semibold text-[#5E3E1F] cursor-pointer"
                          >
                            Request new proof
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewDecision(proof, 'Rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#8C2F26] px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" /> Reject Proof
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewingProofId(null)}
                            className={`rounded-lg px-2 py-1.5 text-[11px] ${mutedText} cursor-pointer`}
                          >
                            {t('common.cancel', 'Cancel')}
                          </button>
                        </div>
                      </div>
                    )}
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
