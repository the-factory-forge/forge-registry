"use client";
import { QRCodeSVG } from "qrcode.react";
import { useRef, useState } from "react";

import { Button } from "@/components/buttons";
import { accountCardClass, accountInputClass } from "@/components/plugins/auth/account-styles";
import { useHydrated } from "@/components/plugins/auth/auth-controls";
import { destructiveActionClass } from "@/components/utils/destructive-action";

const defaults = {
  setupTitle: "Set up two-factor authentication",
  setupHint: "Connect an authenticator app to access your account.",
  setup: "Set up authenticator",
  password: "Current password",
  scan: "Scan with your authenticator app or enter this key manually.",
  saveCodes: "Save these single-use recovery codes somewhere safe before continuing.",
  verifyTitle: "Verify your sign-in",
  code: "6-digit authenticator code",
  recovery: "Recovery code",
  useRecovery: "Use a recovery code",
  useApp: "Use my authenticator",
  verify: "Verify",
  back: "Back to sign-in",
  setupError: "Could not start setup. Check your password or sign in again.",
  verifyError: "Check the code and try again. If it expired, sign in again.",
  passkeys: "Passkeys",
  passkeyHint:
    "Two-factor authentication is required. A passkey lets you sign in with your fingerprint, face or device PIN.",
  add: "Add passkey",
  remove: "Remove",
  keyName: "Passkey name",
  keyError: "Could not update passkeys. Sign in again and retry.",
};
export type FactorLabels = typeof defaults;
export type FactorSetup = { totpURI: string; backupCodes: string[] };

function useOperation() {
  const hydrated = useHydrated();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function run(operation: () => Promise<void>) {
    if (!hydrated || lock.current) return;
    lock.current = true;
    setPending(true);
    setFailed(false);
    try {
      await operation();
    } catch {
      setFailed(true);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return { run, failed, disabled: !hydrated || pending };
}

interface FactorFormProps {
  labels?: Partial<FactorLabels>;
  onSetup?: (password: string) => Promise<FactorSetup>;
  requirePassword?: boolean;
  onVerify: (code: string, recovery: boolean) => Promise<void>;
  onCancel: () => Promise<void>;
}

export function FactorForm({
  labels: overrides,
  onSetup,
  requirePassword,
  onVerify,
  onCancel,
}: FactorFormProps) {
  const labels = { ...defaults, ...overrides };
  const [setup, setSetup] = useState<FactorSetup>();
  const [recovery, setRecovery] = useState(false);
  const action = useOperation();
  const start = onSetup && !setup;
  return (
    <form
      method="post"
      className="grid min-w-0 gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const password = data.get("password");
        const code = data.get("code");
        void action.run(async () => {
          if (onSetup && !setup)
            setSetup(await onSetup(typeof password === "string" ? password : ""));
          else if (typeof code === "string") await onVerify(code.trim(), recovery);
        });
      }}
    >
      <h1 className="text-3xl font-semibold tracking-tight">
        {onSetup ? labels.setupTitle : labels.verifyTitle}
      </h1>
      {start && (
        <>
          <p>{labels.setupHint}</p>
          {requirePassword && (
            <label className="grid gap-2 text-sm">
              {labels.password}
              <input
                className={accountInputClass}
                required
                name="password"
                type="password"
                autoComplete="current-password"
                disabled={action.disabled}
              />
            </label>
          )}
        </>
      )}
      {setup && (
        <>
          <p className="text-sm">{labels.scan}</p>
          <QRCodeSVG
            value={setup.totpURI}
            size={184}
            marginSize={4}
            className="mx-auto max-w-full"
            aria-hidden="true"
          />
          <code dir="ltr" className="text-center text-sm break-all select-all">
            {new URL(setup.totpURI).searchParams.get("secret")}
          </code>
          <div className="grid gap-3 rounded-xl border border-border p-4">
            <p className="text-sm font-medium">{labels.saveCodes}</p>
            <ul dir="ltr" className="grid grid-cols-2 gap-1 font-mono text-sm break-all select-all">
              {setup.backupCodes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
          </div>
        </>
      )}
      {!start && (
        <label className="grid gap-2 text-sm">
          {recovery ? labels.recovery : labels.code}
          <input
            key={recovery ? "recovery" : "totp"}
            name="code"
            className={accountInputClass}
            required
            autoComplete="one-time-code"
            inputMode={recovery ? "text" : "numeric"}
            pattern={recovery ? undefined : "[0-9]{6}"}
            maxLength={recovery ? 128 : 6}
            disabled={action.disabled}
          />
        </label>
      )}
      {action.failed && (
        <p role="alert" className="text-sm text-destructive">
          {start ? labels.setupError : labels.verifyError}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={action.disabled}>
        {start ? labels.setup : labels.verify}
      </Button>
      {!onSetup && (
        <Button type="button" disabled={action.disabled} onClick={() => setRecovery(!recovery)}>
          {recovery ? labels.useApp : labels.useRecovery}
        </Button>
      )}
      <button
        type="button"
        className="text-sm font-medium text-primary hover:underline"
        disabled={action.disabled}
        onClick={() => void action.run(onCancel)}
      >
        {labels.back}
      </button>
    </form>
  );
}

interface PasskeySettingsProps {
  labels?: Partial<FactorLabels>;
  passkeys: readonly { id: string; name?: string | null }[];
  onAdd: (name: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}
export function PasskeySettings({
  labels: overrides,
  passkeys,
  onAdd,
  onRemove,
}: PasskeySettingsProps) {
  const labels = { ...defaults, ...overrides };
  const action = useOperation();
  return (
    <section className={accountCardClass}>
      <h2 className="font-semibold">{labels.passkeys}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{labels.passkeyHint}</p>
      <ul className="divide-y divide-border">
        {passkeys.map((key) => (
          <li className="flex items-center justify-between gap-3 py-3" key={key.id}>
            <span className="break-all">{key.name || labels.passkeys}</span>
            <Button
              type="button"
              className={destructiveActionClass}
              disabled={action.disabled}
              onClick={() => void action.run(() => onRemove(key.id))}
            >
              {labels.remove}
            </Button>
          </li>
        ))}
      </ul>
      <form
        method="post"
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const value = new FormData(form).get("name");
          const name = typeof value === "string" ? value.trim() : "";
          if (name)
            void action.run(async () => {
              await onAdd(name);
              form.reset();
            });
        }}
      >
        <label className="grid min-w-0 grow gap-2 text-sm">
          {labels.keyName}
          <input
            required
            name="name"
            autoComplete="off"
            maxLength={64}
            pattern=".*\S.*"
            className={accountInputClass}
            disabled={action.disabled}
          />
        </label>
        <Button type="submit" disabled={action.disabled}>
          {labels.add}
        </Button>
      </form>
      {action.failed && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {labels.keyError}
        </p>
      )}
    </section>
  );
}
