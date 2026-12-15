import automotiveMotorbikeIcon from '../assets/category-icons/automotive-motorbike.png';
import bagsShoesIcon from '../assets/category-icons/bags-shoes.png';
import computersLaptopsIcon from '../assets/category-icons/computers-laptops.png';
import defaultCategoryIcon from '../assets/category-icons/default.png';
import electronicIcon from '../assets/category-icons/electronic.png';
import fashionApparelIcon from '../assets/category-icons/fashion-apparel.png';
import foodBeveragesIcon from '../assets/category-icons/food-beverages.png';
import guessYouLikeIcon from '../assets/category-icons/guess-you-like.png';
import healthWellnessIcon from '../assets/category-icons/health-wellness.png';
import homeLivingIcon from '../assets/category-icons/home-living.png';
import phonesAccessoriesIcon from '../assets/category-icons/phones-accessories.png';
import skincareIcon from '../assets/category-icons/skincare.png';
import sportsOutdoorsIcon from '../assets/category-icons/sports-outdoors.png';
import toysKidsIcon from '../assets/category-icons/toys-kids.png';

import automotiveMotorbikeLineIcon from '../assets/category-line-icons/automotive-motorbike.svg';
import bagsShoesLineIcon from '../assets/category-line-icons/bags-shoes.svg';
import computersLaptopsLineIcon from '../assets/category-line-icons/computers-laptops.svg';
import defaultCategoryLineIcon from '../assets/category-line-icons/default.svg';
import electronicLineIcon from '../assets/category-line-icons/electronic.svg';
import fashionApparelLineIcon from '../assets/category-line-icons/fashion-apparel.svg';
import foodBeveragesLineIcon from '../assets/category-line-icons/food-beverages.svg';
import healthWellnessLineIcon from '../assets/category-line-icons/health-wellness.svg';
import homeLivingLineIcon from '../assets/category-line-icons/home-living.svg';
import phonesAccessoriesLineIcon from '../assets/category-line-icons/phones-accessories.svg';
import skincareLineIcon from '../assets/category-line-icons/skincare.svg';
import sportsOutdoorsLineIcon from '../assets/category-line-icons/sports-outdoors.svg';
import toysKidsLineIcon from '../assets/category-line-icons/toys-kids.svg';

export const GUESS_YOU_LIKE_ICON = guessYouLikeIcon;

type CategoryIconKey =
  | 'skincare'
  | 'electronic'
  | 'fashion-apparel'
  | 'phones-accessories'
  | 'computers-laptops'
  | 'home-living'
  | 'bags-shoes'
  | 'sports-outdoors'
  | 'health-wellness'
  | 'food-beverages'
  | 'toys-kids'
  | 'automotive-motorbike'
  | 'default';

const CATEGORY_KEY_BY_SLUG: Record<string, CategoryIconKey> = {
  skincare: 'skincare',
  electronic: 'electronic',
  'fashion-apparel': 'fashion-apparel',
  'phones-accessories': 'phones-accessories',
  'computers-laptops': 'computers-laptops',
  'home-living': 'home-living',
  'bags-shoes': 'bags-shoes',
  'sports-outdoors': 'sports-outdoors',
  'health-wellness': 'health-wellness',
  'food-beverages': 'food-beverages',
  'toys-kids': 'toys-kids',
  'automotive-motorbike': 'automotive-motorbike',
};

const KEYWORD_KEY_RULES: [RegExp, CategoryIconKey][] = [
  [/skin|beauty|cosmetic|serum|makeup|care/i, 'skincare'],
  [/phone|mobile|tablet|case|charger|earbud|accessory/i, 'phones-accessories'],
  [/computer|laptop|pc|macbook|keyboard|mouse|monitor/i, 'computers-laptops'],
  [/electro|appliance|audio|speaker|tv|camera|gadget|3c|smart/i, 'electronic'],
  [/fashion|cloth|apparel|shirt|dress|sweater|jacket|wear/i, 'fashion-apparel'],
  [/bag|shoe|sneaker|footwear|boot|wallet|backpack/i, 'bags-shoes'],
  [/home|living|furniture|kitchen|sofa|lamp|decor|chair/i, 'home-living'],
  [/sport|outdoor|fitness|gym|camp|bicycle|ping/i, 'sports-outdoors'],
  [/health|wellness|vitamin|supplement|medical/i, 'health-wellness'],
  [/food|beverage|drink|snack|fresh|coffee|tea|grocery/i, 'food-beverages'],
  [/toy|kid|baby|child|plush|game/i, 'toys-kids'],
  [/auto|car|motor|bike|helmet|vehicle|tire/i, 'automotive-motorbike'],
];

const CATEGORY_3D_ICONS: Record<CategoryIconKey, string> = {
  skincare: skincareIcon,
  electronic: electronicIcon,
  'fashion-apparel': fashionApparelIcon,
  'phones-accessories': phonesAccessoriesIcon,
  'computers-laptops': computersLaptopsIcon,
  'home-living': homeLivingIcon,
  'bags-shoes': bagsShoesIcon,
  'sports-outdoors': sportsOutdoorsIcon,
  'health-wellness': healthWellnessIcon,
  'food-beverages': foodBeveragesIcon,
  'toys-kids': toysKidsIcon,
  'automotive-motorbike': automotiveMotorbikeIcon,
  default: defaultCategoryIcon,
};

const CATEGORY_LINE_ICONS: Record<CategoryIconKey, string> = {
  skincare: skincareLineIcon,
  electronic: electronicLineIcon,
  'fashion-apparel': fashionApparelLineIcon,
  'phones-accessories': phonesAccessoriesLineIcon,
  'computers-laptops': computersLaptopsLineIcon,
  'home-living': homeLivingLineIcon,
  'bags-shoes': bagsShoesLineIcon,
  'sports-outdoors': sportsOutdoorsLineIcon,
  'health-wellness': healthWellnessLineIcon,
  'food-beverages': foodBeveragesLineIcon,
  'toys-kids': toysKidsLineIcon,
  'automotive-motorbike': automotiveMotorbikeLineIcon,
  default: defaultCategoryLineIcon,
};

function resolveCategoryIconKey(
  slug?: string | null,
  name?: string | null,
): CategoryIconKey {
  const normalizedSlug = (slug || '').trim().toLowerCase();
  if (normalizedSlug && CATEGORY_KEY_BY_SLUG[normalizedSlug]) {
    return CATEGORY_KEY_BY_SLUG[normalizedSlug];
  }

  const haystack = `${normalizedSlug} ${(name || '').trim().toLowerCase()}`;
  for (const [pattern, key] of KEYWORD_KEY_RULES) {
    if (pattern.test(haystack)) {
      return key;
    }
  }

  return 'default';
}

export function getCategoryIcon(
  slug?: string | null,
  name?: string | null,
): string {
  return CATEGORY_3D_ICONS[resolveCategoryIconKey(slug, name)];
}

export function getCategoryLineIcon(
  slug?: string | null,
  name?: string | null,
): string {
  return CATEGORY_LINE_ICONS[resolveCategoryIconKey(slug, name)];
}
