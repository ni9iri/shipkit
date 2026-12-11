import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { config } from "@/config";
import { ButtonCheckout } from "./ButtonCheckout";

export function Pricing() {
  return (
    <VStack as="section" id="pricing" gap={6} paddingBlock={10}>
      <Heading level={2} justify="center">
        Pay once, ship forever
      </Heading>
      <Grid columns={{ minWidth: 280, max: 2 }} gap={4} align="stretch">
        {config.plans.map((plan) => {
          const featured = "featured" in plan && plan.featured;
          return (
            <Card key={plan.name} elevation={featured ? "med" : "none"} variant={featured ? "default" : "muted"}>
              <VStack gap={4} height="100%">
                <Heading level={3}>{plan.name}</Heading>
                <HStack gap={2} align="end">
                  <Text color="secondary" hasStrikethrough>
                    ${plan.priceAnchor}
                  </Text>
                  <Text type="display-2" weight="bold">
                    ${plan.price}
                  </Text>
                  <Text type="supporting">USD, one-time</Text>
                </HStack>
                <List density="compact" edge="flush">
                  {plan.features.map((feature) => (
                    <ListItem key={feature} label={feature} startContent={<Icon icon="check" color="success" size="sm" />} />
                  ))}
                </List>
                <ButtonCheckout priceId={plan.priceId} featured={featured} />
              </VStack>
            </Card>
          );
        })}
      </Grid>
    </VStack>
  );
}
