import { beforeUserCreated } from "firebase-functions/v2/identity";
import { auth as adminAuth, db } from "../lib/admin";

/**
 * Replaces backend/src/modules/auth (signup route + bcrypt hash + JWT mint).
 * Firebase Auth now owns password hashing + sign-in; this blocking trigger
 * fires before account creation completes, sets the default 'customer'
 * custom claim, and creates the matching users/{uid} profile doc so
 * firestore.rules' request.auth.token.role is populated on first sign-in.
 */
export const onUserCreate = beforeUserCreated(async (event) => {
  const user = event.data;
  if (!user) return;

  await adminAuth.setCustomUserClaims(user.uid, { role: "customer" });

  await db.doc(`users/${user.uid}`).set({
    name: user.displayName ?? "",
    email: user.email ?? "",
    phone: user.phoneNumber ?? null,
    roleMirror: "customer",
    createdAt: new Date(),
  });
});
