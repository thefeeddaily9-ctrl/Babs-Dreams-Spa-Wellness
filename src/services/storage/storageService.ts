import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from '@/src/services/firebase/config';
import { mapFirebaseErrorMessage } from '@/src/services/firebase/errorHandler';

export type StorageFolder =
  | 'customer-avatars'
  | 'staff-avatars'
  | 'services'
  | 'wellness-gallery'
  | 'website-content'
  | 'documents'
  | 'products'
  | 'product-drafts'
  | 'product-categories';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'];
const ALLOWED_DOC_TYPES = ['application/pdf', ...ALLOWED_IMAGE_TYPES];
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|avif)$/i;
const ALLOWED_DOC_EXT = /\.(pdf|jpe?g|png|webp)$/i;

export interface StorageUploadOptions {
  folder: StorageFolder;
  ownerOrItemId: string;
  file: File;
  maxMb?: number;
  onProgress?: (percent: number) => void;
}

export interface StorageUploadResult {
  downloadURL: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
}

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\.\.+/g, '.')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 80);
}

/**
 * Validates file type, extension & size client-side (matching storage.rules server-side enforcement)
 * and uploads to Firebase Storage with resumable progress reporting.
 */
export async function uploadAuraAsset({
  folder,
  ownerOrItemId,
  file,
  maxMb,
  onProgress,
}: StorageUploadOptions): Promise<StorageUploadResult> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized.');
  }

  const isDocFolder = folder === 'documents';
  const allowed = isDocFolder ? ALLOWED_DOC_TYPES : ALLOWED_IMAGE_TYPES;
  const allowedExt = isDocFolder ? ALLOWED_DOC_EXT : ALLOWED_IMAGE_EXT;
  if (!allowed.includes(file.type) || !allowedExt.test(file.name)) {
    throw new Error(
      isDocFolder
        ? 'Only PDF, JPG, PNG, or WEBP files with matching extensions are allowed.'
        : 'Only JPG, PNG, WEBP, or AVIF images with matching extensions are allowed.'
    );
  }

  const limitMb = maxMb ?? (folder.includes('avatars') ? 5 : isDocFolder ? 15 : 10);
  if (file.size <= 0 || file.size > limitMb * 1024 * 1024) {
    throw new Error(`File must be smaller than ${limitMb} MB.`);
  }

  const safeOwnerId = ownerOrItemId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeOwnerId) {
    throw new Error('Invalid storage target identifier.');
  }

  const safeName = sanitizeFileName(file.name);
  if (!safeName) {
    throw new Error('Invalid file name.');
  }

  const storagePath = `${folder}/${safeOwnerId}/${Date.now()}-${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise<StorageUploadResult>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
      cacheControl: isDocFolder ? 'private, max-age=0' : 'public, max-age=31536000',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => {
        reject(new Error(mapFirebaseErrorMessage(error).message));
      },
      async () => {
        try {
          const downloadURL = await getDownloadURL(task.snapshot.ref);
          if (!/^https?:\/\//i.test(downloadURL)) {
            reject(new Error('Invalid download URL returned from Storage.'));
            return;
          }
          resolve({
            downloadURL,
            storagePath,
            contentType: file.type,
            sizeBytes: file.size,
          });
        } catch (error) {
          reject(new Error(mapFirebaseErrorMessage(error).message));
        }
      }
    );
  });
}

export async function deleteAuraAsset(storagePath: string): Promise<void> {
  if (!storage || !storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (error) {
    throw new Error(mapFirebaseErrorMessage(error).message);
  }
}
