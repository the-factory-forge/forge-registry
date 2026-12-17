"use client";
import { Toast } from "@base-ui/react/toast";
import {
  ArrowBigUpDashIcon,
  ArrowRightIcon,
  FingerprintIcon,
  EyeIcon,
  EyeOffIcon,
  LoaderCircleIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentType } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { Button, IconButton } from "@/components/buttons";
import { Link, type LinkProps } from "@/components/link";
import { GoogleSignInButton, useAuthAction } from "@/components/plugins/auth/auth-controls";
import { loginLabels, type LoginLabels } from "@/components/plugins/auth/labels";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";

export {
  GoogleSignInButton,
  SignOutButton,
  useAuthAction,
  type AuthControlProps,
} from "@/components/plugins/auth/auth-controls";
export {
  FactorForm,
  PasskeySettings,
  type FactorLabels,
  type FactorSetup,
} from "@/components/plugins/auth/factors";
export type { LoginLabels } from "@/components/plugins/auth/labels";
export {
  AuthLayout,
  type AuthLayoutProps,
  type AuthLayoutLabels,
} from "@/components/plugins/auth/auth-layout";
export {
  ForgotPasswordForm,
  ResetPasswordForm,
  ChangePasswordForm,
  ChangePasswordPage,
  type ForgotPasswordFormProps,
  type ResetPasswordFormProps,
  type ChangePasswordFormProps,
  type ChangePasswordPageProps,
  type ChangePasswordValues,
} from "@/components/plugins/auth/password-forms";
export type { PasswordLabels } from "@/components/plugins/auth/password-labels";
export {
  AccessDeniedPage,
  type AccessDeniedPageProps,
  type AccessDeniedLabels,
} from "@/components/plugins/auth/access-denied-page";
export {
  AccountEmailChange,
  emailChangeLabels,
  type AccountEmailChangeProps,
} from "@/components/plugins/auth/account-email-change";
export {
  AccountPage,
  type AccountPageProps,
  type AccountTab,
} from "@/components/plugins/auth/account-page";
export {
  AccountSecurity,
  type AccountSecurityData,
  type AccountSecurityProps,
} from "@/components/plugins/auth/account-security";
export {
  AgentKeys,
  type AgentKey,
  type AgentKeysProps,
} from "@/components/plugins/auth/agent-keys";
export type { AccountLabels, SecurityLabels } from "@/components/plugins/auth/account-labels";
export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe: boolean;
}
export interface LoginFormProps {
  onSignIn: (credentials: LoginCredentials) => Promise<void>;
  defaultEmail?: string;
  /** Localized duration of a remembered session, for example "~7 days". */
  rememberMeDuration?: string;
  verificationStatus?: "success" | "error";
  enabled?: boolean;
  /** Recovery page that accepts the current email as an optional query parameter. */
  forgotPasswordHref?: string;
  onPasskeySignIn?: () => Promise<void>;
  onGoogleSignIn?: () => Promise<void>;
  labels?: Partial<LoginLabels>;
  className?: string;
  linkComponent?: ComponentType<LinkProps>;
}
const inputClass =
  "h-12 w-full rounded-lg border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 md:text-sm";

function recoveryHref(href: string, email: string) {
  if (!email) return href;
  const hashIndex = href.indexOf("#");
  const destination = hashIndex === -1 ? href : href.slice(0, hashIndex);
  const hash = href.slice(destination.length);
  const queryIndex = destination.indexOf("?");
  const path = queryIndex === -1 ? destination : destination.slice(0, queryIndex);
  const search = new URLSearchParams(queryIndex === -1 ? "" : destination.slice(queryIndex));
  search.set("email", email);
  return `${path}?${search}${hash}`;
}

export function LoginForm(props: LoginFormProps) {
  return (
    <ActionToastProvider>
      <LoginFormContent {...props} />
    </ActionToastProvider>
  );
}

