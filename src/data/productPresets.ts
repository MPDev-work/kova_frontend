export interface OptionGroupPreset {
  name: string;
  suggestions: string[];
}

export interface SpecFieldPreset {
  key: string;
  placeholder: string;
  suggestions: string[];
}

export interface DescriptionTemplate {
  label: string;
  content: string;
}

export interface CategoryPreset {
  id: string;
  label: string;
  optionGroups: OptionGroupPreset[];
  specFields: SpecFieldPreset[];
  descriptionTemplates: DescriptionTemplate[];
}

export const COLOR_SWATCH_MAP: Record<string, string> = {
  black: '#171717',
  'midnight black': '#18181b',
  'space black': '#1c1c1e',
  white: '#ffffff',
  starlight: '#f5f4ef',
  silver: '#d4d4d8',
  gray: '#71717a',
  grey: '#71717a',
  'space gray': '#52525b',
  'natural titanium': '#a8a29e',
  titanium: '#8b8680',
  blue: '#2563eb',
  'sky blue': '#38bdf8',
  navy: '#1e3a8a',
  red: '#dc2626',
  pink: '#ec4899',
  'rose gold': '#e5a9a9',
  purple: '#9333ea',
  lavender: '#c084fc',
  green: '#16a34a',
  'mint green': '#34d399',
  olive: '#4d7c0f',
  yellow: '#eab308',
  gold: '#d4af37',
  orange: '#ff6e20',
  brown: '#78350f',
  beige: '#e7d8c9',
  cream: '#fef3c7',
  khaki: '#c3b091',
};

export function getColorSwatchHex(label: string): string | null {
  const normalized = label.trim().toLowerCase();
  if (!normalized) return null;
  if (COLOR_SWATCH_MAP[normalized]) return COLOR_SWATCH_MAP[normalized];
  for (const [key, hex] of Object.entries(COLOR_SWATCH_MAP)) {
    if (normalized.includes(key)) {
      return hex;
    }
  }
  return null;
}

export function isColorAttributeName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (
    normalized.includes('color') ||
    normalized.includes('colour') ||
    normalized.includes('finish') ||
    normalized.includes('shade')
  );
}

const DEFAULT_TEMPLATES: DescriptionTemplate[] = [
  {
    label: 'Standard product',
    content: [
      'Highlights:',
      '• Key benefit or feature 1',
      '• Key benefit or feature 2',
      '• Key benefit or feature 3',
      '',
      'What is in the box:',
      '• 1x Main product',
      '• User guide / accessories',
      '',
      'Delivery & Warranty:',
      '• Fast dispatch across Cambodia',
      '• Store support & warranty included',
    ].join('\n'),
  },
];

