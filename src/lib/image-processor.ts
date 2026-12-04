import { api } from './api';
import type { RecordAttachment } from '../types';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.82;
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ProcessedImage {
  blob: Blob;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  format: 'jpg' | 'png' | 'webp';
  previewUrl: string;
}

/**
 * Validates, resizes (max 1600px), and compresses (0.82 JPEG quality) a medical image client-side.
 */
export async function processMedicalImage(file: File): Promise<ProcessedImage> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Unsupported file type. Please select a JPEG, PNG, or WebP image.');
  }
  if (file.size > MAX_BYTES) {
    throw new Error('Image exceeds the 10 MB maximum file size.');
  }

  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;

  let targetWidth = width;
  let targetHeight = height;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    if (width >= height) {
      targetWidth = MAX_DIMENSION;
      targetHeight = Math.round((height / width) * MAX_DIMENSION);
    } else {
      targetHeight = MAX_DIMENSION;
      targetWidth = Math.round((width / height) * MAX_DIMENSION);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Unable to initialize image processor');
  }

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  const outMime: 'image/jpeg' | 'image/png' | 'image/webp' =
    file.type === 'image/png'
      ? 'image/png'
      : file.type === 'image/webp'
      ? 'image/webp'
      : 'image/jpeg';

  const quality = outMime === 'image/png' ? undefined : JPEG_QUALITY;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image compression failed'))),
      outMime,
      quality
    );
  });

  if (blob.size > MAX_BYTES) {
    throw new Error('Processed image still exceeds 10 MB limit.');
  }

  const format =
    outMime === 'image/png' ? 'png' : outMime === 'image/webp' ? 'webp' : 'jpg';

  return {
    blob,
    mimeType: outMime,
    format,
    previewUrl: URL.createObjectURL(blob),
  };
}

/**
 * Performs a signed, authenticated upload to Cloudinary and registers the attachment in Neon.
 */
export async function uploadPrivateMedicalImage(
  recordId: string,
  processed: ProcessedImage,
  caption: string | null,
  onProgress: (percent: number) => void
): Promise<RecordAttachment> {
  const signed = await api.signCloudinaryUpload({
    record_id: recordId,
    mime_type: processed.mimeType,
    file_size: processed.blob.size,
    caption,
  });

  const formData = new FormData();
  formData.append('file', processed.blob, `medical-doc.${processed.format}`);
  formData.append('api_key', signed.apiKey);
  formData.append('timestamp', String(signed.timestamp));
  formData.append('signature', signed.signature);
  formData.append('public_id', signed.publicId);
  formData.append('type', signed.type);

  const uploadResponse = await new Promise<{ public_id: string; format?: string }>(
    (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', signed.uploadUrl, true);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(Math.round((ev.loaded / ev.total) * 95));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error('Invalid response from image storage'));
          }
        } else {
          reject(new Error('Private image upload failed'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during image upload'));
      xhr.send(formData);
    }
  );

  onProgress(98);

  const confirmed = await api.confirmCloudinaryUpload({
    record_id: recordId,
    cloudinary_public_id: uploadResponse.public_id,
    format: uploadResponse.format ?? processed.format,
    caption,
  });

  onProgress(100);
  return confirmed.attachment;
}
