import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";

/**
 * Product image upload (Module 2.3). Two storage modes, chosen at boot by
 * which env var is set — nothing calling `productImageUpload` or
 * `resolveImageUrl` needs to know or care which one is active:
 *
 * - Local disk (default, for development): files land in `backend/uploads/`
 *   and are served by the `express.static` mount in app.ts. This does NOT
 *   survive a redeploy and doesn't work once you run more than one backend
 *   instance — fine to develop against, not fine to launch with.
 * - Firebase Storage (set FIREBASE_STORAGE_BUCKET + GOOGLE_APPLICATION_CREDENTIALS):
 *   uploads go straight to the Firebase/Google Cloud Storage bucket and the
 *   public URL points there.
 */
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

const FIREBASE_BUCKET = process.env.FIREBASE_STORAGE_BUCKET;
const useFirebase = Boolean(FIREBASE_BUCKET);

const uploadsDir = path.join(__dirname, "..", "..", "uploads", "products");
if (!useFirebase) fs.mkdirSync(uploadsDir, { recursive: true });

function randomFilename(originalname: string) {
  return `${crypto.randomUUID()}${path.extname(originalname)}`;
}

// Firebase mode needs the file in memory (to hand its buffer to the Storage
// SDK); local mode writes straight to disk and never holds the whole file
// in RAM.
const storage = useFirebase
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadsDir),
      filename: (_req, file, cb) => cb(null, randomFilename(file.originalname)),
    });

export const productImageUpload = multer({
  storage,
  limits: { fileSize: MAX_SIZE },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new Error("Only JPEG, PNG, or WebP images are allowed"));
    }
    cb(null, true);
  },
});

// firebase-admin's default export holds app-wide state (initializeApp can
// only run once), so this is a lazily-created singleton rather than
// something resolveImageUrl sets up on every call.
let firebaseBucketPromise: Promise<any> | null = null;

async function getFirebaseBucket() {
  if (!firebaseBucketPromise) {
    firebaseBucketPromise = (async () => {
      const admin = await import("firebase-admin");
      if (!admin.apps.length) {
        // Uses GOOGLE_APPLICATION_CREDENTIALS (path to the service account
        // JSON downloaded from Firebase Console → Project Settings →
        // Service accounts → Generate new private key). This is the
        // standard Admin SDK credential lookup, not the client SDK config.
        admin.initializeApp({
          credential: admin.credential.applicationDefault(),
          storageBucket: FIREBASE_BUCKET,
        });
      }
      return admin.storage().bucket();
    })();
  }
  return firebaseBucketPromise;
}

/**
 * The subset of multer's `Express.Multer.File` that this module actually
 * uses. Defined locally (rather than referencing the global `Express.Multer`
 * namespace multer's own types declare) so this file doesn't depend on that
 * ambient global namespace merge being visible wherever `resolveImageUrl` is
 * imported from.
 */
export interface UploadedFile {
  filename: string;
  originalname: string;
  buffer: Buffer;
  mimetype: string;
}

/**
 * Resolves the publicly servable URL for a file `productImageUpload` just
 * accepted. In Firebase mode this is also where the actual upload happens
 * (the file only exists in memory up to this point) and the object is made
 * publicly readable; in local mode the file is already on disk and this
 * just builds its `/uploads/...` URL.
 *
 * Needs `firebase-admin` installed when Firebase mode is on — already
 * declared in package.json; this dynamic import just avoids requiring it
 * to be present at all when running in local-disk mode.
 */
export async function resolveImageUrl(file: UploadedFile): Promise<string> {
  if (!useFirebase) {
    return publicUrlFor(file.filename);
  }

  const bucket = await getFirebaseBucket();
  const key = `products/${randomFilename(file.originalname)}`;
  const blob = bucket.file(key);

  await blob.save(file.buffer, { contentType: file.mimetype, resumable: false });
  // makePublic() grants allUsers object-level read access — fine for
  // product photos, which are meant to be publicly visible anyway. If you'd
  // rather not make the bucket itself support public objects, swap this for
  // blob.getSignedUrl({ action: "read", expires: <far future> }) instead.
  await blob.makePublic();

  return `https://storage.googleapis.com/${FIREBASE_BUCKET}/${key}`;
}

export function publicUrlFor(filename: string) {
  return `/uploads/products/${filename}`;
}
