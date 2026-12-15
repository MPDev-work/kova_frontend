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

export const GUESS_YOU_LIKE_ICON = guessYouLikeIcon;

const CATEGORY_ICON_BY_SLUG: Record<string, string> = {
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
};

const KEYWORD_ICON_RULES: [RegExp, string][] = [
  [/skin|beauty|cosmetic|serum|makeup|care/i, skincareIcon],
  [/phone|mobile|tablet|case|charger|earbud|accessory/i, phonesAccessoriesIcon],
  [/computer|laptop|pc|macbook|keyboard|mouse|monitor/i, computersLaptopsIcon],
  [/electro|appliance|audio|speaker|tv|camera|gadget|3c|smart/i, electronicIcon],
  [/fashion|cloth|apparel|shirt|dress|sweater|jacket|wear/i, fashionApparelIcon],
  [/bag|shoe|sneaker|footwear|boot|wallet|backpack/i, bagsShoesIcon],
  [/home|living|furniture|kitchen|sofa|lamp|decor|chair/i, homeLivingIcon],
  [/sport|outdoor|fitness|gym|camp|bicycle|ping/i, sportsOutdoorsIcon],
  [/health|wellness|vitamin|supplement|medical/i, healthWellnessIcon],
  [/food|beverage|drink|snack|fresh|coffee|tea|grocery/i, foodBeveragesIcon],
  [/toy|kid|baby|child|plush|game/i, toysKidsIcon],
  [/auto|car|motor|bike|helmet|vehicle|tire/i, automotiveMotorbikeIcon],
];

export function getCategoryIcon(
  slug?: string | null,
  name?: string | null,
): string {
  const normalizedSlug = (slug || '').trim().toLowerCase();
  if (normalizedSlug && CATEGORY_ICON_BY_SLUG[normalizedSlug]) {
    return CATEGORY_ICON_BY_SLUG[normalizedSlug];
  }

  const haystack = `${normalizedSlug} ${(name || '').trim().toLowerCase()}`;
  for (const [pattern, icon] of KEYWORD_ICON_RULES) {
    if (pattern.test(haystack)) {
      return icon;
    }
  }

  return defaultCategoryIcon;
}
