/** "cloudinary://API_KEY:API_SECRET@CLOUD_NAME" -> bagian-bagiannya; null bila kosong atau formatnya salah. */
export function parseCloudinaryUrl(value: unknown) {
  const match = /^cloudinary:\/\/([^:@/\s]+):([^:@/\s]+)@([\w-]+)$/.exec(typeof value === 'string' ? value.trim() : '');
  return match && { apiKey: match[1], apiSecret: match[2], cloudName: match[3] };
}
