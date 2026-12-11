import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FAQ } from "@/components/FAQ";
import { Header } from "@/components/Header";
import { Pricing } from "@/components/Pricing";
import { config } from "@/config";

export default function Home() {
  return (
    <>
      <Header />
      <Center axis="horizontal" paddingInline={4}>
        <VStack as="main" width="100%" maxWidth={1024} align="center">
          <VStack as="section" gap={6} paddingBlock={10} maxWidth={768} align="center">
            <Heading level={1} type="display-1" justify="center" textWrap="balance">
              Launch your startup in days, not weeks
            </Heading>
            <Text type="large" color="secondary" justify="center">
              {config.appDescription}
            </Text>
            <Button href="/#pricing" label={`Get ${config.appName}`} variant="primary" size="lg" />
          </VStack>
          <VStack width="100%">
            <Pricing />
          </VStack>
          <FAQ />
        </VStack>
      </Center>
      <VStack as="footer" align="center" padding={8}>
        <Text type="supporting">© {config.appName}</Text>
      </VStack>
    </>
  );
}
