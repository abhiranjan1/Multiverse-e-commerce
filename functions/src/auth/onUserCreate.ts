import * as functionsV1 from "firebase-functions/v1";
import { auth as adminAuth, db } from "../lib/admin";

/**
 * Replaces backend/src/modules/auth (signup route + bcrypt hash + JWT mint).
 * Firebase Auth now owns password hashing + sign-in; this trigger fires
 * right after account creation, sets the default 'customer' custom claim,
 * and creates the matching users/{uid} profile doc so firestore.rules'
 * request.auth.token.role is populated on next sign-in.
 *
 * NOT a `beforeUserCreated` blocking function (v2/identity) — that requires
 * the project to be upgraded to GCIP (Identity Platform), which this
 * project isn't, and `firebase deploy` outright rejected it: "Blocking
 * Functions may only be configured for GCIP projects" (HTTP 400). The
 * classic v1 `functions.auth.user().onCreate` trigger below has no such
 * requirement and needs no explicit region call — v1 auth triggers aren't
 * regionable the way v2 functions are, so this always runs in us-central1
 * regardless of setGlobalOptions.
 *
 * Trade-off versus the blocking version: this runs *after* signup rather
 * than before/during it, so there's a brief window where the new user's ID
 * token doesn't have the role claim yet. web/lib/api.ts's claimsFor()
 * already defaults an absent `role` claim to "customer" — exactly this
 * trigger's result — so a signup that reads its own claims before this
 * trigger finishes still ends up with the correct value either way.
 */
export const onUserCreate = functionsV1.auth.user().onCreate(async (user) => {
  await adminAuth.setCustomUserClaims(user.uid, { role: "customer" });

  await db.doc(`users/${user.uid}`).set({
    name: user.displayName ?? "",
    email: user.email ?? "",
    phone: user.phoneNumber ?? null,
    roleMirror: "customer",
    createdAt: new Date(),
  });
});