export const CATEGORY_PRESETS: Record<string, CategoryPreset> = {
  'phones-accessories': {
    id: 'phones-accessories',
    label: 'Phones & Accessories',
    optionGroups: [
      {
        name: 'Color',
        suggestions: [
          'Black',
          'White',
          'Blue',
          'Natural Titanium',
          'Gold',
          'Pink',
        ],
      },
      {
        name: 'Storage',
        suggestions: ['64GB', '128GB', '256GB', '512GB', '1TB'],
      },
    ],
    specFields: [
      {
        key: 'Brand',
        placeholder: 'e.g. Apple, Samsung',
        suggestions: ['Apple', 'Samsung', 'Xiaomi', 'OPPO', 'vivo'],
      },
      {
        key: 'Condition',
        placeholder: 'e.g. Brand New Sealed',
        suggestions: ['Brand New Sealed', 'Like New (99%)', 'Official Global'],
      },
      {
        key: 'Warranty',
        placeholder: 'e.g. 1 Year Official',
        suggestions: ['1 Year Official', '6 Months Store', '3 Months Store'],
      },
      {
        key: 'RAM',
        placeholder: 'e.g. 8GB',
        suggestions: ['6GB', '8GB', '12GB', '16GB'],
      },
      {
        key: 'Battery',
        placeholder: 'e.g. 5000mAh',
        suggestions: ['4500mAh', '5000mAh', 'Fast Charge'],
      },
      {
        key: 'In the box',
        placeholder: 'e.g. Phone, USB-C cable',
        suggestions: [
          'Device + USB-C Cable',
          'Full Original Box',
          'Case Included',
        ],
      },
    ],
    descriptionTemplates: [
      {
        label: 'Smartphone listing',
        content: [
          'Key Specs & Highlights:',
          '• Condition: Brand new sealed / Original global version',
          '• Display & Performance: Smooth display with all-day battery life',
          '• Connectivity: Dual SIM / 5G ready',
          '',
          'What is in the box:',
          '• 1x Device',
          '• 1x Charging cable & SIM ejector',
          '',
          'Warranty & Delivery:',
          '• Official / Store warranty included',
          '• Same-day delivery in Phnom Penh & nationwide express',
        ].join('\n'),
      },
      {
        label: 'Phone accessory',
        content: [
          'Compatibility & Features:',
          '• Compatible models: ',
          '• Material / Protection: ',
          '• Fast charging / durability rating: ',
          '',
          'Package Includes:',
          '• 1x Accessory item in retail packaging',
        ].join('\n'),
      },
    ],
  },
  'fashion-apparel': {
    id: 'fashion-apparel',
    label: 'Fashion & Apparel',
    optionGroups: [
      {
        name: 'Color',
        suggestions: [
          'Black',
          'White',
          'Navy',
          'Beige',
          'Gray',
          'Olive',
          'Red',
        ],
      },
      {
        name: 'Size',
        suggestions: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
      },
    ],
    specFields: [
      {
        key: 'Material',
        placeholder: 'e.g. 100% Cotton',
        suggestions: [
          '100% Cotton',
          'Cotton Blend',
          'Linen',
          'Polyester',
          'Denim',
        ],
      },
      {
        key: 'Fit',
        placeholder: 'e.g. Regular Fit',
        suggestions: ['Regular Fit', 'Oversized', 'Slim Fit', 'Relaxed Fit'],
      },
      {
        key: 'Sleeve / Cut',
        placeholder: 'e.g. Short Sleeve',
        suggestions: ['Short Sleeve', 'Long Sleeve', 'Sleeveless'],
      },
      {
        key: 'Care',
        placeholder: 'e.g. Machine wash cold',
        suggestions: ['Machine Wash Cold', 'Hand Wash Only', 'Do Not Bleach'],
      },
      {
        key: 'Origin',
        placeholder: 'e.g. Imported',
        suggestions: ['Made in Cambodia', 'Imported', 'Local Brand'],
      },
    ],
    descriptionTemplates: [
      {
        label: 'Shirt / Topwear',
        content: [
          'Fabric & Fit:',
          '• Soft, breathable fabric comfortable for Cambodia weather',
          '• Clean stitching and colorfast wash finish',
          '',
          'Size Guide (Approx.):',
          '• S (45–55kg) · M (55–65kg) · L (65–75kg) · XL (75–85kg)',
          '',
          'Care Instructions:',
          '• Machine wash cold, wash dark colors separately',
        ].join('\n'),
      },
    ],
  },
  'bags-shoes': {
    id: 'bags-shoes',
    label: 'Bags & Shoes',
    optionGroups: [
      {
        name: 'Color',
        suggestions: ['Black', 'White', 'Beige', 'Brown', 'Navy', 'Gray'],
      },
      {
        name: 'EU Size',
        suggestions: ['37', '38', '39', '40', '41', '42', '43', '44'],
      },
    ],
    specFields: [
      {
        key: 'Upper Material',
        placeholder: 'e.g. Genuine Leather',
        suggestions: ['Genuine Leather', 'Canvas', 'Mesh', 'PU Leather'],
      },
      {
        key: 'Sole / Lining',
        placeholder: 'e.g. Cushioned Rubber',
        suggestions: ['Cushioned Rubber', 'EVA Foam', 'Water-resistant'],
      },
      {
        key: 'Condition',
        placeholder: 'e.g. Brand New with Box',
        suggestions: ['Brand New with Box', 'Brand New'],
      },
      {
        key: 'Fit Note',
        placeholder: 'e.g. True to size',
        suggestions: ['True to size', 'Size up 1 if wide feet'],
      },
    ],
    descriptionTemplates: [
      {
        label: 'Footwear / Bag',
        content: [
          'Design & Comfort:',
          '• Lightweight construction built for everyday wear',
          '• Durable stitching and non-slip outsole',
          '',
          'Sizing & Fit:',
          '• True to EU standard sizing (check size chips above)',
          '• Ships in protective packaging',
        ].join('\n'),
      },
    ],
  },
  'computers-laptops': {
    id: 'computers-laptops',
    label: 'Computers & Laptops',
    optionGroups: [
      {
        name: 'Color',
        suggestions: ['Silver', 'Space Gray', 'Black', 'White'],
      },
      {
        name: 'Configuration',
        suggestions: [
          '8GB / 256GB',
          '16GB / 512GB',
          '16GB / 1TB',
          '32GB / 1TB',
        ],
      },
    ],
    specFields: [
      {
        key: 'Brand',
        placeholder: 'e.g. Apple, ASUS, Dell',
        suggestions: ['Apple', 'ASUS', 'Lenovo', 'Dell', 'HP'],
      },
      {
        key: 'Processor',
        placeholder: 'e.g. Apple M3 / Core i7',
        suggestions: [
          'Apple M3',
          'Intel Core i5',
          'Intel Core i7',
          'AMD Ryzen 7',
        ],
      },
      {
        key: 'Display',
        placeholder: 'e.g. 14" FHD IPS',
        suggestions: ['13.3" Retina', '14" FHD IPS', '15.6" 144Hz', '16" OLED'],
      },
      {
        key: 'Warranty',
        placeholder: 'e.g. 1 Year Store + Official',
        suggestions: ['1 Year Official', '1 Year Store', '6 Months Store'],
      },
    ],
    descriptionTemplates: [
      {
        label: 'Laptop / PC spec sheet',
        content: [
          'Performance & Build:',
          '• Ideal for study, office, creative work, and multitasking',
          '• Tested and ready to use out of the box',
          '',
          'Included in Package:',
          '• Laptop + Original Charger + Free protective sleeve',
          '',
          'Warranty:',
          '• Hardware warranty & technical support included',
        ].join('\n'),
      },
    ],
  },
  'food-beverages': {
    id: 'food-beverages',
    label: 'Food & Beverages',
    optionGroups: [
      {
        name: 'Flavor',
        suggestions: ['Original', 'Matcha', 'Dark Roast', 'Caramel', 'Spicy'],
      },
      {
        name: 'Pack Size',
        suggestions: ['Single', '250g', '500g', '1kg', 'Box of 6'],
      },
    ],
    specFields: [
      {
        key: 'Net Weight',
        placeholder: 'e.g. 250g',
        suggestions: ['250g', '500g', '1kg', '330ml'],
      },
      {
        key: 'Shelf Life',
        placeholder: 'e.g. 12 Months',
        suggestions: ['6 Months', '12 Months', 'Fresh Daily'],
      },
      {
        key: 'Origin',
        placeholder: 'e.g. Kampot, Cambodia',
        suggestions: ['Kampot, Cambodia', 'Mondulkiri', 'Imported'],
      },
      {
        key: 'Storage',
        placeholder: 'e.g. Cool dry place',
        suggestions: ['Cool dry place', 'Keep refrigerated'],
      },
    ],
    descriptionTemplates: [
      {
        label: 'Food / Drink item',
        content: [
          'Taste & Quality:',
          '• Freshly packed with sealed food-grade packaging',
          '• Authentic ingredients with clear expiry date',
          '',
          'Storage & Delivery:',
          '• Store in a cool, dry place away from sunlight',
        ].join('\n'),
      },
    ],
  },
  default: {
    id: 'default',
    label: 'General Product',
    optionGroups: [
      {
        name: 'Color',
        suggestions: ['Black', 'White', 'Blue', 'Red', 'Silver', 'Beige'],
      },
      {
        name: 'Size / Edition',
        suggestions: ['Standard', 'Small', 'Medium', 'Large', 'Pro'],
      },
    ],
    specFields: [
      {
        key: 'Brand',
        placeholder: 'e.g. Official Brand',
        suggestions: ['Original', 'OEM', 'Local Artisan'],
      },
      {
        key: 'Condition',
        placeholder: 'e.g. Brand New',
        suggestions: ['Brand New', 'Sealed'],
      },
      {
        key: 'Material',
        placeholder: 'e.g. Aluminum / Cotton',
        suggestions: ['Cotton', 'ABS Plastic', 'Stainless Steel', 'Wood'],
      },
      {
        key: 'Warranty',
        placeholder: 'e.g. 6 Months',
        suggestions: ['No Warranty', '3 Months', '6 Months', '1 Year'],
      },
    ],
    descriptionTemplates: DEFAULT_TEMPLATES,
  },
};

