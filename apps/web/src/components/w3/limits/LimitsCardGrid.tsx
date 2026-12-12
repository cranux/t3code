import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import { normalizeProviderAccentColor } from "@t3tools/client-runtime/state/provider-instance-display";
import { refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
import {
  type LimitAccount,
  type LimitPool,
  type LimitPoolWindow,
  type LimitPresentations,
  remainingPercent,
} from "@t3tools/shared/usageLimits";
import { formatDuration, formatResetsIn, limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { T, Var, part, plural, useGT, useLocale, useMessages } from "gt-react";
import { CircleAlertIcon, CircleArrowDownIcon, CircleCheckIcon, TicketIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

import { cn } from "../../../lib/utils";
import { serverEnvironment } from "../../../state/server";
import { useAtomCommand } from "../../../state/use-atom-command";
import { ProviderInstanceIcon, providerLogoColor } from "../../chat/ProviderInstanceIcon";
import { providerClients } from "../../settings/providerDriverMeta";
import { RedactedSensitiveText } from "../../settings/RedactedSensitiveText";
import { PopoverTrigger, type PopoverCreateHandle } from "../../ui/popover";
import { SharedTooltipTrigger } from "../../ui/shared-tooltip";
import { ResetCreditDialog, useResetCredit } from "../../usage/UsageLimits";
import { quotaTone } from "../quota/modelQuota";
import { quotaWindowLabel } from "../quota/modelQuotaWindows";
import {
  type LimitCard,
  type LimitCardEntry,
  type LimitCardSection,
  limitCardSections,
  meterColors,
  windowlessLimitAccounts,
} from "./limitsCards";
import "./limitsMeter.css";

/** Mirrors the pooled view's segment payload so both share its one popover. */
interface LimitCardPayload {
  readonly account: LimitAccount;
  readonly window: ServerProviderUsageWindow;
  readonly reset: LimitPoolWindow["resets"][number] | undefined;
  readonly redeem: ReturnType<typeof useResetCredit> | null;
}

type LimitPopover = ReturnType<typeof PopoverCreateHandle<LimitCardPayload>>;
type Redeem = ReturnType<typeof useResetCredit> | null;

const TONE_ICON = {
  ok: CircleCheckIcon,
  warning: CircleArrowDownIcon,
  error: CircleAlertIcon,
} as const;

/** Mono logos (black in light, white in dark) get a graphite card; colored ones their own hue. */
const MONO_CARD_COLOR = "#1c1c21";

function cardStyle(account: LimitAccount): CSSProperties {
  const base =
    normalizeProviderAccentColor(account.accentColor) ??
    providerLogoColor(account.driver) ??
    (providerClients.get(account.driver)?.icon || isMonoLogo(account.driver)
      ? MONO_CARD_COLOR
      : meterColors(account.driver, undefined)[0]);
  return { "--w3-card": base } as CSSProperties;
}

const isMonoLogo = (driver: LimitAccount["driver"]) =>
  driver === "codex" || driver === "openai" || driver === "anthropic";

const providerLabel = (driver: LimitAccount["driver"]) =>
  providerClients.get(driver)?.label ?? String(driver);

const windowSurface =
  "cursor-pointer text-start text-white outline-none transition-colors motion-reduce:transition-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset data-popup-open:bg-white/10";

/** On the colored card the status sits on a white disc, its glyph carrying the tone. */
const TONE_GLYPH: Record<NonNullable<ReturnType<typeof quotaTone>> | "ok", string> = {
  ok: "[&>path]:stroke-emerald-600",
  warning: "[&>path]:stroke-amber-600",
  error: "[&>line]:stroke-red-600",
};

interface WindowProps {
  readonly account: LimitAccount;
  readonly accountLabel: string;
  readonly entry: LimitCardEntry;
  readonly now: number;
  readonly redeem: Redeem;
  readonly popover: LimitPopover;
}

/** Each window opens the pooled view's popover, which holds the details and the reset redeem. */
function LimitWindowTrigger({
  account,
  accountLabel,
  entry,
  now,
  redeem,
  popover,
  className,
  children,
}: WindowProps & { readonly className: string; readonly children: ReactNode }) {
  const gt = useGT();
  const m = useMessages();
  const ariaLabel = [
    accountLabel,
    gt`${{ label: entry.label }}: ${{ remaining: remainingPercent(entry.window) }}% left`,
    formatResetsIn(entry.window, now, m),
    entry.description,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <PopoverTrigger
      handle={popover}
      payload={{ account, window: entry.window, reset: entry.reset, redeem }}
      openOnHover
      render={
        <button type="button" aria-label={ariaLabel} className={cn(windowSurface, className)} />
      }
    >
      {children}
    </PopoverTrigger>
  );
}

function SecondaryRow(props: WindowProps) {
  const locale = useLocale();
  const m = useMessages();
  const { window } = props.entry;
  const reset = formatResetsIn(window, props.now, m, "refill");
  return (
    <LimitWindowTrigger
      {...props}
      className="-mx-2 grid w-[calc(100%+1rem)] gap-1.5 rounded-xl px-2 py-1.5"
    >
      <span className="flex items-baseline justify-between gap-2 text-xs">
        <span className="min-w-0 wrap-anywhere text-white/85">
          {quotaWindowLabel(window, locale, m)}
        </span>
        <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
          {reset ? <span className="text-3xs text-white/70">{reset}</span> : null}
          <strong className="font-semibold">{remainingPercent(window)}%</strong>
        </span>
      </span>
      <span aria-hidden className="block h-1 w-full rounded-full bg-white/20">
        <span
          className="block h-full rounded-full bg-white/90"
          style={{ width: `${remainingPercent(window)}%` }}
        />
      </span>
    </LimitWindowTrigger>
  );
}

function MainReading(props: WindowProps) {
  const locale = useLocale();
  const m = useMessages();
  const { window } = props.entry;
  const remaining = remainingPercent(window);
  const tone = quotaTone(remaining) ?? "ok";
  const ToneIcon = TONE_ICON[tone];
  const reset = formatResetsIn(window, props.now, m);
  return (
    <div className="mt-2 grid justify-items-start gap-1">
      <div className="flex items-center gap-2">
        <LimitWindowTrigger {...props} className="-ms-2 rounded-2xl px-2 py-1">
          <span className="flex items-baseline gap-1">
            <T context="usage limit remaining">
              <span className="text-4xl leading-none font-semibold tracking-tight tabular-nums">
                <Var>{remaining}</Var>
              </span>
              <span className="text-sm text-white/75">% left</span>
            </T>
          </span>
        </LimitWindowTrigger>
      </div>
      <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
        <ToneIcon
          aria-hidden
          className={cn(
            "size-4.5 shrink-0 fill-white stroke-white [&>circle]:stroke-white",
            TONE_GLYPH[tone],
          )}
        />
        <span className="min-w-0 wrap-anywhere">
          {quotaWindowLabel(window, locale, m)}
          {reset ? <span className="tabular-nums"> · {reset}</span> : null}
        </span>
      </p>
    </div>
  );
}

/** Time since `at`, re-rendering only when the shown unit would change: each second for the first minute. */
function useElapsedSince(at: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer advances this label's clock; nothing else on the page ticks
  useEffect(() => {
    if (at === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const elapsed = Math.max(0, Date.now() - at);
      const unit = elapsed < 60_000 ? 1000 : elapsed < 3_600_000 ? 60_000 : 3_600_000;
      timer = setTimeout(
        () => {
          setNow(Date.now());
          schedule();
        },
        unit - (elapsed % unit),
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [at]);
  return at === null ? null : Math.max(0, now - at);
}

/**
 * The card's sync status in its top corner: a breathing dot and how long ago the limits were
 * read. Clicking it asks every environment the account reports from to re-read its providers,
 * the same refresh the page's own button runs, so cards sharing an environment update together.
 */
function SyncStatus({
  account,
  onRefreshed,
}: {
  readonly account: LimitAccount;
  readonly onRefreshed: () => void;
}) {
  const gt = useGT();
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });
  const [busy, setBusy] = useState(false);
  const checkedAt = account.limits.checkedAt ? Date.parse(account.limits.checkedAt) : NaN;
  const elapsed = useElapsedSince(Number.isFinite(checkedAt) ? checkedAt : null);
  const refresh = () => {
    if (busy) return;
    setBusy(true);
    void Promise.allSettled(
      account.environments.map(({ environmentId }) =>
        refreshUsageLimits(environmentId, () => refreshProviders({ environmentId, input: {} })),
      ),
    ).finally(() => {
      setBusy(false);
      onRefreshed();
    });
  };
  const seconds = elapsed === null ? null : Math.floor(elapsed / 1000);
  const minutes = Math.floor((seconds ?? 0) / 60);
  const hours = Math.floor((seconds ?? 0) / 3600);
  const status = busy
    ? gt`Syncing…`
    : seconds === null
      ? gt`Not synced`
      : seconds < 60
        ? gt`Synced ${plural({ count: seconds }, { one: part`${{ count: seconds }} second`, other: part`${{ count: seconds }} seconds` })} ago`
        : seconds < 3600
          ? gt`Synced ${plural({ count: minutes }, { one: part`${{ count: minutes }} minute`, other: part`${{ count: minutes }} minutes` })} ago`
          : gt`Synced ${plural({ count: hours }, { one: part`${{ count: hours }} hour`, other: part`${{ count: hours }} hours` })} ago`;
  const action = gt`Refresh usage`;
  return (
    <SharedTooltipTrigger
      label={action}
      render={
        <button
          type="button"
          aria-label={`${status} · ${action}`}
          aria-busy={busy}
          disabled={busy}
          onClick={refresh}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-black/20 py-1 ps-2 pe-2.5 backdrop-blur-sm text-2xs font-medium whitespace-nowrap text-white/85 tabular-nums ring-1 ring-white/15 ring-inset transition-colors outline-none hover:bg-black/25 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-default motion-reduce:transition-none"
        />
      }
    >
      <span
        aria-hidden
        data-w3-limits-sync-dot={busy ? "busy" : "ok"}
        className="relative size-1.5 shrink-0 rounded-full"
      />
      {status}
    </SharedTooltipTrigger>
  );
}

/**
 * The membership-card backdrop: the provider's logo as a white halftone bitmap on the right,
 * faded in from the left so the reading sits on plain color (limitsMeter.css). Two dot grids,
 * offset by half a cell, breathe out of phase.
 */
function CardArt({
  driver,
  label,
}: {
  readonly driver: LimitAccount["driver"];
  readonly label: string;
}) {
  const logo = (grid: "a" | "b") => (
    <span data-w3-limits-card-dots={grid} className="absolute inset-0">
      <ProviderInstanceIcon
        driverKind={driver}
        displayName={label}
        indicatorBackground="transparent"
        className="size-full"
        iconClassName="size-full"
      />
    </span>
  );
  return (
    <span
      aria-hidden
      data-w3-limits-card-art
      className="pointer-events-none absolute inset-0 -z-10"
    >
      <span className="absolute -end-12 top-1/2 size-72 -translate-y-1/2 -rotate-12">
        {logo("a")}
        {logo("b")}
      </span>
    </span>
  );
}

function AccountHeading({
  account,
  generic,
  named,
}: {
  readonly account: LimitAccount;
  readonly generic: string;
  readonly named: boolean;
}) {
  const gt = useGT();
  if (named) return account.displayName;
  if (account.email) {
    return (
      <RedactedSensitiveText
        value={account.email}
        ariaLabel={gt`Toggle account email visibility`}
        revealTooltip={gt`Click to reveal email`}
        hideTooltip={gt`Click to hide email`}
        className="text-xs"
      />
    );
  }
  return generic;
}

/** One subscription as a membership card in its provider's color: the reading, then its other windows under glass. */
function LimitTile({
  card,
  now,
  showEnvironment,
  popover,
  redeem,
  onRefreshed,
}: {
  readonly card: LimitCard;
  readonly now: number;
  readonly showEnvironment: boolean;
  readonly popover: LimitPopover;
  readonly redeem: Redeem;
  readonly onRefreshed: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { account, main, rest } = card;
  const providerName = providerLabel(account.driver);
  const generic = card.number === null ? gt`Account` : gt`Account ${{ number: card.number }}`;
  const named = Boolean(account.displayName) && account.displayName !== providerName;
  const accountLabel = named && account.displayName ? account.displayName : generic;
  const scope = showEnvironment
    ? account.environments.map((environment) => environment.label).join(", ")
    : null;
  const meta = [account.plan, scope || account.sourceLabel].filter(Boolean).join(" · ");
  const showAccount = named || Boolean(account.email) || card.number !== null;
  const credits = account.limits.resetCredits?.availableCount ?? 0;
  const windowProps = { account, accountLabel, now, redeem, popover };
  return (
    <article
      data-w3-limits-card
      className="group/limit-card relative isolate flex h-full min-w-0 overflow-hidden rounded-3xl border border-white/10 p-5 text-white"
      style={cardStyle(account)}
    >
      <CardArt driver={account.driver} label={providerName} />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex min-w-0 items-center gap-2 text-white/90">
          <ProviderInstanceIcon
            driverKind={account.driver}
            displayName={providerName}
            indicatorBackground="transparent"
            className="size-5 brightness-0 invert"
            iconClassName="size-4.5"
          />
          <h3 className="min-w-0 truncate text-base font-medium">{providerName}</h3>
          <span className="ms-auto">
            <SyncStatus account={account} onRefreshed={onRefreshed} />
          </span>
        </header>
        {showAccount || meta ? (
          <p className="mt-0.5 ms-7 text-xs wrap-anywhere text-white/75">
            {showAccount ? (
              <span className="text-white/90">
                <AccountHeading account={account} generic={generic} named={named} />
              </span>
            ) : null}
            {showAccount && meta ? " · " : null}
            {meta}
          </p>
        ) : null}
        {main ? (
          <MainReading entry={main} {...windowProps} />
        ) : (
          <p className="mt-3 rounded-2xl border border-dashed border-white/35 p-3 text-xs text-white/85">
            {limitsNotice(account.limits, m) ?? gt`No limits reported.`}
          </p>
        )}
        {rest.length > 0 ? (
          <div
            data-w3-limits-glass
            className="mt-3 flex flex-col rounded-2xl border border-white/30 bg-white/15 px-3 py-1.5 backdrop-blur-md"
          >
            {rest.map((entry) => (
              <SecondaryRow key={entry.key} entry={entry} {...windowProps} />
            ))}
          </div>
        ) : null}
        {credits > 0 || account.limits.zeroSpendCap ? (
          <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-2xs text-white/80">
            {credits > 0 ? (
              <span className="inline-flex items-center gap-1">
                <TicketIcon className="size-3.5" aria-hidden />
                {gt`${plural({ count: credits }, { one: part`${{ count: credits }} reset credit banked`, other: part`${{ count: credits }} reset credits banked` })}`}
              </span>
            ) : null}
            {account.limits.zeroSpendCap ? <span>{gt`$0 cap`}</span> : null}
          </p>
        ) : null}
        {redeem?.busy || redeem?.status ? (
          <p role="status" className="mt-2 text-2xs wrap-anywhere text-white/85">
            {redeem.busy ? gt`Using reset credit…` : redeem.status}
          </p>
        ) : null}
      </div>
    </article>
  );
}

/** The confirm is a sibling of the tile, outside the shared popover, which stacks above dialogs. */
function RedeemableTile({
  redeemAt,
  ...props
}: Omit<Parameters<typeof LimitTile>[0], "redeem"> & {
  readonly redeemAt: NonNullable<LimitAccount["redeem"]>;
}) {
  const redeem = useResetCredit(redeemAt.environmentId);
  return (
    <>
      <LimitTile {...props} redeem={redeem} />
      <ResetCreditDialog
        open={redeem.confirming}
        onOpenChange={redeem.setConfirming}
        choice={redeem.choice}
        onConfirm={() => void redeem.redeem()}
        disabled={!redeem.canManageProviders}
      />
    </>
  );
}

/** A provider with several accounts shows when the next one refills, above the cards. */
function PooledRefill({
  section,
  now,
}: {
  readonly section: LimitCardSection;
  readonly now: number;
}) {
  const m = useMessages();
  const reset = section.headline?.pooled ? section.headline.reset : null;
  if (!reset) return null;
  return (
    <p className="ms-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-foreground">
      {providerLabel(section.driver)}
      <span className="text-xs font-normal text-muted-foreground tabular-nums">
        <T context="usage limit refill">
          <span className="font-medium text-foreground">
            ↻ +<Var>{reset.restoresPercent}</Var>%
          </span>{" "}
          in <Var>{formatDuration(reset.at - now, m)}</Var>
        </T>
      </span>
    </p>
  );
}

/** W3 Limits dashboard: one membership card per subscription. */
export function LimitsCardGrid({
  pools,
  presentations,
  now: pageNow,
  popover,
}: {
  readonly pools: readonly LimitPool[];
  readonly presentations: LimitPresentations;
  readonly now: number;
  readonly popover: LimitPopover;
}) {
  const m = useMessages();
  // A card's own refresh advances the clock its countdowns read, as the page's refresh does.
  const [refreshedAt, setRefreshedAt] = useState(0);
  const now = Math.max(pageNow, refreshedAt);
  const onRefreshed = () => setRefreshedAt(Date.now());
  const windowless = windowlessLimitAccounts(
    presentations,
    pools.flatMap((pool) => pool.accounts),
  );
  const sections = limitCardSections(pools, windowless, now, m);
  if (sections.length === 0) return null;
  const showEnvironment = presentations.size > 1;
  return (
    <div className="@container/limits flex flex-col gap-3">
      {sections.map((section) => (
        <PooledRefill key={section.driver} section={section} now={now} />
      ))}
      <div className="grid grid-cols-1 gap-4 @min-[34rem]/limits:grid-cols-2 @min-[62rem]/limits:grid-cols-3">
        {sections.flatMap((section) =>
          section.cards.map((card) =>
            card.account.redeem ? (
              <RedeemableTile
                key={card.account.key}
                redeemAt={card.account.redeem}
                card={card}
                now={now}
                showEnvironment={showEnvironment}
                popover={popover}
                onRefreshed={onRefreshed}
              />
            ) : (
              <LimitTile
                key={card.account.key}
                card={card}
                now={now}
                showEnvironment={showEnvironment}
                popover={popover}
                redeem={null}
                onRefreshed={onRefreshed}
              />
            ),
          ),
        )}
      </div>
    </div>
  );
}
