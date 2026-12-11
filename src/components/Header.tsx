import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { TopNav, TopNavHeading, TopNavItem } from "@astryxdesign/core/TopNav";
import { Suspense } from "react";
import { getSession } from "@/auth";
import { config } from "@/config";

const signInHref = "/api/auth/signin?callbackUrl=/dashboard";

// The header is static; only the account button reads the session, so it streams in behind Suspense.
export function Header() {
  return (
    <TopNav
      label="Main"
      heading={<TopNavHeading heading={config.appName} headingHref="/" />}
      endContent={
        <HStack gap={2} align="center">
          <TopNavItem href="/#pricing" label="Pricing" />
          <TopNavItem href="/#faq" label="FAQ" />
          <Suspense fallback={<AccountLink href={signInHref} label="Sign in" />}>
            <AccountButton />
          </Suspense>
        </HStack>
      }
    />
  );
}

async function AccountButton() {
  const session = await getSession();
  return session ? <AccountLink href="/dashboard" label="Dashboard" /> : <AccountLink href={signInHref} label="Sign in" />;
}

function AccountLink({ href, label }: { href: string; label: string }) {
  return <Button href={href} label={label} variant="primary" size="sm" />;
}
