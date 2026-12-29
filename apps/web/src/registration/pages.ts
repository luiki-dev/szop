// Purpose: puts all the registration pages into one file of the build, loaded
// only when one of them is opened.
// Logic: none.
// Exports: `RegisterPage`, `ResendPage`, `SentPage`, `LoginPage`, `VerifyPage`
// and the three pages of a forgotten password, loaded by routes.tsx.

// The one chunk of the registration pages; the routes import it lazily.
export { RegisterPage } from "./register-page.tsx";
export { ResendPage } from "./resend-page.tsx";
export { SentPage } from "./sent-page.tsx";
export { LoginPage } from "./login-page.tsx";
export { VerifyPage } from "./verify-page.tsx";
export { ForgotPasswordPage } from "./forgot-password-page.tsx";
export { ForgotSentPage } from "./forgot-sent-page.tsx";
export { ResetPasswordPage } from "./reset-password-page.tsx";
