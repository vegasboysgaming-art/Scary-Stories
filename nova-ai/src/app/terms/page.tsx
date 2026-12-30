import type { Metadata } from "next";
import { Contact, Legal } from "@/components/legal";
import { RULES } from "@/lib/ai/rules";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Terms", description: `The rules for using ${brand.name}.` };

export default function TermsPage() {
  return (
    <Legal title="Terms" updated="30 December 2026">
      <p>By making an account you agree to these terms and the <a href="/privacy">privacy page</a>. Questions: <Contact />.</p>
      <h2>Who can use it</h2>
      <p>You must be at least 13, or older if the law where you live says so. If you’re under 18, a parent or guardian must agree to this. Keep your password to yourself.</p>
      <h2>What you make</h2>
      <p>What you put in stays yours. As far as the law and the AI companies’ terms allow, what comes out is yours too. AI can produce similar things for different people, and some places don’t give copyright to AI-made work.</p>
      <h2>What isn’t allowed</h2>
      <ul>
        {Object.values(RULES).map((r) => <li key={r.label}><strong>{r.label}:</strong> {r.rule}</li>)}
        <li>Spam, or anything else that breaks the law.</li>
        <li>Using work you don’t have the right to use.</li>
        <li>Getting around limits, or reselling access.</li>
      </ul>
      <p>These rules apply to everyone. An automatic check looks at requests before anything is made and refuses what breaks them. It can be wrong; if it is, tell us.</p>
      <p>We can remove posts and suspend accounts that break these rules. Use Report on any post or comment that worries you.</p>
      <h2>Mistakes</h2>
      <p>AI gets things wrong. Check anything important, and don’t rely on it for medical, legal or financial decisions.</p>
      <h2>Plans and credits</h2>
      <p>Credits pay for what you make. Each plan has limits, such as how many you can use in 5 hours and in a week, shown on the plans page. Unused ones don’t carry over. Paid plans renew until you cancel, which you can do at any time; you keep the plan until the end of the time you paid for. If something fails to generate, its credits go back to you.</p>
      <h2>The service</h2>
      <p>We work to keep {brand.name} running, but can’t promise it’s always available or free of faults, and models may change or be withdrawn. As far as the law allows, we’re not responsible for losses that come from using it. Nothing here takes away rights the law gives you.</p>
      <h2>Ending</h2>
      <p>You can delete your account at any time in Settings. If these terms change in a way that matters, we’ll tell you in the app first.</p>
    </Legal>
  );
}
