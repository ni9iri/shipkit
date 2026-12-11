import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession, signOut } from "@/auth";
import { db } from "@/lib/db";

// Static shell; everything that reads the session streams in behind Suspense (Cache Components).
export default function Dashboard() {
  return (
    <Center axis="horizontal" paddingInline={4}>
      <VStack as="main" gap={8} paddingBlock={10} width="100%" maxWidth={768}>
        <Heading level={1}>Dashboard</Heading>
        <Suspense fallback={<Spinner aria-label="Loading account" />}>
          <Account />
        </Suspense>
      </VStack>
    </Center>
  );
}

async function Account() {
  // This is the authorization gate for the dashboard.
  const session = await getSession();
  if (!session?.user?.id) redirect("/api/auth/signin?callbackUrl=/dashboard");

  const user = await db.user.findUniqueOrThrow({ where: { id: session.user.id } });

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" gap={4}>
        <Text>Signed in as {user.email}</Text>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <Button type="submit" label="Sign out" variant="ghost" size="sm" />
        </form>
      </HStack>
      {user.hasAccess ? (
        <Banner status="success" title="You have access. This is where your paid product goes." />
      ) : (
        <Banner
          status="info"
          title="No purchase yet."
          description="If you just paid, the confirmation can take a few seconds, so refresh shortly."
          endContent={<Link href="/#pricing">See pricing</Link>}
        />
      )}
    </VStack>
  );
}
