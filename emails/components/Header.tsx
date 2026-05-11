import { Section, Row, Column, Text } from "@react-email/components";
import { emailTokens as t } from "../tokens";

type Props = { issueNumber: number; dateLabel: string };

export function Header({ issueNumber, dateLabel }: Props) {
  return (
    <Section
      style={{
        padding: "32px 32px 24px",
        borderBottom: `1px solid ${t.color.mist}`,
      }}
    >
      <Row>
        <Column>
          <Text
            style={{
              fontFamily: t.font.display,
              fontSize: 28,
              letterSpacing: "0.04em",
              color: t.color.ink,
              margin: 0,
              fontWeight: 700,
            }}
          >
            ROARINGTON
          </Text>
        </Column>
        <Column align="right">
          <Text
            style={{
              fontFamily: t.font.eyebrow,
              fontSize: 11,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: t.color.muted,
              margin: 0,
            }}
          >
            Issue №{String(issueNumber).padStart(3, "0")} · {dateLabel}
          </Text>
        </Column>
      </Row>
    </Section>
  );
}
