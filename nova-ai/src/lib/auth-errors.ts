/** Rewrites Supabase's error codes as something the person can act on. */
export function authMessage(error: { code?: string; message: string; status?: number }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "That email and password don't match. Check them, or reset your password.";
    case "email_not_confirmed":
      return "Confirm your email first. We sent you a link when you signed up.";
    case "user_already_exists":
    case "email_exists":
      return "There's already an account with that email. Sign in instead.";
    case "weak_password":
      return "Choose a stronger password, with at least 8 characters.";
    case "same_password":
      return "Choose a password you haven't used here before.";
    case "user_banned":
      return "This account is suspended. Contact support if you think that's a mistake.";
    case "signup_disabled":
      return "Sign-ups are closed at the moment.";
    case "email_address_invalid":
      return "That email address doesn't look right.";
    case "over_email_send_rate_limit":
      return "We've sent several emails already. Wait a few minutes, then try again.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again.";
  }
  if (error.status === 429) return "Too many attempts. Wait a few minutes, then try again.";
  if (/fetch|network/i.test(error.message)) return "Couldn't connect. Check your internet and try again.";
  return "That didn't work. Please try again in a moment.";
}
