"use client";

import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { Heading } from "@astryxdesign/core/Heading";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import viVN from "@astryxdesign/core/locales/vi-VN.generated.js";
import { VStack } from "@astryxdesign/core/VStack";
import { Text } from "@astryxdesign/core/Text";
import { useState, type SubmitEvent } from "react";
import { DateField, NumberField, TextField, VndField, type ISODateString } from "@/components/form/fields";
import { Form, SubmitButton } from "@/components/form/Form";

// Runs in vi-VN to exercise the Vietnamese workarounds: VND, day-first dates and a
// Monday week start.
export function FormExample() {
  const [fullName, setFullName] = useState("");
  const [leaseStart, setLeaseStart] = useState<ISODateString | undefined>();
  const [deposit, setDeposit] = useState<number | null>(null);
  const [rooms, setRooms] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState("");

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))));
  }

  return (
    <InternationalizationProvider locale="vi-VN" messages={{ "vi-VN": viVN }}>
      <Center axis="horizontal" padding={4}>
        <VStack as="main" gap={4} width="100%" maxWidth={640}>
          <Heading level={1}>Form example</Heading>
          <Card>
            <Form onSubmit={onSubmit} data-testid="example-form">
              <VStack gap={4}>
                <FormLayout>
                  <TextField label="Full name" name="fullName" value={fullName} onChange={setFullName} />
                  <DateField label="Lease start" name="leaseStart" value={leaseStart} onChange={setLeaseStart} presentation="popover" />
                  <VndField label="Deposit" name="deposit" value={deposit} onChange={setDeposit} min={0} max={100_000_000} />
                  <NumberField label="Rooms" name="rooms" value={rooms} onChange={setRooms} step={0.5} />
                </FormLayout>
                <SubmitButton label="Save" />
                <Text data-testid="submitted">{submitted}</Text>
              </VStack>
            </Form>
          </Card>
        </VStack>
      </Center>
    </InternationalizationProvider>
  );
}
