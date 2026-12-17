import { beforeUserCreated } from "firebase-functions/v2/identity";
import { db } from "../lib/admin";

/**
 * Replaces backend/src/modules/auth (signup route + bcrypt hash + JWT mint).
 * Firebase Auth now owns password hashing + sign-in; this blocking trigger
 * fires before account creation completes, sets the default 'customer'
 * custom claim, and creates the matching users/{uid} profile doc so
 * firestore.rules' request.auth.token.role is populated on first sign-in.
 *
 * Custom claims MUST be returned from the handler (BeforeCreateResponse),
 * not set via adminAuth.setCustomUserClaims(user.uid, ...) — the Auth user
 * record doesn't exist yet at this point in the beforeUserCreated
 * lifecycle, so that call throws auth/user-not-found and would abort every
 * signup (a blocking-function's thrown error blocks account creation).
 */
export const onUserCreate = beforeUserCreated(async (event) => {
  const user = event.data;
  if (!user) return { customClaims: { role: "customer" } };

  await db.doc(`users/${user.uid}`).set({
    name: user.displayName ?? "",
    email: user.email ?? "",
    phone: user.phoneNumber ?? null,
    roleMirror: "customer",
    createdAt: new Date(),
  });

  return { customClaims: { role: "customer" } };
});
