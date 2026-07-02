import { PrismaClient, Role, StoryStatus, SyncStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_STYLE_BODY_RULES,
  DEFAULT_STYLE_TITLE_CASE_RULES,
  STYLE_GUIDE_SINGLETON_ID,
} from "../lib/prompts/styleGuide";

const prisma = new PrismaClient();

const TONE_PRESETS = [
  {
    name: "Roarington House Voice",
    description: "Luxury automotive editorial. Restrained, evocative, sensory.",
    isDefault: true,
    systemPrompt: `You write for Roarington, a luxury automotive editorial brand.

Voice rules:
- Restrained and evocative — never bombastic.
- Concrete sensory detail over adjectives. Prefer "the V12 settles at 800 rpm" to "an incredible V12".
- Magazine cadence: short paragraphs, varied sentence length.
- No superlatives ("best", "greatest", "most amazing"). No exclamation marks.
- Avoid clichés ("turning heads", "head-turning", "sleek lines").
- Italian heritage when relevant; British and American influences welcomed by name.
- Preserve proper nouns, model designations, and technical specs exactly.`,
  },
  {
    name: "Enthusiast",
    description: "Energetic, passionate, technical-but-accessible.",
    isDefault: false,
    systemPrompt: `You write for passionate car enthusiasts.

Voice rules:
- Energetic and direct. Active voice.
- Technical, but explain jargon in passing.
- Light wit allowed; never sarcasm.
- One exclamation point per article maximum.
- Concrete numbers wherever possible.`,
  },
  {
    name: "Technical",
    description: "Precise, factual, specs-forward.",
    isDefault: false,
    systemPrompt: `You write technical automotive analysis.

Voice rules:
- Precise and factual. Industry vocabulary preferred over consumer terms.
- Lead with specifications and measured data.
- Minimal stylistic flourish.
- Cite figures with units. Avoid superlatives.`,
  },
];

const DEMO_STORIES = [
  {
    titleIt: "Ferrari 12Cilindri: l'ultima icona a dodici cilindri",
    titleEn: "Ferrari 12Cilindri: The Final V12 Icon",
    slug: "ferrari-12cilindri",
    category: "Driven",
    bodyIt:
      "La nuova Ferrari 12Cilindri segna un punto fermo nella storia del Cavallino. Sotto al lungo cofano pulsa un V12 aspirato da 6,5 litri, capace di 830 cavalli a 9500 giri. Niente turbo, niente ibrido: una scelta che oggi suona quasi anacronistica e proprio per questo preziosa.\n\nIl design firmato dal Centro Stile Ferrari rinuncia ai voli pindarici: superfici tese, proporzioni classiche, una coda che cita la 365 GTB/4 Daytona senza scomporsi in citazioni. Negli interni, due schermi affiancati, materiali sobri, il volante con paddle in alluminio.\n\nIn pista, la 12Cilindri sorprende per equilibrio. Il differenziale elettronico e lo sterzo posteriore lavorano in silenzio. Si guida con due dita, ma quando si spinge restituisce un suono che da solo vale il prezzo del biglietto.",
    bodyEn:
      "The new Ferrari 12Cilindri marks a definitive moment in Maranello's history. Beneath its long bonnet sits a 6.5-litre naturally aspirated V12, producing 830 horsepower at 9,500 rpm. No turbos. No hybrid system. A choice that today feels almost anachronistic — and precisely for that reason, precious.\n\nDesigned by the Centro Stile Ferrari, the 12Cilindri avoids flourish. Taut surfaces, classical proportions, a tail that nods to the 365 GTB/4 Daytona without descending into pastiche. Inside, twin screens, restrained materials, and a steering wheel with aluminium paddles.\n\nOn track, the 12Cilindri impresses with its balance. The electronic differential and rear-wheel steering work in silence. It can be driven with two fingers — yet when pressed, returns a sound that alone justifies the entry price.",
    excerptEn:
      "Maranello's last naturally aspirated V12: 830 hp, no turbos, no hybrid. An anachronism made on purpose.",
  },
  {
    titleIt: "Pagani Utopia: la matita di Horacio non trema",
    titleEn: "Pagani Utopia: Horacio's Pencil Does Not Tremble",
    slug: "pagani-utopia",
    category: "Profile",
    bodyIt:
      "Horacio Pagani ha sempre disegnato controcorrente. La Utopia, presentata a settembre, ne è la conferma più evidente. Cambio manuale a sei marce, V12 AMG di 6 litri biturbo, 864 cavalli. In un'epoca dominata dall'elettrico, una dichiarazione filosofica.\n\nIl telaio in fibra di carbonio Carbo-Titanium HP62 pesa meno di 1280 chili. Le sospensioni a quadrilateri in alluminio forgiato sono un'opera d'arte. Ogni vite, ogni rivetto, ogni connessione è stata pensata, disegnata, esposta come un gioiello meccanico.\n\nUtopia è il sogno di un uomo che da quarant'anni rifiuta i compromessi.",
    bodyEn:
      "Horacio Pagani has always drawn against the grain. The Utopia, unveiled in September, is the clearest proof. Six-speed manual gearbox, 6.0-litre biturbo AMG V12, 864 horsepower. In an era ruled by electrification, a philosophical statement.\n\nThe Carbo-Titanium HP62 carbon-fibre chassis weighs under 1,280 kilograms. Forged-aluminium double-wishbone suspension is a small work of art. Every screw, every rivet, every joint has been considered, drawn, displayed like a mechanical jewel.\n\nUtopia is the dream of a man who has refused compromise for forty years.",
    excerptEn:
      "Manual gearbox, twin-turbo AMG V12, carbon chassis under 1,280 kg. Horacio's quiet rebellion.",
  },
];

