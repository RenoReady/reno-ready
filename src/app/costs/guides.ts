/**
 * Renovation cost guides by room and area (/costs/<slug>), for people
 * searching "bathroom renovation cost Brisbane" and the like.
 *
 * The price bands match the rest of the site (/guide, /hidden-costs and the
 * design tool's kitchen budget range). The local notes are what genuinely
 * differs between areas: the housing stock and what that means for the job.
 */

export type GuideRoom = "bathroom" | "kitchen";

export interface CostBand { label: string; amount: string; note: string }
export interface Faq { q: string; a: string }

export interface CostGuide {
  slug: string;
  room: GuideRoom;
  area: string;
  /** "in Brisbane" / "on the Gold Coast" */
  areaPhrase: string;
  title: string;
  description: string;
  keywords: string[];
  intro: string;
  /** What's different about renovating here */
  local: { heading: string; points: string[] };
  faqs: Faq[];
}

export const YEAR = 2027;

export const BANDS: Record<GuideRoom, CostBand[]> = {
  bathroom: [
    { label: "Cosmetic refresh", amount: "$8,000–$15,000", note: "New tiles, vanity and tapware; no layout changes" },
    { label: "Full strip-out (medium bathroom)", amount: "$18,000–$28,000", note: "New everything, waterproofing, plumbing and electrical" },
    { label: "Premium or large bathroom", amount: "$28,000–$50,000+", note: "Natural stone, custom joinery, moving fixtures" },
    { label: "Contingency", amount: "+15–20%", note: "For what's found behind the old tiles" },
  ],
  kitchen: [
    { label: "Budget or flat-pack kitchen", amount: "$15,000–$25,000", note: "Laminate benchtops, standard cabinetry, same layout" },
    { label: "Mid-range renovation", amount: "$25,000–$45,000", note: "Stone benchtops, soft-close cabinetry, new appliances" },
    { label: "Premium or custom kitchen", amount: "$45,000–$80,000+", note: "Custom joinery, island, layout changes, premium appliances" },
    { label: "Contingency", amount: "+10–15%", note: "Electrical upgrades and hidden plumbing" },
  ],
};

/** The line items quotes most often leave out (same figures as /hidden-costs) */
export const HIDDEN: Record<GuideRoom, CostBand[]> = {
  bathroom: [
    { label: "Asbestos testing (homes built before 1990)", amount: "$300–$600", note: "Removal adds roughly $1,200–$3,500" },
    { label: "Waterproofing to AS 3740", amount: "$2,000–$2,500", note: "Should be its own line on the quote" },
    { label: "Moving plumbing", amount: "$2,000–$4,500", note: "Toilet, shower or basin in a new spot" },
    { label: "Exhaust fan and electrical", amount: "$400–$1,200", note: "Licensed electrician, compliance certificate" },
    { label: "Skip bin and rubbish removal", amount: "$300–$800", note: "Often not in the base quote" },
  ],
  kitchen: [
    { label: "Electrical upgrades", amount: "$800–$3,000", note: "New circuits for induction, ovens and island power" },
    { label: "Moving plumbing or gas", amount: "$1,500–$4,500", note: "Sink or cooktop in a new position" },
    { label: "Asbestos testing (homes built before 1990)", amount: "$300–$600", note: "Common in old splashbacks, flooring and eaves" },
    { label: "Wall or bulkhead changes", amount: "$1,000–$5,000+", note: "Structural walls need an engineer" },
    { label: "Skip bin and rubbish removal", amount: "$300–$800", note: "Often not in the base quote" },
  ],
};

const QLD_FAQS = (room: GuideRoom): Faq[] => [
  {
    q: `Does my ${room} renovation need a licensed builder in Queensland?`,
    a: "Yes, for most jobs. In Queensland, building work worth more than $3,300 (including labour and materials) must be done by a QBCC-licensed contractor, and that work is covered by the Queensland Home Warranty Scheme. Plumbing, drainage and electrical work always need licensed trades, whatever the job size.",
  },
  {
    q: `How long does a ${room} renovation take?`,
    a: room === "bathroom"
      ? "Most full bathroom renovations take 2–4 weeks on site. Waterproofing needs 24–48 hours to cure before tiling, and tile or vanity orders are the usual cause of delays."
      : "Most kitchen renovations take 3–6 weeks on site once cabinetry is made. Custom cabinetry and stone benchtops are made to measure, so allow 4–8 weeks of lead time before work starts.",
  },
  {
    q: "How can I see what my renovation will look like before I commit?",
    a: `Upload a photo of your ${room} to Reno Ready, choose your finishes, and you get a photo-realistic preview of your own ${room} in seconds, with an itemised cost estimate you can take to builders. Your first preview is free.`,
  },
];

