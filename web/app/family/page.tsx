import { Tip } from "@/components/IconButton";
import { Submit } from "@/components/Submit";
import { getFamily, getFamilyProfiles, getMembers, getPantry } from "@/lib/server/queries";
import { ensureInviteCode, familySummary, myJoinRequest, pendingRequests } from "@/lib/server/family-ops";
import { cancelJoinRequestAction, decideJoinAction, findInviteAction, leaveFamilyAction, regenerateInviteAction, removeMemberAction } from "@/app/actions/family";
import { contributionCounts } from "@/lib/server/rewards";
import { starsFor } from "@/lib/domain/rewards";
import { Stars } from "@/components/Stars";
import { CopyInvite } from "@/components/CopyInvite";
import { ConfirmButton } from "@/components/ConfirmButton";
import { togglePantryAction } from "@/app/actions/diet";
import { requireUser } from "@/lib/server/session";
import { removeMember, saveFamilyCountry, saveWeekStart } from "@/app/actions/account";
import { setWeeklyTarget } from "@/app/actions/plan";
import { INGREDIENT_CATEGORIES, KITCHEN_EXTRAS } from "@/lib/domain/lists";
import { householdProfileMarkdown } from "@/lib/domain/profile";
import { getExcluded, getRoutine, loadHousehold, WEEKDAYS } from "@/lib/server/household";
import { addLeaveOut, addPantry, addRoutine, removeLeaveOut, removeRoutine, saveKitchen, saveMember, setFishRule } from "@/app/actions/household";
import { ingredientNames } from "@/lib/server/queries";
import { Ban, CalendarCheck, CookingPot, Package, SlidersHorizontal, Sparkles, UserPlus, Users, type LucideIcon } from "lucide-react";
import { NameAddForm } from "@/components/NameAddForm";
import { CopyProfile } from "@/components/CopyProfile";
import { MemberFields } from "@/components/MemberFields";
import { btnOutline, btnPrimary, card, h2, input, label, tint } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";

const Title = ({ id, icon: Icon, tone, children }: { id: string; icon: LucideIcon; tone: string; children: React.ReactNode }) => (
  <h2 id={id} className={`${h2} flex items-center gap-3`}>
    <span className={`grid size-9 shrink-0 place-items-center rounded-full ${tone}`}><Icon className="size-[18px]" aria-hidden /></span>{children}
  </h2>
);
const AVATARS = [tint.orange, tint.blue, tint.sage, tint.pink];

export const metadata = { title: "Family & household", robots: { index: false, follow: false } };

