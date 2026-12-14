import type { CSSProperties } from 'react';
import alertCircleIcon from '../assets/icons - asset/alert-circle.svg';
import alertTriangleIcon from '../assets/icons - asset/alert-triangle.svg';
import arrowDownIcon from '../assets/icons - asset/arrow-down.svg';
import arrowLeftIcon from '../assets/icons - asset/arrow-left.svg';
import arrowUpRightIcon from '../assets/icons - asset/arrow-up-right.svg';
import bellIcon from '../assets/icons - asset/bell.svg';
import calendarIcon from '../assets/icons - asset/calendar.svg';
import cameraIcon from '../assets/icons - asset/camera.svg';
import checkIcon from '../assets/icons - asset/check.svg';
import checkCircleIcon from '../assets/icons - asset/check-circle.svg';
import checkSquareIcon from '../assets/icons - asset/check-square.svg';
import checkStampIcon from '../assets/icons - asset/check-stamp.svg';
import chevronDownIcon from '../assets/icons - asset/chevron-down.svg';
import chevronLeftIcon from '../assets/icons - asset/chevron-left.svg';
import chevronRightIcon from '../assets/icons - asset/chevron-right.svg';
import chevronUpIcon from '../assets/icons - asset/chevron-up.svg';
import clockIcon from '../assets/icons - asset/clock.svg';
import copyIcon from '../assets/icons - asset/copy.svg';
import downloadIcon from '../assets/icons - asset/download.svg';
import editIcon from '../assets/icons - asset/edit.svg';
import edit2Icon from '../assets/icons - asset/edit-2.svg';
import externalLinkIcon from '../assets/icons - asset/external-link.svg';
import eyeIcon from '../assets/icons - asset/eye.svg';
import eyeOffIcon from '../assets/icons - asset/eye-off.svg';
import fireFilledIcon from '../assets/icons - asset/fire-filled.svg';
import globeIcon from '../assets/icons - asset/globe.svg';
import gridIcon from '../assets/icons - asset/grid.svg';
import headphonesIcon from '../assets/icons - asset/headphones.svg';
import heartIcon from '../assets/icons - asset/heart.svg';
import heartFilledIcon from '../assets/icons - asset/heart-filled.svg';
import helpCircleIcon from '../assets/icons - asset/help-circle.svg';
import homeIcon from '../assets/icons - asset/home.svg';
import homeFilledIcon from '../assets/icons - asset/home-filled.svg';
import imageIcon from '../assets/icons - asset/image.svg';
import imagePlusIcon from '../assets/icons - asset/image-plus.svg';
import keyIcon from '../assets/icons - asset/key.svg';
import listIcon from '../assets/icons - asset/list.svg';
import lockIcon from '../assets/icons - asset/lock.svg';
import logOutIcon from '../assets/icons - asset/log-out.svg';
import mailIcon from '../assets/icons - asset/mail.svg';
import mailFilledIcon from '../assets/icons - asset/mail-filled.svg';
import mapIcon from '../assets/icons - asset/map.svg';
import mapPinIcon from '../assets/icons - asset/map-pin.svg';
import mapPinFilledIcon from '../assets/icons - asset/map-pin-filled.svg';
import menuIcon from '../assets/icons - asset/menu.svg';
import messageCircleIcon from '../assets/icons - asset/message-circle.svg';
import messageSquareIcon from '../assets/icons - asset/message-square.svg';
import messageSquareFilledIcon from '../assets/icons - asset/message-square-filled.svg';
import micIcon from '../assets/icons - asset/mic.svg';
import minusIcon from '../assets/icons - asset/minus.svg';
import moonIcon from '../assets/icons - asset/moon.svg';
import moreHorizontalIcon from '../assets/icons - asset/more-horizontal.svg';
import moreVerticalIcon from '../assets/icons - asset/more-vertical.svg';
import moveIcon from '../assets/icons - asset/move.svg';
import packageIcon from '../assets/icons - asset/package.svg';
import pauseIcon from '../assets/icons - asset/pause.svg';
import pauseCircleIcon from '../assets/icons - asset/pause-circle.svg';
import pauseFilledIcon from '../assets/icons - asset/pause-filled.svg';
import phoneIcon from '../assets/icons - asset/phone.svg';
import phoneFilledIcon from '../assets/icons - asset/phone-filled.svg';
import playIcon from '../assets/icons - asset/play.svg';
import playFilledIcon from '../assets/icons - asset/play-filled.svg';
import plusIcon from '../assets/icons - asset/plus.svg';
import printerIcon from '../assets/icons - asset/printer.svg';
import refreshCwIcon from '../assets/icons - asset/refresh-cw.svg';
import rotateCcwIcon from '../assets/icons - asset/rotate-ccw.svg';
import searchIcon from '../assets/icons - asset/search.svg';
import sendIcon from '../assets/icons - asset/send.svg';
import shieldIcon from '../assets/icons - asset/shield.svg';
import shoppingBagIcon from '../assets/icons - asset/shopping-bag.svg';
import shoppingCartIcon from '../assets/icons - asset/shopping-cart.svg';
import shoppingCartFilledIcon from '../assets/icons - asset/shopping-cart-filled.svg';
import sidebarIcon from '../assets/icons - asset/sidebar.svg';
import slashIcon from '../assets/icons - asset/slash.svg';
import slidersIcon from '../assets/icons - asset/sliders.svg';
import starIcon from '../assets/icons - asset/star.svg';
import starFilledIcon from '../assets/icons - asset/star-filled.svg';
import sunIcon from '../assets/icons - asset/sun.svg';
import tagIcon from '../assets/icons - asset/tag.svg';
import trashIcon from '../assets/icons - asset/trash.svg';
import truckIcon from '../assets/icons - asset/truck.svg';
import uploadIcon from '../assets/icons - asset/upload.svg';
import userIcon from '../assets/icons - asset/user.svg';
import userFilledIcon from '../assets/icons - asset/user-filled.svg';
import userPlusIcon from '../assets/icons - asset/user-plus.svg';
import usersIcon from '../assets/icons - asset/users.svg';
import xIcon from '../assets/icons - asset/x.svg';
import zapIcon from '../assets/icons - asset/zap.svg';
import zoomInIcon from '../assets/icons - asset/zoom-in.svg';
import zoomOutIcon from '../assets/icons - asset/zoom-out.svg';

