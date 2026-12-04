import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';

const PRIVATE_FOLDER = 'famhealthbeat-private';
const SIGNED_URL_TTL_SECONDS = 15 * 60; // 15 minutes

let configured = false;

function ensureCloudinaryConfigured() {
  if (configured) return;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary environment variables are not configured');
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  configured = true;
}

export interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  type: 'authenticated';
  uploadUrl: string;
}

/**
 * Generates short-lived, server-signed upload parameters restricted to
 * `famhealthbeat-private` with `type: 'authenticated'`.
 */
export function createSignedUploadParams(): SignedUploadParams {
  ensureCloudinaryConfigured();
  const timestamp = Math.floor(Date.now() / 1000);
  const uuid = crypto.randomUUID();
  const publicId = `${PRIVATE_FOLDER}/${uuid}`;

  // Parameters included in the Cloudinary signature
  const paramsToSign: Record<string, string | number> = {
    public_id: publicId,
    timestamp,
    type: 'authenticated',
  };

  const apiSecret = process.env.CLOUDINARY_API_SECRET!;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = process.env.CLOUDINARY_API_KEY!;

  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder: PRIVATE_FOLDER,
    publicId,
    type: 'authenticated',
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
  };
}

/**
 * Generates an expiring (15-minute) authenticated delivery URL for a private medical image.
 * Uses Cloudinary's `private_download_url` with `expires_at` so expiration is enforced by Cloudinary.
 */
export function createExpiringImageUrl(
  publicId: string,
  format = 'jpg'
): { url: string; expiresAt: string } {
  ensureCloudinaryConfigured();

  if (!publicId.startsWith(`${PRIVATE_FOLDER}/`)) {
    throw new Error('Invalid private asset path');
  }

  const expiresAtUnix = Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SECONDS;
  const cleanFormat = format.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';

  const url = cloudinary.utils.private_download_url(publicId, cleanFormat, {
    type: 'authenticated',
    resource_type: 'image',
    expires_at: expiresAtUnix,
  });

  return {
    url,
    expiresAt: new Date(expiresAtUnix * 1000).toISOString(),
  };
}

/**
 * Deletes an authenticated Cloudinary asset via the Admin/Uploader API and verifies the result.
 */
export async function deleteAuthenticatedAsset(
  publicId: string,
  resourceType = 'image'
): Promise<{ deleted: boolean; result: string }> {
  ensureCloudinaryConfigured();

  if (!publicId.startsWith(`${PRIVATE_FOLDER}/`)) {
    throw new Error('Invalid private asset path');
  }

  const response = (await cloudinary.uploader.destroy(publicId, {
    type: 'authenticated',
    resource_type: resourceType,
    invalidate: true,
  })) as { result?: string };

  const result = response?.result ?? 'unknown';
  return {
    deleted: result === 'ok' || result === 'not found',
    result,
  };
}
