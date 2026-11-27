import Link from "next/link";
import { CopyText } from "@/components/CopyText";
import { btnPrimary, card, h2 } from "@/components/ui";
import { MIN_INGREDIENTS, MIN_STEPS, PERKS } from "@/lib/domain/rewards";

export const metadata = {
  title: "About",
  description: "How Platter works: pick batch and fresh dishes, share the plan with your family, and shop from one tidy list scaled to who is eating.",
  openGraph: { title: "About Platter", description: "Plan the week in five minutes and shop from one tidy list." },
};

export default function AboutPage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <header className="max-w-2xl">
        <p className="text-sm text-muted">The short version</p>
        <h1 className="font-display text-3xl font-semibold">What’s for dinner? Sorted.</h1>
        <p className="mt-2 text-muted">Platter helps a household that cooks big on the weekend decide the week in about five minutes, then turns it into one tidy shopping list.</p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="grid gap-6 md:grid-rows-[auto_1fr]">
      <section className={`${card} grid content-start gap-3`} aria-labelledby="how">
        <h2 id="how" className={h2}>How it works</h2>
        <ol className="grid list-decimal gap-2 pl-5">
          <li><strong className="font-medium">Pick your batch dishes.</strong> Cook a big pot once and it covers several meals. Soups, stews and curries are stars here.</li>
          <li><strong className="font-medium">Add a few quick fresh meals</strong> for the busy days. No time to think? “Add suggestions” has your back.</li>
          <li><strong className="font-medium">Shop in store order.</strong> Quantities are scaled for who is eating, and diets get their own lines.</li>
          <li><strong className="font-medium">Share the plan</strong> with the family so nobody has to ask what’s for dinner.</li>
        </ol>
      </section>
      <section className={`${card} grid content-start gap-3`} aria-labelledby="share">
        <h2 id="share" className={h2}>Share a recipe, unlock the good stuff</h2>
        <p className="text-sm text-muted">Every recipe on Platter was added by someone who cooks. Add a complete one ({MIN_INGREDIENTS}+ ingredients and {MIN_STEPS}+ steps) and you earn a little something back, including stars next to your name:</p>
        <ul className="grid list-disc gap-1.5 pl-5 text-sm">
          {PERKS.map((p) => <li key={p.need}><strong className="font-medium">{p.need === 1 ? "1 recipe" : `${p.need} recipes`}:</strong> {p.label}</li>)}
        </ul>
        <p className="text-sm text-muted">Your recipes show your initials as the source. You can put your full name on them instead when you add one.</p>
        <Link href="/recipes/new" className={`${btnPrimary} justify-self-start`}>Add a recipe</Link>
      </section>
        </div>
        <div className="grid gap-6 md:grid-rows-[auto_1fr]">
      <section className={`${card} grid content-start gap-3`} aria-labelledby="ai">
        <h2 id="ai" className={h2}>Let an AI do the typing</h2>
        <p className="text-sm text-muted">Have a pile of recipes and no patience? Your AI assistant can add them for you, and it only ever acts as you, with a key you can switch off any time. It can read how your household eats (to plan sensibly) and draft a week’s menu when you ask, but it cannot touch your account or anyone else’s data.</p>
        <ol className="grid list-decimal gap-2 pl-5 text-sm">
          <li>Open <Link href="/settings#ai" className="underline">Account settings</Link> and create an access token. Copy it (it only shows once).</li>
          <li>Copy the guide below and paste it into your assistant’s chat.</li>
          <li>Paste the token too, then say what to add: “Add these three recipes to my Platter.”</li>
        </ol>
        <CopyText path="/skills.md" label="Copy the AI guide address" done="Guide address copied" />
        <p className="text-xs text-muted">The guide teaches your assistant the format and the manners: it will ask before bulk imports, rewrite methods in its own words and tell you about duplicates.</p>
      </section>
      <section className={`${card} grid content-start gap-2 text-sm`} aria-labelledby="care">
        <h2 id="care" className={h2}>Good to know</h2>
        <p><strong className="font-medium">Allergies:</strong> diet reminders are a helpful guess built from ingredient names. Please still read the label.</p>
        <p><strong className="font-medium">Your data:</strong> we keep only what the app needs, and you can delete your account whenever you like. <Link href="/privacy" className="underline">Read the privacy page</Link>.</p>
      </section>
        </div>
      </div>
    </div>
  );
}
