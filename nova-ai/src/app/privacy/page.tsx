import type { Metadata } from "next";
import { Contact, Legal } from "@/components/legal";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Privacy", description: `What ${brand.name} keeps about you, who it is shared with, and how to delete it.` };

export default function PrivacyPage() {
  return (
    <Legal title="Privacy" updated="30 December 2026">
      <p>This explains what {brand.name} keeps, why, and what you can do about it. Questions: <Contact />.</p>
      <h2>What we keep</h2>
      <ul>
        <li><strong>Your account:</strong> email address, the name you give, and your settings.</li>
        <li><strong>What you make and send:</strong> chats, prompts, files you upload, images, videos, voices, music, documents and code, and any memories you save.</li>
        <li><strong>Use:</strong> which tools you used, when, how many credits they took, and technical errors.</li>
        <li><strong>Safety:</strong> requests are checked by an AI model before images, video, voices or music are made. If one is refused, we keep the start of it and the reason with your account.</li>
        <li><strong>Payments:</strong> Stripe handles your card. We see your plan, its dates and your receipts, never the card number.</li>
        <li><strong>If you join the community:</strong> your public name, posts, comments, likes and who you follow. Other members can see these.</li>
      </ul>
      <p>We use cookies only to keep you signed in and remember your theme. There are no advertising or tracking cookies, and we don’t sell your information.</p>
      <h2>Who it is shared with</h2>
      <p>To make what you ask for, your prompt and any files it needs are sent to the AI company whose model you use. Depending on the model, that can be Anthropic, OpenAI, Google, OpenRouter, fal, Runway, Higgsfield or ElevenLabs. Web searches may go through Tavily. Each handles data under its own terms. Supabase stores your account and files, our hosting company runs the site, and Stripe takes payments.</p>
      <p>Voice input uses your browser’s own speech service where there is one, which may send audio to the browser’s maker.</p>
      <h2>Who can see your work</h2>
      <p>Your creations are private unless you share a link or post them. The people who run this site see how much each account is used, and anything posted or reported in the community. Those with access to its database could technically read stored content, and do so only to fix a problem, stop abuse or follow the law.</p>
      <h2 id="delete">Deleting your account</h2>
      <p>In the app or on this site: <strong>Settings → Account → Delete account</strong>. Your chats, files, creations, memories, voices and community posts are removed straight away, and any subscription is cancelled. We keep usage totals without your name, and a scrambled code made from your email address so that a free allowance can’t be claimed twice. Backups and AI companies’ own records clear on their schedules. If you can’t sign in, write to <Contact />.</p>
      <h2>Your choices</h2>
      <p>You can download your data and delete single chats, files or memories at any time in Settings. Depending on where you live, you may also have the right to see, correct, move or object to the use of your information. Ask us and we’ll help.</p>
      <h2>Children</h2>
      <p>{brand.name} is not for children under 13, or under the higher age that applies where you live. If you think a child has made an account, tell us and we’ll delete it.</p>
      <h2>Changes</h2>
      <p>If this changes in a way that matters, we’ll say so in the app before it takes effect.</p>
    </Legal>
  );
}
