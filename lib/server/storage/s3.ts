import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const region = process.env.AWS_REGION!;
const bucket = process.env.S3_BUCKET!;

export const s3 = new S3Client({ region });

export function buildKey(userId: string, fileId: string, filename: string) {
  const safe = filename.replace(/[^\w.\-()+\s]/g, "_").slice(0, 120);
  return `${userId}/${fileId}-${safe}`;
}

export async function putObject(key: string, body: Buffer, mimeType: string) {
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: mimeType,
    ServerSideEncryption: "AES256",
  }));
}

export async function presignedDownloadUrl(key: string, expiresSeconds = 120) {
  const cmd = new GetObjectCommand({ Bucket: bucket, Key: key });
  return getSignedUrl(s3, cmd, { expiresIn: expiresSeconds });
}