export const ICON_STROKE_WIDTH = 1.5;

export type FigmaIconName =
  | 'alert-circle'
  | 'alert-triangle'
  | 'arrow-down'
  | 'arrow-left'
  | 'arrow-up-right'
  | 'bell'
  | 'calendar'
  | 'camera'
  | 'check'
  | 'check-circle'
  | 'check-square'
  | 'check-stamp'
  | 'chevron-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'clock'
  | 'copy'
  | 'download'
  | 'edit'
  | 'edit-2'
  | 'external-link'
  | 'eye'
  | 'eye-off'
  | 'fire-filled'
  | 'globe'
  | 'grid'
  | 'headphones'
  | 'heart'
  | 'heart-filled'
  | 'help-circle'
  | 'home'
  | 'home-filled'
  | 'image'
  | 'image-plus'
  | 'key'
  | 'list'
  | 'lock'
  | 'log-out'
  | 'mail'
  | 'mail-filled'
  | 'map'
  | 'map-pin'
  | 'map-pin-filled'
  | 'menu'
  | 'message-circle'
  | 'message-square'
  | 'message-square-filled'
  | 'mic'
  | 'minus'
  | 'moon'
  | 'more-horizontal'
  | 'more-vertical'
  | 'move'
  | 'package'
  | 'pause'
  | 'pause-circle'
  | 'pause-filled'
  | 'phone'
  | 'phone-filled'
  | 'play'
  | 'play-filled'
  | 'plus'
  | 'printer'
  | 'refresh-cw'
  | 'rotate-ccw'
  | 'search'
  | 'send'
  | 'shield'
  | 'shopping-bag'
  | 'shopping-cart'
  | 'shopping-cart-filled'
  | 'sidebar'
  | 'slash'
  | 'sliders'
  | 'star'
  | 'star-filled'
  | 'sun'
  | 'tag'
  | 'trash'
  | 'truck'
  | 'upload'
  | 'user'
  | 'user-filled'
  | 'user-plus'
  | 'users'
  | 'x'
  | 'zap'
  | 'zoom-in'
  | 'zoom-out';

