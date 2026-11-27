import Link from "next/link";
import { Submit } from "@/components/Submit";
import { cookies } from "next/headers";
import { Check, Lock } from "lucide-react";
import { getFamily } from "@/lib/server/queries";
import { currentUserOrNull, requireUser } from "@/lib/server/session";
import { isAdminEmail } from "@/lib/server/admin";
import { setTheme } from "@/app/actions/account";
import { AccountForm } from "@/components/AccountForm";
import { DeleteAccountForm, PasswordForm } from "@/components/SecurityForms";
import { CopyGuide, CopyText } from "@/components/CopyText";
import { TokenManager } from "@/components/TokenManager";
import { listTokens } from "@/lib/server/api-auth";
import { contributionCount } from "@/lib/server/rewards";
import { MIN_INGREDIENTS, MIN_STEPS, nextStar, PERKS, starsFor } from "@/lib/domain/rewards";
import { Stars } from "@/components/Stars";
import { btnOutline, btnPrimary, card, h2 } from "@/components/ui";

export const metadata = { title: "Account settings", robots: { index: false, follow: false } };

const THEMES = [["system", "System"], ["light", "Light"], ["dark", "Dark"]] as const;

export default async function SettingsPage() {
  const viewer = await requireUser();
  const viewerEmail = (await currentUserOrNull())?.email;
  const jar = await cookies();
  const [fam, tokens, shared] = await Promise.all([getFamily(viewer.familyId), listTokens(viewer.userId), contributionCount(viewer.userId)]);
  const current = jar.get("theme")?.value ?? "system";
  const stars = starsFor(shared);
  const next = nextStar(shared);
  return (
    <div className="grid max-w-5xl gap-6">
      <h1 className="font-display text-3xl font-semibold">Account settings</h1>
      {isAdminEmail(viewerEmail) && <Link href="/admin" className={`${btnOutline} justify-self-start`}>Reported recipes</Link>}
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid gap-6 md:grid-rows-[auto_1fr]">
      <section className={`${card} grid content-start gap-4`} aria-labelledby="acc">
        <h2 id="acc" className={h2}>Account</h2>
        <p className="flex items-center gap-2 text-sm text-muted">Signed in as <strong className="font-medium text-ink">{viewer.name}</strong> <Stars count={stars} /></p>
        <AccountForm name={viewer.name} weekStartDay={fam.weekStartDay} />
      </section>
      <section id="appearance" className={`${card} grid content-start gap-4`} aria-labelledby="look">
        <h2 id="look" className={h2}>Appearance</h2>
        <div className="flex flex-wrap gap-2">
          {THEMES.map(([value, text]) => (
            <form key={value} action={setTheme}>
              <input type="hidden" name="theme" value={value} />
              <Submit className={current === value ? btnPrimary : btnOutline} aria-pressed={current === value}>{text}</Submit>
            </form>
          ))}
        </div>
      </section>
      </div>
      <section className={`${card} grid content-start gap-4`} aria-labelledby="rewards">
        <h2 id="rewards" className={h2}>Thank-you perks</h2>
        <p className="text-sm text-muted">
          Every complete recipe you add ({MIN_INGREDIENTS}+ ingredients and {MIN_STEPS}+ steps), by hand or through an AI helper, makes planning easier for everyone. Thank you! Here is what you get back:
        </p>
        <ul className="grid gap-1.5 text-sm">
          {PERKS.map((p) => (
            <li key={p.need} className="flex items-start gap-2">
              <span className="grid size-5 shrink-0 place-items-center">{shared >= p.need ? <Check className="size-4 text-olive" aria-hidden /> : <Lock className="size-4 text-muted" aria-hidden />}</span>
              <span className={shared >= p.need ? "" : "text-muted"}><strong className="font-medium">{p.need === 1 ? "1 recipe" : `${p.need} recipes`}:</strong> {p.label}</span>
            </li>
          ))}
        </ul>
        <div className="grid gap-1.5">
          <p className="flex flex-wrap items-center gap-2 text-sm"><strong className="font-semibold">{shared}</strong> {shared === 1 ? "recipe" : "recipes"} shared <Stars count={stars} />{next ? <span className="text-muted">· {next.remaining} more for star {next.stars}</span> : <span className="text-muted">· all four stars, wow</span>}</p>
          {next && <div className="h-2 overflow-hidden rounded-full bg-t-grey" aria-hidden><div className="h-full bg-olive" style={{ width: `${Math.min(100, (shared / next.need) * 100)}%` }} /></div>}
        </div>
        <Link href="/recipes/new" className={`${btnOutline} justify-self-start`}>Add a recipe</Link>
      </section>
      <section className={`${card} grid content-start gap-4`} aria-labelledby="ai">
        <h2 id="ai" className={h2}>AI helper access</h2>
        <p className="text-sm text-muted">
          Let an assistant like Claude do the typing. It acts as you with a token you create here, and can add recipes and, when you ask, draft your weekly menu or update your household settings. It cannot touch your password, account or anyone else’s data. Revoke a token whenever you like.
        </p>
        <ol className="grid list-decimal gap-2 pl-5 text-sm">
          <li>Create a token below and copy it (it only shows once).</li>
          <li>Copy the guide and paste it into your assistant’s chat.</li>
          <li>Paste the token too, then say what to add: “Add these three recipes to my Platter.”</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <CopyGuide label="Copy the AI guide" />
          <CopyText path="/skills.md" label="Copy the guide address" done="Address copied" />
        </div>
        <p className="text-xs text-muted">The guide teaches your assistant the format and the manners: it asks before bulk imports, rewrites methods in its own words and tells you about duplicates. If your assistant cannot open links, paste the guide itself. It also needs internet access to reach Platter.</p>
        <TokenManager tokens={tokens} />
      </section>
      <div className="grid gap-6 md:grid-rows-[auto_1fr]">
      <section className={`${card} grid content-start gap-4`} aria-labelledby="pw">
        <h2 id="pw" className={h2}>Password</h2>
        <PasswordForm />
      </section>
      <section className={`${card} grid content-start gap-4`} aria-labelledby="dl">
        <h2 id="dl" className={h2}>Download my data</h2>
        <p className="text-sm text-muted">One file with your recipes, plans, household, favourites and everything else we store about you and your family.</p>
        <a href="/api/export" className={`${btnOutline} justify-self-start`}>Download (JSON)</a>
      </section>
      <section className={`${card} grid content-start gap-4`} aria-labelledby="del">
        <h2 id="del" className={h2}>Delete account</h2>
        <DeleteAccountForm />
        <p className="text-xs text-muted">What we keep and why: <Link href="/privacy" className="underline">privacy</Link>.</p>
      </section>
      </div>
    </div>
    </div>
  );
}
