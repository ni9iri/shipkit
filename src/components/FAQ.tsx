import { Collapsible, CollapsibleGroup } from "@astryxdesign/core/Collapsible";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

const faqs = [
  {
    q: "What do I get exactly?",
    a: "A Next.js codebase with sign-in, Stripe payments, transactional email, a Postgres database and SEO defaults already wired together.",
  },
  {
    q: "Do I need to sign up before buying?",
    a: "No. Pay with any email, then sign in with that same email to access your dashboard.",
  },
  {
    q: "Can I get a refund?",
    a: "Yes. Refunds issued in Stripe automatically remove access.",
  },
];

export function FAQ() {
  return (
    <VStack as="section" id="faq" gap={6} paddingBlock={10} width="100%" maxWidth={768}>
      <Heading level={2} justify="center">
        Frequently asked questions
      </Heading>
      <CollapsibleGroup type="multiple" hasDividers>
        {faqs.map(({ q, a }) => (
          <Collapsible key={q} value={q} trigger={<Text weight="semibold">{q}</Text>}>
            <Text as="p">{a}</Text>
          </Collapsible>
        ))}
      </CollapsibleGroup>
    </VStack>
  );
}
