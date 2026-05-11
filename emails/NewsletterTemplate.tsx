import {
  Body,
  Container,
  Head,
  Html,
  Preview,
  Font,
  Section,
} from "@react-email/components";
import { Header } from "./components/Header";
import { EditorialIntro } from "./components/EditorialIntro";
import { StoryCard } from "./components/StoryCard";
import { Divider } from "./components/Divider";
import { Footer } from "./components/Footer";
import { emailTokens as t } from "./tokens";

export type NewsletterTemplateProps = {
  issueNumber: number;
  dateLabel: string;
  title: string;
  intro: string;
  introHeadline?: string;
  stories: {
    id: string;
    category?: string | null;
    headline: string;
    blurb: string;
    imageUrl: string;
    imageAlt?: string;
    href: string;
  }[];
  siteUrl: string;
  unsubscribeUrl?: string;
  previewText?: string;
};

export default function NewsletterTemplate(props: NewsletterTemplateProps) {
  const preview = props.previewText ?? props.stories[0]?.headline ?? props.title;
  return (
    <Html lang="en">
      <Head>
        <Font
          fontFamily="Playfair Display"
          fallbackFontFamily="Georgia"
          webFont={{
            url: "https://fonts.gstatic.com/s/playfairdisplay/v37/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKdFvUDQ.woff2",
            format: "woff2",
          }}
          fontWeight={700}
          fontStyle="normal"
        />
        <Font
          fontFamily="Inter"
          fallbackFontFamily="Helvetica"
          webFont={{
            url: "https://fonts.gstatic.com/s/inter/v18/UcCO3FwrK3iLTeHuS_nVMrMxCp50.woff2",
            format: "woff2",
          }}
          fontWeight={400}
          fontStyle="normal"
        />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: t.color.mist,
          margin: 0,
          padding: 0,
          fontFamily: t.font.body,
        }}
      >
        <Container
          style={{
            backgroundColor: "#FFFFFF",
            maxWidth: t.size.container,
            margin: "0 auto",
            padding: 0,
          }}
        >
          <Header issueNumber={props.issueNumber} dateLabel={props.dateLabel} />

          <EditorialIntro headline={props.introHeadline ?? props.title} body={props.intro} />

          <Section>
            {props.stories.map((s, i) => (
              <div key={s.id}>
                {i > 0 ? <Divider /> : null}
                <StoryCard
                  category={s.category}
                  headline={s.headline}
                  blurb={s.blurb}
                  imageUrl={s.imageUrl}
                  imageAlt={s.imageAlt}
                  href={s.href}
                />
              </div>
            ))}
          </Section>

          <Footer siteUrl={props.siteUrl} unsubscribeUrl={props.unsubscribeUrl} />
        </Container>
      </Body>
    </Html>
  );
}