export const GUIDES: CostGuide[] = [
  {
    slug: "bathroom-renovation-brisbane",
    room: "bathroom", area: "Brisbane", areaPhrase: "in Brisbane",
    title: `Bathroom Renovation Cost in Brisbane (${YEAR} Guide)`,
    description: `What a bathroom renovation costs in Brisbane in ${YEAR}: price ranges from a cosmetic refresh to a full strip-out, the costs quotes leave out, and what Brisbane's older homes add.`,
    keywords: ["bathroom renovation cost Brisbane", "bathroom renovation Brisbane price", "how much does a bathroom renovation cost Brisbane", "Brisbane bathroom reno cost", "Queenslander bathroom renovation"],
    intro: "Most full bathroom renovations in Brisbane land between $18,000 and $28,000 for a medium-sized bathroom with quality mid-range finishes. A cosmetic refresh can come in under $15,000, and large or premium bathrooms often run past $30,000. Here's how the money breaks down, and what's different about renovating in Brisbane.",
    local: {
      heading: "What's different about renovating a Brisbane bathroom",
      points: [
        "Queenslanders and post-war homes are often timber-framed and on stumps. Floors can have movement or rot under old wet areas, so allow for new sheeting or subfloor repairs once the tiles come up.",
        "Many Brisbane homes were built before 1990, when asbestos sheeting was common in wet areas and eaves. Test before demolition: it's a few hundred dollars, and removal by a licensed contractor is a must if it's found.",
        "Older homes often have galvanised or copper pipes and old wiring, which a plumber or electrician may need to replace while the walls are open.",
        "If your bathroom is upstairs in a lifted Queenslander, a properly falling floor and waterproofing matter even more. Ask how the builder will handle the fall to the waste.",
      ],
    },
    faqs: QLD_FAQS("bathroom"),
  },
  {
    slug: "bathroom-renovation-gold-coast",
    room: "bathroom", area: "Gold Coast", areaPhrase: "on the Gold Coast",
    title: `Bathroom Renovation Cost on the Gold Coast (${YEAR} Guide)`,
    description: `What a bathroom renovation costs on the Gold Coast in ${YEAR}: price ranges, the extra steps for units and townhouses, and the costs quotes often leave out.`,
    keywords: ["bathroom renovation cost Gold Coast", "Gold Coast bathroom renovation price", "bathroom renovation Gold Coast", "apartment bathroom renovation Gold Coast", "ensuite renovation cost Gold Coast"],
    intro: "A full bathroom renovation on the Gold Coast typically costs $18,000–$28,000 for a medium bathroom with quality mid-range finishes. Smaller ensuites and cosmetic updates can come in from about $8,000, while large or high-end bathrooms often pass $30,000. Here's what drives the price, and what's specific to the Coast.",
    local: {
      heading: "What's different about renovating on the Gold Coast",
      points: [
        "Many Gold Coast homes are units, apartments or townhouses. Waterproofing, plumbing and anything touching common property usually needs body corporate approval first, so check your by-laws and build approval time into the plan.",
        "Apartment renovations can add costs houses don't have: lift bookings, restricted work hours, getting materials up the building and protecting common areas.",
        "Coastal humidity is hard on bathrooms. A properly ducted exhaust fan and good ventilation are worth budgeting for, so mould doesn't come straight back.",
        "Many 1970s–80s Coast homes and units may contain asbestos in wet-area sheeting. Test before anything comes off the walls.",
      ],
    },
    faqs: QLD_FAQS("bathroom"),
  },
  {
    slug: "bathroom-renovation-logan",
    room: "bathroom", area: "Logan", areaPhrase: "in Logan",
    title: `Bathroom Renovation Cost in Logan (${YEAR} Guide)`,
    description: `What a bathroom renovation costs in Logan in ${YEAR}: realistic price ranges, where to save, and the costs quotes leave out.`,
    keywords: ["bathroom renovation cost Logan", "bathroom renovation Logan", "Logan bathroom renovation price", "budget bathroom renovation Logan", "bathroom renovation Springwood"],
    intro: "Most full bathroom renovations in Logan cost between $18,000 and $28,000 for a medium bathroom, and a well-planned cosmetic refresh can come in from about $8,000. Here's how the costs break down, and where you can save without cutting corners.",
    local: {
      heading: "What's different about renovating a Logan bathroom",
      points: [
        "A lot of Logan's housing is 1970s–90s brick veneer. These bathrooms often have a solid layout worth keeping, and keeping the toilet, shower and basin where they are is one of the biggest savings available.",
        "Homes built before 1990 can still have asbestos in wet-area sheeting. Test first: it's a few hundred dollars and protects everyone in the house.",
        "Replacing a bath with a walk-in shower is a popular update. Budget about $2,500 to remove the bath and around $4,500 for the shower conversion, on top of tiling.",
        "If you're renovating to rent or sell, mid-range finishes in neutral tones usually return more than premium ones.",
      ],
    },
    faqs: QLD_FAQS("bathroom"),
  },
  {
    slug: "kitchen-renovation-brisbane",
    room: "kitchen", area: "Brisbane", areaPhrase: "in Brisbane",
    title: `Kitchen Renovation Cost in Brisbane (${YEAR} Guide)`,
    description: `What a kitchen renovation costs in Brisbane in ${YEAR}: price ranges from flat-pack to custom, the costs quotes leave out, and what older Brisbane homes add.`,
    keywords: ["kitchen renovation cost Brisbane", "Brisbane kitchen renovation price", "how much does a kitchen renovation cost Brisbane", "kitchen reno Brisbane", "Queenslander kitchen renovation"],
    intro: "Most kitchen renovations in Brisbane cost between $25,000 and $45,000 for a mid-range kitchen with stone benchtops and new appliances. Budget and flat-pack kitchens can come in from about $15,000, and custom kitchens with an island often run past $45,000. Here's what drives the price.",
    local: {
      heading: "What's different about renovating a Brisbane kitchen",
      points: [
        "In Queenslanders and older homes, walls and floors are rarely square. Made-to-measure cabinetry copes with this better than flat-pack, which can need packing and scribing on site.",
        "Opening the kitchen to the living area is a popular change. Check first whether the wall is load-bearing: that needs an engineer and can add several thousand dollars.",
        "Older homes often need a switchboard or circuit upgrade for induction cooktops and modern appliances.",
        "Homes built before 1990 may have asbestos in old splashbacks, vinyl flooring or ceilings. Test before demolition.",
      ],
    },
    faqs: QLD_FAQS("kitchen"),
  },
  {
    slug: "kitchen-renovation-gold-coast",
    room: "kitchen", area: "Gold Coast", areaPhrase: "on the Gold Coast",
    title: `Kitchen Renovation Cost on the Gold Coast (${YEAR} Guide)`,
    description: `What a kitchen renovation costs on the Gold Coast in ${YEAR}: price ranges, what changes for units and townhouses, and the costs quotes leave out.`,
    keywords: ["kitchen renovation cost Gold Coast", "Gold Coast kitchen renovation price", "kitchen renovation Gold Coast", "apartment kitchen renovation Gold Coast", "kitchen reno cost Gold Coast"],
    intro: "A mid-range kitchen renovation on the Gold Coast usually costs $25,000–$45,000, with stone benchtops, soft-close cabinetry and new appliances. Budget kitchens start from about $15,000, and custom kitchens with an island often pass $45,000. Here's what to plan for.",
    local: {
      heading: "What's different about renovating a Gold Coast kitchen",
      points: [
        "In units and townhouses, moving plumbing or gas, or changing exhaust ducting, usually needs body corporate approval. Keeping the sink and cooktop where they are saves both money and approval time.",
        "Apartment jobs can add lift bookings, limited work hours and the cost of getting a stone benchtop up the building in one piece.",
        "Coastal air is hard on cheaper hardware. Stainless or coated hinges and handles, and a rangehood ducted outside, last longer near the beach.",
        "Older Coast homes and units built before 1990 may contain asbestos. Test before anything comes out.",
      ],
    },
    faqs: QLD_FAQS("kitchen"),
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