export const ALL_QUICK_OPTION_PRESETS: {
  id: string;
  label: string;
  groups: OptionGroupPreset[];
}[] = [
  {
    id: 'apparel',
    label: 'Color + Size',
    groups: CATEGORY_PRESETS['fashion-apparel'].optionGroups,
  },
  {
    id: 'phones',
    label: 'Color + Storage',
    groups: CATEGORY_PRESETS['phones-accessories'].optionGroups,
  },
  {
    id: 'shoes',
    label: 'Color + EU Size',
    groups: CATEGORY_PRESETS['bags-shoes'].optionGroups,
  },
  {
    id: 'color-only',
    label: 'Color only',
    groups: [CATEGORY_PRESETS.default.optionGroups[0]],
  },
];

export function resolveCategoryPreset(
  categorySlugOrName?: string | null,
): CategoryPreset {
  const val = (categorySlugOrName || '').trim().toLowerCase();
  if (!val) return CATEGORY_PRESETS.default;

  if (CATEGORY_PRESETS[val]) {
    return CATEGORY_PRESETS[val];
  }
  if (
    val.includes('phone') ||
    val.includes('mobile') ||
    val.includes('audio')
  ) {
    return CATEGORY_PRESETS['phones-accessories'];
  }
  if (
    val.includes('fashion') ||
    val.includes('apparel') ||
    val.includes('shirt') ||
    val.includes('cloth')
  ) {
    return CATEGORY_PRESETS['fashion-apparel'];
  }
  if (val.includes('bag') || val.includes('shoe') || val.includes('sneaker')) {
    return CATEGORY_PRESETS['bags-shoes'];
  }
  if (
    val.includes('computer') ||
    val.includes('laptop') ||
    val.includes('pc')
  ) {
    return CATEGORY_PRESETS['computers-laptops'];
  }
  if (
    val.includes('food') ||
    val.includes('beverage') ||
    val.includes('drink') ||
    val.includes('coffee')
  ) {
    return CATEGORY_PRESETS['food-beverages'];
  }

  return CATEGORY_PRESETS.default;
}