function LoginFormContent({
  onSignIn,
  defaultEmail,
  rememberMeDuration,
  verificationStatus,
  enabled = true,
  forgotPasswordHref,
  onPasskeySignIn,
  onGoogleSignIn,
  labels: overrides,
  className,
  linkComponent: LoginLink = Link,
}: LoginFormProps) {
  const labels = { ...loginLabels, ...overrides };
  const toast = useActionToast();
  const { add } = Toast.useToastManager();
  const form = useRef<HTMLFormElement>(null);
  const verificationNotified = useRef(false);
  useEffect(() => {
    if (verificationStatus !== "success" || verificationNotified.current) return;
    verificationNotified.current = true;
    toast(labels.emailVerified);
  }, [verificationStatus, labels.emailVerified, toast]);
  const id = `factory-login-${useId()}`;
  const [email, setEmail] = useState<string>();
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const action = useAuthAction();
  const [method, setMethod] = useState<"password" | "google" | "passkey">("password");
  const { pending, failed } = action;
  const googlePending = pending && method === "google";
  const passwordFailed = failed && method === "password";
  const errorId = passwordFailed ? `${id}-error` : undefined;
  const duration = rememberMe ? rememberMeDuration : undefined;

  function notifyFailure(title: string) {
    if (form.current) add({ title, type: "error" });
  }

  return (
    <div className={cn("flex flex-col gap-7", className)}>
      <div>
        <p className="mb-3 text-xs font-semibold tracking-widest text-primary! uppercase">
          {labels.teamSpace}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {labels.welcomeBack}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground!">
          {labels.welcomeSubtitle}
        </p>
      </div>

      {!enabled && (
        <output className="rounded-xl border border-border bg-muted/50 p-4 text-sm">
          {labels.unavailable}
        </output>
      )}

      {verificationStatus === "error" && <ErrorBadge>{labels.verificationError}</ErrorBadge>}
      {passwordFailed && (
        <p id={errorId} hidden>
          {labels.loginError}
        </p>
      )}
      <form
        ref={form}
        onKeyDownCapture={submitFormOnShortcut}
        method="post"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const email = data.get("email");
          const password = data.get("password");
          if (typeof email !== "string" || typeof password !== "string") return;
          if (!enabled) return;
          void action.run(
            async () => {
              setMethod("password");
              await onSignIn({
                email: email.trim(),
                password,
                rememberMe: data.get("rememberMe") === "on",
              });
              setShowPassword(false);
            },
            () => notifyFailure(labels.loginError),
          );
        }}
        className="grid gap-5"
        aria-busy={pending}
      >
        <div className="grid gap-2">
          <label htmlFor={`${id}-email`}>{labels.email}</label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            defaultValue={defaultEmail}
            onChange={(event) => setEmail(event.currentTarget.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="name@example.com"
            className={inputClass}
            readOnly={action.disabled}
            disabled={action.disabled || !enabled}
            aria-describedby={errorId}
            required
          />
        </div>
        <div className="grid gap-2">
          <label htmlFor={`${id}-password`}>{labels.password}</label>
          <div className="relative">
            <input
              id={`${id}-password`}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              className={cn(inputClass, capsLock ? "pr-20" : "pr-12")}
              onKeyDown={(event) => setCapsLock(event.getModifierState("CapsLock"))}
              onKeyUp={(event) => setCapsLock(event.getModifierState("CapsLock"))}
              onClick={(event) => setCapsLock(event.getModifierState("CapsLock"))}
              onBlur={() => setCapsLock(false)}
              readOnly={action.disabled}
              disabled={action.disabled || !enabled}
              aria-describedby={
                [errorId, capsLock && `${id}-caps-lock`].filter(Boolean).join(" ") || undefined
              }
              required
            />
            <output
              id={`${id}-caps-lock`}
              htmlFor={`${id}-password`}
              title={capsLock ? labels.capsLockOn : undefined}
              className="absolute inset-y-0 right-12 flex items-center text-primary"
            >
              {capsLock && (
                <>
                  <ArrowBigUpDashIcon className="mx-2 size-4" aria-hidden="true" />
                  <span className="sr-only">{labels.capsLockOn}</span>
                </>
              )}
            </output>
            <IconButton
              variant="plain"
              onClick={() => setShowPassword(!showPassword)}
              disabled={action.disabled || !enabled}
              label={showPassword ? labels.hidePassword : labels.showPassword}
              aria-controls={`${id}-password`}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-lg text-muted-foreground! hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-disabled:cursor-not-allowed"
            >
              {showPassword ? (
                <EyeOffIcon className="size-4" aria-hidden="true" />
              ) : (
                <EyeIcon className="size-4" aria-hidden="true" />
              )}
            </IconButton>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2 text-muted-foreground!">
            <input
              type="checkbox"
              name="rememberMe"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              aria-labelledby={`${id}-remember-me`}
              aria-describedby={duration ? `${id}-remember-me-duration` : undefined}
              className="size-4 shrink-0 accent-primary"
              disabled={action.disabled || !enabled}
            />
            <span>
              <span id={`${id}-remember-me`}>{labels.rememberMe}</span>
              {duration && (
                <>
                  {" "}
                  <span id={`${id}-remember-me-duration`}>({duration})</span>
                </>
              )}
            </span>
          </label>
          {forgotPasswordHref && (
            <LoginLink
              href={recoveryHref(forgotPasswordHref, (email ?? defaultEmail ?? "").trim())}
              className="font-medium text-primary hover:underline"
            >
              {labels.forgotPassword}
            </LoginLink>
          )}
        </div>
        <Button
          variant="primary"
          type="submit"
          className="h-12 w-full rounded-lg"
          disabled={action.disabled || !enabled}
        >
          {pending && method === "password" ? <LoaderCircleIcon className="animate-spin" /> : null}
          {pending && method === "password" ? labels.signingIn : labels.signIn}
          {!pending && <ArrowRightIcon className="size-4" />}
        </Button>
      </form>

      {(onGoogleSignIn || onPasskeySignIn) && (
        <>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {labels.orDivider}
            <span className="h-px flex-1 bg-border" />
          </div>
          {onPasskeySignIn && (
            <Button
              type="button"
              className="h-12 w-full rounded-lg"
              disabled={action.disabled || !enabled}
              onClick={() =>
                void action.run(
                  async () => {
                    setMethod("passkey");
                    await onPasskeySignIn();
                  },
                  () => notifyFailure(labels.passkeyError),
                )
              }
            >
              {pending && method === "passkey" ? (
                <LoaderCircleIcon className="animate-spin" />
              ) : (
                <FingerprintIcon />
              )}
              {labels.continuePasskey}
            </Button>
          )}
          {onGoogleSignIn && (
            <GoogleSignInButton
              className="w-full"
              label={labels.continueGoogle}
              pendingLabel={labels.connectingGoogle}
              pending={googlePending}
              disabled={action.disabled || !enabled}
              onClick={() =>
                void action.run(
                  async () => {
                    setMethod("google");
                    await onGoogleSignIn();
                  },
                  () => notifyFailure(labels.googleError),
                )
              }
            />
          )}
        </>
      )}
      <p className="border-t border-border pt-6 text-sm leading-relaxed text-muted-foreground!">
        {labels.contactAdmin}
      </p>
    </div>
  );
}

export { AgentKeyDuration } from "./agent-key-duration";