const ICON_URLS: Record<FigmaIconName, string> = {
  'alert-circle': alertCircleIcon,
  'alert-triangle': alertTriangleIcon,
  'arrow-down': arrowDownIcon,
  'arrow-left': arrowLeftIcon,
  'arrow-up-right': arrowUpRightIcon,
  bell: bellIcon,
  calendar: calendarIcon,
  camera: cameraIcon,
  check: checkIcon,
  'check-circle': checkCircleIcon,
  'check-square': checkSquareIcon,
  'check-stamp': checkStampIcon,
  'chevron-down': chevronDownIcon,
  'chevron-left': chevronLeftIcon,
  'chevron-right': chevronRightIcon,
  'chevron-up': chevronUpIcon,
  clock: clockIcon,
  copy: copyIcon,
  download: downloadIcon,
  edit: editIcon,
  'edit-2': edit2Icon,
  'external-link': externalLinkIcon,
  eye: eyeIcon,
  'eye-off': eyeOffIcon,
  'fire-filled': fireFilledIcon,
  globe: globeIcon,
  grid: gridIcon,
  headphones: headphonesIcon,
  heart: heartIcon,
  'heart-filled': heartFilledIcon,
  'help-circle': helpCircleIcon,
  home: homeIcon,
  'home-filled': homeFilledIcon,
  image: imageIcon,
  'image-plus': imagePlusIcon,
  key: keyIcon,
  list: listIcon,
  lock: lockIcon,
  'log-out': logOutIcon,
  mail: mailIcon,
  'mail-filled': mailFilledIcon,
  map: mapIcon,
  'map-pin': mapPinIcon,
  'map-pin-filled': mapPinFilledIcon,
  menu: menuIcon,
  'message-circle': messageCircleIcon,
  'message-square': messageSquareIcon,
  'message-square-filled': messageSquareFilledIcon,
  mic: micIcon,
  minus: minusIcon,
  moon: moonIcon,
  'more-horizontal': moreHorizontalIcon,
  'more-vertical': moreVerticalIcon,
  move: moveIcon,
  package: packageIcon,
  pause: pauseIcon,
  'pause-circle': pauseCircleIcon,
  'pause-filled': pauseFilledIcon,
  phone: phoneIcon,
  'phone-filled': phoneFilledIcon,
  play: playIcon,
  'play-filled': playFilledIcon,
  plus: plusIcon,
  printer: printerIcon,
  'refresh-cw': refreshCwIcon,
  'rotate-ccw': rotateCcwIcon,
  search: searchIcon,
  send: sendIcon,
  shield: shieldIcon,
  'shopping-bag': shoppingBagIcon,
  'shopping-cart': shoppingCartIcon,
  'shopping-cart-filled': shoppingCartFilledIcon,
  sidebar: sidebarIcon,
  slash: slashIcon,
  sliders: slidersIcon,
  star: starIcon,
  'star-filled': starFilledIcon,
  sun: sunIcon,
  tag: tagIcon,
  trash: trashIcon,
  truck: truckIcon,
  upload: uploadIcon,
  user: userIcon,
  'user-filled': userFilledIcon,
  'user-plus': userPlusIcon,
  users: usersIcon,
  x: xIcon,
  zap: zapIcon,
  'zoom-in': zoomInIcon,
  'zoom-out': zoomOutIcon,
};

interface FigmaIconProps {
  name: FigmaIconName;
  className?: string;
  label?: string;
}

export function FigmaIcon({
  name,
  className = 'w-4 h-4',
  label,
}: FigmaIconProps) {
  const iconUrl = ICON_URLS[name] ?? '';
  const url = iconUrl ? `url("${iconUrl}")` : undefined;
  const style: CSSProperties = {
    backgroundColor: 'currentColor',
    WebkitMaskImage: url,
    maskImage: url,
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
  };

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={style}
      className={`inline-block shrink-0 align-middle ${className}`}
    />
  );
}