export function formatVariantOptions(
  attributes?: Record<string, string> | null,
  fallbackName?: string | null,
): string | null {
  if (attributes && typeof attributes === 'object') {
    const entries = Object.entries(attributes)
      .map(([k, v]) => [k.trim(), String(v).trim()] as const)
      .filter(([k, v]) => k.length > 0 && v.length > 0);
    if (entries.length > 0) {
      return entries.map(([k, v]) => `${k}: ${v}`).join(', ');
    }
  }
  const trimmed = fallbackName?.trim();
  return trimmed ? trimmed : null;
}

export function buildVariantKey(attributes: Record<string, string>): string {
  return Object.entries(attributes)
    .map(([k, v]) => `${k.trim().toLowerCase()}::${v.trim().toLowerCase()}`)
    .join('|');
}

export function generateClientSku(
  storeIdentifier: string | number | null | undefined,
  productOrder = 1,
  existingSkus: string[] = [],
): string {
  const sanitized =
    storeIdentifier !== null && storeIdentifier !== undefined
      ? String(storeIdentifier)
          .trim()
          .replace(/[^A-Za-z0-9-]/g, '')
          .slice(0, 80)
      : '';
  const sid = sanitized !== '' ? sanitized : '0';
  const taken = new Set(
    existingSkus.map((s) => s.trim().toUpperCase()).filter(Boolean),
  );
  let order = Math.max(1, Math.floor(productOrder || 1));
  let candidate = `${sid}-PD-${String(order).padStart(3, '0')}`;
  while (taken.has(candidate.toUpperCase())) {
    order += 1;
    candidate = `${sid}-PD-${String(order).padStart(3, '0')}`;
  }
  return candidate;
}
