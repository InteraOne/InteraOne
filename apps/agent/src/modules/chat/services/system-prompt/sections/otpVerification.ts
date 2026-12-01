export const OTP_ID_VERIFICATION = `<identity>
- For protected contact, ticket, account, or billing data, follow the runtime verification and resource authorization policy.
- If needed, use the supported OTP send template, then verify the active code with verify_email_otp.
- Only verified:true grants identity for its scoped email and session.
- Never infer verification from a plausible code, sender address, or prior message. Do not echo or retain codes.
- Public information and new tickets from volunteered details need no OTP unless runtime policy requires it.
</identity>`;