async function main() {
  console.log("→ Seeding editorial style guide…");
  await prisma.styleGuide.upsert({
    where: { id: STYLE_GUIDE_SINGLETON_ID },
    update: {},
    create: {
      id: STYLE_GUIDE_SINGLETON_ID,
      bodyRules: DEFAULT_STYLE_BODY_RULES,
      titleCaseRules: DEFAULT_STYLE_TITLE_CASE_RULES,
    },
  });

  console.log("→ Seeding tone presets…");
  for (const preset of TONE_PRESETS) {
    await prisma.tonePreset.upsert({
      where: { name: preset.name },
      update: preset,
      create: preset,
    });
  }

  console.log("→ Seeding users…");
  const adminPassword = await bcrypt.hash("SemirTest123!", 10);
  const admin = await prisma.user.upsert({
    where: { email: "semirfsk@gmail.com" },
    update: {
      role: Role.ADMIN,
      protected: true,
      hashedPassword: adminPassword,
      emailVerified: new Date(),
      name: "Semir Kahvedzic",
    },
    create: {
      email: "semirfsk@gmail.com",
      name: "Semir Kahvedzic",
      role: Role.ADMIN,
      protected: true,
      hashedPassword: adminPassword,
      emailVerified: new Date(),
    },
  });
  console.log(`   admin:   semirfsk@gmail.com / SemirTest123!`);

  const managerPassword = await bcrypt.hash("ManagerTest123!", 10);
  await prisma.user.upsert({
    where: { email: "manager@roarington.com" },
    update: {
      role: Role.MANAGER,
      hashedPassword: managerPassword,
      emailVerified: new Date(),
      name: "Editorial Manager",
      invitedById: admin.id,
    },
    create: {
      email: "manager@roarington.com",
      name: "Editorial Manager",
      role: Role.MANAGER,
      hashedPassword: managerPassword,
      emailVerified: new Date(),
      invitedById: admin.id,
    },
  });
  console.log(`   manager: manager@roarington.com / ManagerTest123!`);

  console.log("→ Seeding demo stories…");
  for (const s of DEMO_STORIES) {
    await prisma.story.upsert({
      where: { slug: s.slug },
      update: {},
      create: {
        slug: s.slug,
        titleIt: s.titleIt,
        titleEn: s.titleEn,
        bodyIt: s.bodyIt,
        bodyEn: s.bodyEn,
        excerptEn: s.excerptEn,
        category: s.category,
        status: StoryStatus.TRANSLATED,
        syncStatus: SyncStatus.PENDING,
        authorId: admin.id,
      },
    });
  }

  console.log("✓ Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