export default async function FamilyPage() {
  const viewer = await requireUser();
  const [mine, waiting, fam, members, pantry, invite, summary, accounts, leftOut, routine, household, known] = await Promise.all([
    myJoinRequest(viewer.userId), pendingRequests(viewer.familyId),
    getFamily(viewer.familyId), getMembers(viewer.familyId), getPantry(viewer.familyId), ensureInviteCode(viewer.familyId), familySummary(viewer.familyId),
    getFamilyProfiles(viewer.familyId), getExcluded(viewer.familyId), getRoutine(viewer.familyId), loadHousehold(viewer.familyId), ingredientNames(),
  ]);
  const counts = await contributionCounts(accounts.map((a) => a.id));
  const code = invite.code;
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return (
    <div className="grid max-w-5xl gap-6">
      <h1 className="font-display text-3xl font-semibold">Family &amp; household</h1>

      {mine && (
        <section role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-t-sage px-4 py-3 text-sm">
          <span>Waiting for a member of <strong>{mine.familyName}</strong> to accept you. Nothing changes until they do.</span>
          <ActionForm action={cancelJoinRequestAction}><Submit className={btnOutline}>Cancel request</Submit></ActionForm>
        </section>
      )}
      {waiting.length > 0 && (
        <section className={`${card} grid gap-3`} aria-labelledby="waiting">
          <h2 id="waiting" className={h2}>Waiting to join</h2>
          <p className="text-sm text-muted">They entered your invite code. They only get in if you accept.</p>
          <ul className="grid gap-2">
            {waiting.map((w) => (
              <li key={w.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-t-grey px-4 py-2">
                <span>{w.name}</span>
                <span className="flex gap-2">
                  <ActionForm action={decideJoinAction.bind(null, w.userId, true)}><Submit className={btnPrimary}>Accept</Submit></ActionForm>
                  <ActionForm action={decideJoinAction.bind(null, w.userId, false)}><Submit className={btnOutline}>Decline</Submit></ActionForm>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid items-start gap-6 md:grid-cols-2">
        <div className="contents md:grid md:gap-6">
          <section className={`order-1 md:order-none ${card} grid gap-4`} aria-labelledby="members">
            <Title id="members" icon={Users} tone={tint.orange}>Household members</Title>
            <p className="text-sm text-muted">Who usually sits at the table? Portion sizes scale the shopping list, and protein goals show up on the week view (protein figures are estimates). <strong className="font-medium text-ink">That includes you:</strong> your own portion, diet and protein goal live here too. Nobody needs an account.</p>
            {!members.some((m) => m.userId === viewer.userId) && (
              <details className="rounded-2xl border border-line bg-t-olive p-3" open={members.length === 0}>
                <summary className="min-h-11 text-sm font-medium">You’re not on this list yet. Add yourself</summary>
                <ActionForm action={saveMember.bind(null, null)} className="mt-3 grid gap-3">
                  <input type="hidden" name="self" value="1" />
                  <MemberFields m={{ name: viewer.name, portion: "1", dietTags: [], proteinTarget: null, proteinOther: 0 }} />
                  <Submit className={`${btnPrimary} justify-self-start`}>Add me</Submit>
                </ActionForm>
              </details>
            )}
            <ul className="grid gap-2">
              {members.length === 0 && <li className="text-muted">Just you for now. Add anyone else who eats with you.</li>}
              {members.map((m, i) => (
                <li key={m.id} className="rounded-2xl bg-t-grey px-4 py-2.5">
                  <details>
                    <summary className="flex min-h-11 list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                      <span className="flex min-w-0 items-center gap-3"><span className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold ${AVATARS[i % AVATARS.length]}`} aria-hidden>{m.name.charAt(0).toUpperCase()}</span><span className="min-w-0">{m.name}{m.userId === viewer.userId && <span className="text-sm text-muted"> (you)</span>}<span className="text-sm text-muted"> · {Number(m.portion) === 1 ? "full portion" : `${Number(m.portion)} portion`}{m.proteinTarget ? ` · ${m.proteinTarget} g protein` : ""}{m.dietTags.length ? ` · ${m.dietTags.join(", ")}` : ""}</span></span></span>
                      <span className="text-sm text-muted">Edit</span>
                    </summary>
                    <ActionForm action={saveMember.bind(null, m.id)} className="mt-3 grid gap-3 border-t border-line pt-3">
                      <MemberFields m={m} />
                      <Submit className={`${btnPrimary} justify-self-start`}>Save</Submit>
                    </ActionForm>
                    <form action={removeMember.bind(null, m.id)} className="mt-2"><Submit className="min-h-11 text-sm text-muted hover:text-ink">Remove {m.name}</Submit></form>
                  </details>
                </li>
              ))}
            </ul>
            <details className="rounded-2xl border border-dashed border-line p-3">
              <summary className="text-sm">Add a member</summary>
              <ActionForm action={saveMember.bind(null, null)} className="mt-3 grid gap-3">
                <MemberFields />
                <Submit className={`${btnPrimary} justify-self-start`}>Add member</Submit>
              </ActionForm>
            </details>
          </section>
          <section className={`order-3 md:order-none ${card} grid gap-4`} aria-labelledby="kitchen">
            <Title id="kitchen" icon={CookingPot} tone={tint.sage}>Your kitchen</Title>
            <p className="text-sm text-muted">Used to order your batch-cooking session so nothing needs the oven twice or more burners than you have.</p>
            <ActionForm key={`${fam.burners}-${fam.maxParallel}-${fam.batchDay}-${fam.kitchenExtras.join()}`} action={saveKitchen} className="grid gap-3">
              <input type="hidden" name="start" value={hhmm(fam.batchStartMinutes)} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>Burners on the hob
                  <select name="burners" defaultValue={String(fam.burners)} className={input}>{[1, 2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                </label>
                <label className={label}>Dishes cooking at once, at most
                  <select name="maxParallel" defaultValue={String(fam.maxParallel)} className={input}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                </label>
                <label className={`${label} sm:col-span-2`}>Batch session day
                  <select name="batchDay" defaultValue={fam.batchDay === null ? "" : String(fam.batchDay)} className={input}>
                    <option value="">The first day of the plan week</option>
                    {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </label>
              </div>
              <fieldset className="grid gap-1 sm:grid-cols-2">
                <legend className="mb-1 text-sm text-muted">What else do you cook with?</legend>
                {KITCHEN_EXTRAS.map((e) => (
                  <label key={e} className="flex min-h-11 items-center gap-2 text-sm capitalize"><input type="checkbox" name="extras" value={e} defaultChecked={fam.kitchenExtras.includes(e)} className="size-5 accent-[var(--olive)]" />{e}</label>
                ))}
              </fieldset>
              <Submit className={`${btnOutline} justify-self-start`}>Save kitchen</Submit>
            </ActionForm>
          </section>
          <section className={`order-5 md:order-none ${card} grid gap-3`} aria-labelledby="leaveout">
            <Title id="leaveout" icon={Ban} tone={tint.pink}>Leave out</Title>
            <p className="text-sm text-muted">Ingredients you never cook with (garlic, onion…). They vanish from every recipe’s ingredients and from your shopping list, and the recipe says what was left out.</p>
            {leftOut.length === 0 && <p className="text-sm text-muted">Nothing left out yet.</p>}
            <ul className="flex flex-wrap gap-2">
              {leftOut.map((l) => (
                <li key={l.id}>
                  <form action={removeLeaveOut.bind(null, l.id)} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${tint.pink}`}>
                    {l.name}<Tip tip="Use it again"><Submit className="text-muted hover:text-ink" aria-label={`Stop leaving out ${l.name}`}>×</Submit></Tip>
                  </form>
                </li>
              ))}
            </ul>
            <NameAddForm action={addLeaveOut} placeholder="garlic" label="Ingredient to leave out" button="Leave out" suggestions={known} />
          </section>
          <section className={`order-7 md:order-none ${card} grid gap-4`} aria-labelledby="invite">
            <Title id="invite" icon={UserPlus} tone={tint.orange}>Bring the family</Title>
            <div className="grid gap-1">
              <p className="text-sm text-muted">Share this code with the people you eat with</p>
              <p className="font-mono text-2xl tracking-widest">{code}</p>
              <p className="text-xs text-muted">Works once, valid until {invite.expires.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}. A fresh one appears on its own after it is used or has expired, or press “New code” to cancel this one now.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyInvite code={code} />
              <ActionForm action={regenerateInviteAction}><Submit className={btnOutline}>New code</Submit></ActionForm>
            </div>
            <ActionForm action={findInviteAction} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className={label}>Got a code from another family? A member there will need to accept you.
                <input name="code" required minLength={4} maxLength={20} className={input} placeholder="ABCD2345" />
              </label>
              <Submit className={btnOutline}>Continue</Submit>
            </ActionForm>
            {accounts.length > 1 && (
              <div className="grid gap-2 border-t border-line pt-4">
                <p className="text-sm font-medium">People with an account in this family</p>
                <ul className="grid gap-2">
                  {accounts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 rounded-2xl bg-t-grey px-4 py-2">
                      <span className="inline-flex items-center gap-2">{a.displayName}<Stars count={starsFor(counts.get(a.id) ?? 0)} />{a.id === viewer.userId ? <span className="text-sm text-muted"> · you</span> : null}</span>
                      {a.id !== viewer.userId && (
                        <ActionForm action={removeMemberAction.bind(null, a.id)}>
                          <ConfirmButton message={`Remove ${a.displayName} from this family? They keep their login and get a family of their own.`} label="Remove" className="min-h-11 px-2 text-sm text-muted hover:text-ink" />
                        </ActionForm>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {summary.members > 1 && (
              <ActionForm action={leaveFamilyAction} className="border-t border-line pt-4">
                <ConfirmButton message="Leave this family? You keep your favourites and get an empty family of your own. Family recipes and plans stay here." label="Leave family" className={btnOutline} />
              </ActionForm>
            )}
          </section>
        </div>
        <div className="contents md:grid md:gap-6">
          <section className={`order-2 md:order-none ${card} grid gap-4`} aria-labelledby="fam-settings">
            <Title id="fam-settings" icon={SlidersHorizontal} tone={tint.blue}>Family settings</Title>
            <form key={fam.countryCode} action={saveFamilyCountry} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className={label}>Country (decides what’s in season)
                <select name="country" defaultValue={fam.countryCode} className={input}><option value="FR">France</option><option value="BE">Belgium</option><option value="GB">United Kingdom</option></select>
              </label>
              <Submit className={btnOutline}>Save country</Submit>
            </form>
            <form key={fam.weekStartDay} action={saveWeekStart} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className={label}>Week starts on
                <select name="weekStartDay" defaultValue={String(fam.weekStartDay)} className={input}>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
              </label>
              <Submit className={btnOutline}>Save week start</Submit>
            </form>
            <ActionForm key={fam.weeklyMealTarget ?? "none"} action={setWeeklyTarget} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className={label}>Weekly meal goal (optional, never a rule)
                <input name="target" type="number" min={1} max={100} defaultValue={fam.weeklyMealTarget ?? ""} placeholder="None" className={input} />
              </label>
              <Submit className={btnOutline}>Save target</Submit>
            </ActionForm>
            <form key={String(fam.fishOnTheDay)} action={setFishRule} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="fish" defaultChecked={fam.fishOnTheDay} className="mt-0.5 size-5 shrink-0 accent-[var(--olive)]" /><span><span className="font-medium">Cook fish on the day</span><span className="block text-muted">Fish and shellfish are never batch-cooked: they go to fresh meals. Switch it off if you do batch fish.</span></span></label>
              <Submit className={btnOutline}>Save</Submit>
            </form>
          </section>
          <section className={`order-4 md:order-none ${card} grid gap-3`} aria-labelledby="routine">
            <Title id="routine" icon={CalendarCheck} tone={tint.sage}>Every week on the list</Title>
            <p className="text-sm text-muted">Things you buy every week whatever the menu: fruit, skyr, milk, breakfast bits. They are added to each week’s shopping list for you.</p>
            {routine.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
            <ul className="grid gap-2">
              {routine.map((r) => (
                <li key={r.id} className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-2 text-sm ${tint.sage}`}>
                  <span>{r.label}{r.amount ? <span className="text-muted"> · {r.amount}</span> : null}<span className="text-muted"> · {r.category}</span></span>
                  <form action={removeRoutine.bind(null, r.id)}><Submit className="min-h-11 px-2 text-muted hover:text-ink">Remove</Submit></form>
                </li>
              ))}
            </ul>
            <ActionForm action={addRoutine} className="grid gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_8rem]">
              <label className={label}>Item<input name="label" required maxLength={80} placeholder="Skyr" className={input} /></label>
              <label className={label}>How much<input name="amount" maxLength={40} placeholder="7 pots" className={input} /></label>
              <label className={`${label} sm:col-span-2`}>Shopping section
                <select name="category" defaultValue="dairy & eggs" className={input}>{INGREDIENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <Submit className={`${btnPrimary} justify-self-start sm:col-span-2`}>+ Add to every week</Submit>
            </ActionForm>
          </section>
          <section className={`order-6 md:order-none ${card} grid gap-3`} aria-labelledby="pantry">
            <Title id="pantry" icon={Package} tone={tint.blue}>Pantry staples</Title>
            <p className="text-sm text-muted">The things you never run out of (salt, oil…). They tuck away at the bottom of your shopping list. Add one from any shopping line with “Pantry staple”.</p>
            {pantry.length === 0 && <p className="text-sm text-muted">None yet.</p>}
            <ul className="flex flex-wrap gap-2">
              {pantry.map((p) => (
                <li key={p.ingredientId}>
                  <form action={togglePantryAction.bind(null, p.ingredientId)} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${tint.orange}`}>
                    {p.name}<Tip tip="Remove from pantry staples"><Submit className="text-muted hover:text-ink" aria-label={`Remove ${p.name} from pantry`}>×</Submit></Tip>
                  </form>
                </li>
              ))}
            </ul>
            <NameAddForm action={addPantry} placeholder="olive oil" label="Pantry staple to add" button="+ Add" suggestions={known} />
          </section>
          <section className={`order-8 md:order-none ${card} grid gap-3`} aria-labelledby="profile">
            <Title id="profile" icon={Sparkles} tone={tint.pink}>Household profile for AI</Title>
            <p className="text-sm text-muted">Everything above in plain words. Paste it into an AI chat before asking for menus or recipes, so it already knows who eats what and what your kitchen can do.</p>
            <CopyProfile text={householdProfileMarkdown(household)} />
          </section>
        </div>
      </div>
    </div>
  );
}
