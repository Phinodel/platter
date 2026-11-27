import { card } from "@/components/ui";

export const metadata = { title: "Privacy", description: "What Platter stores, why, who handles it, how long it is kept, and how to download or delete your data." };

const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
const operator = process.env.NEXT_PUBLIC_OPERATOR_NAME;
const UPDATED = "25 November 2026";

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="font-display text-lg font-semibold">{children}</h2>;

export default function PrivacyPage() {
  return (
    <article className={`${card} mx-auto grid max-w-2xl gap-4 text-sm leading-relaxed`}>
      <header>
        <h1 className="font-display text-3xl font-semibold">Privacy</h1>
        <p className="text-muted">Last updated {UPDATED}</p>
      </header>
      <p>Platter is a small meal planner. This page says what it stores, why, who handles it and how long it stays, in plain words. If something here is unclear, ask.</p>

      <H2>Who is responsible</H2>
      <p>
        {operator ? <>Platter is run by <strong>{operator}</strong>, who decides what is stored and why (the “data controller” in European law).</> : <>Platter is run by one person, who decides what is stored and why (the “data controller” in European law).</>}{" "}
        {contact ? <>You can reach them at <a className="underline" href={`mailto:${contact}`}>{contact}</a>.</> : <>The contact address is shown here once it is set up.</>}
      </p>

      <H2>What we store, and why</H2>
      <ul className="grid list-disc gap-1 pl-5">
        <li><strong>Your account:</strong> name, email address and a hashed password (handled by Neon Auth). Needed to sign you in and to send the confirmation code and password-reset emails. <em>Basis: running the service you asked for.</em></li>
        <li><strong>Your planning data:</strong> household members (names, portion sizes, diet tags and protein goals), meal plans, shopping lists, favourites, ratings, comments and notifications. Needed to give you the planner. <em>Basis: running the service.</em></li>
        <li><strong>Recipes you add:</strong> they are visible to everyone who uses Platter, with your initials as the credit (your full name only if you tick that box). Other people cannot see your “Our version” edits, your plans, or which recipes you cook. Saved video links stay private to your family. If you press “Share my recipes”, anyone with the link who is signed in to Platter can see, for 7 days, the recipes you added and your family’s “Our version” changes and notes, and can favourite them or copy a version. We keep the link’s hash and your account id until it expires or you delete your account. <em>Basis: you chose to share them.</em></li>
        <li><strong>Access tokens</strong> you create for an AI assistant, stored as a hash (we cannot read them back) with the time each was last used. An assistant using a token can read your household profile and weekly plan, and add recipes and plan entries as you.</li>
        <li><strong>Without an account:</strong> a random identifier in a cookie, and the plan you build, so you can keep it when you sign up.</li>
        <li><strong>Your internet address (IP):</strong> kept for up to a day next to a short label (such as “sign-in”) so we can slow down people who try too many times, and kept for a short time in the hosting provider’s server logs. We do not use it to identify you. <em>Basis: keeping the service safe.</em></li>
      </ul>
      <p>Diet tags and protein goals can say something about health. They are only used to adjust your lists and are never shown to other families. Add only what you are comfortable with; you can leave them out.</p>

      <H2>How long we keep it</H2>
      <ul className="grid list-disc gap-1 pl-5">
        <li>Your account and planning data: until you delete your account.</li>
        <li>Shopping-list ticks and extra items: only for the plan you are working on and the one before it; older ones are removed automatically.</li>
        <li>Guest plans that were never saved: removed automatically; saved ones after 60 days without a sign-up.</li>
        <li>Notifications you have read: 90 days. Join requests: 3 days. Rate-limit records: 1 day.</li>
        <li>Recipes you shared stay in the library after you leave, with your credit removed.</li>
      </ul>

      <H2>Cookies</H2>
      <p>Only the ones the app needs to work: your login session, the guest identifier (kept for a year) and your theme choice (a year). There is no advertising and no tracking, so no consent banner is shown.</p>

      <H2>Who processes it</H2>
      <ul className="grid list-disc gap-1 pl-5">
        <li><strong>Vercel</strong> hosts the site and keeps ordinary server logs.</li>
        <li><strong>Neon</strong> hosts the database and the logins (including the emails with your confirmation code).</li>
        <li>Recipe import fetches the web page you give it, nothing more.</li>
      </ul>
      <p>Nothing is sold or shared for advertising. Both providers are companies based outside the European Union. Where data is handled outside the EU they rely on the safeguards European law asks for; their own privacy notices say how.</p>

      <H2>Your rights</H2>
      <p>Under the GDPR you can ask to see, correct, download, restrict or delete your data, and object to how it is used. Most of this you can do yourself:</p>
      <ul className="grid list-disc gap-1 pl-5">
        <li><strong>Download</strong> everything we store about you and your family (recipes, plans, household, favourites, notifications) as one file from Account settings.</li>
        <li><strong>Correct</strong> your name, household and settings any time in Account settings and Family &amp; household.</li>
        <li><strong>Delete</strong> your account any time in <strong>Account settings</strong>. Your login, favourites, ratings and comments are removed. If you are the only member of your family, its plans and household list go too. Recipes you shared stay in the library, with the credit and the link to your account removed. Saved video links go with your family.</li>
      </ul>
      <p>For anything else, write to us. If you think we handled your data badly, you can complain to the French data protection authority, the <a className="underline" href="https://www.cnil.fr/en/make-complaint" target="_blank" rel="noopener noreferrer">CNIL</a>.</p>

      <H2>Children</H2>
      <p>Platter is for adults running a household. You can add children as household members by first name and portion size only; please do not enter anything more about them than you need.</p>

      <H2>Allergies</H2>
      <p>Diet and allergy reminders are a best-effort guide built from ingredient names. Always check labels.</p>

      <H2>Changes</H2>
      <p>If this page changes in a way that matters, the date at the top changes.</p>
      {contact && <p>Questions or requests: <a className="underline" href={`mailto:${contact}`}>{contact}</a>.</p>}
    </article>
  );
}
