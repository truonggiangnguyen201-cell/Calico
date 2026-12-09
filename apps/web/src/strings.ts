import type { Avatar, BotLevel, Color, CreatureId, Pattern, Sticker, StoneType } from '@aosen/engine'

export const COLOR_NAME: Record<Color, string> = { pink: 'Hồng sen', teal: 'Xanh ngọc', yellow: 'Vàng nghệ', purple: 'Tím súng', orange: 'Cam chiều', green: 'Xanh mạ' }
export const COLOR_HEX: Record<Color, string> = { pink: '#ef7fa4', teal: '#35bfb0', yellow: '#f2c230', purple: '#a77ad6', orange: '#f28a3c', green: '#86c440' }
export const COLOR_MARK: Record<Color, string> = { pink: '●', teal: '▲', yellow: '■', purple: '◆', orange: '★', green: '✚' }
export const PATTERN_NAME: Record<Pattern, string> = { wave: 'Gợn sóng', dew: 'Giọt sương', vein: 'Gân lá', blossom: 'Hoa thị', cloud: 'Mây cổ', scale: 'Vảy cá' }

export const CREATURE_NAME: Record<CreatureId, string> = {
  frog: 'Ếch xanh', snail: 'Ốc ruộng', crab: 'Cua đồng', dragonfly: 'Chuồn chuồn', perch: 'Cá rô',
  duck: 'Vịt cỏ', heron: 'Cò trắng', turtle: 'Rùa ao', koi: 'Cá koi', goldCarp: 'Cá chép vàng',
}
export const CREATURE_NEED: Record<CreatureId, string> = {
  frog: 'Nhóm từ 3 lá', snail: '3 lá thẳng hàng', crab: '3 lá chụm tam giác', dragonfly: 'Nhóm từ 4 lá', perch: '4 lá hình thoi',
  duck: 'Nhóm từ 5 lá', heron: '4 lá thẳng hàng', turtle: 'Nhóm từ 6 lá', koi: 'Nhóm từ 7 lá', goldCarp: '7 lá hình bông hoa',
}

export const STONE_NAME: Record<StoneType, string> = {
  sixDiff: 'Lục sắc', fourTwo: 'Bốn hai', threeThree: 'Hai bộ ba', twoTwoTwo: 'Ba cặp', threeTwoOne: 'Ba hai một', twoTwoOneOne: 'Hai cặp lẻ',
}
export const STONE_NEED: Record<StoneType, string> = {
  sixDiff: '6 loại khác nhau', fourTwo: '4 giống + 2 giống', threeThree: '3 giống + 3 giống', twoTwoTwo: '3 cặp', threeTwoOne: '3 + 2 + 1', twoTwoOneOne: '2 cặp + 2 lẻ',
}

export const BOT_NAME: Record<BotLevel, string> = { easy: 'Bé Tí', medium: 'Cô Lành', hard: 'Ông Đồ' }
export const BOT_AVATAR: Record<BotLevel, Avatar> = { easy: 'frog', medium: 'duck', hard: 'turtle' }
export const LEVEL_NAME: Record<BotLevel, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' }
export const STICKER_NAME: Record<Sticker, string> = { happy: 'Vui', laugh: 'Cười', shock: 'Sốc', think: 'Nghĩ', sad: 'Buồn', cheer: 'Hoan hô' }

export const RULES = [
  'Mỗi lượt: đặt 1 trong 2 lá trên tay vào ao, rồi vớt 1 lá từ dòng nước về tay.',
  '3 lá cùng màu liền nhau thì sen nở: 3 điểm. Đủ sen 6 màu: thêm 3 điểm.',
  'Mỗi sinh vật thích 2 hoa văn. Xếp lá cùng hoa văn đúng yêu cầu thì nó về ở và cho điểm.',
  'Lá đã nở sen vẫn dùng được cho sinh vật, và ngược lại. Nhưng một lá không nở sen hai lần.',
  'Đá cảnh chấm cuối ván theo 6 lá quanh nó: khớp màu hoặc hoa văn được điểm, khớp cả hai được nhiều hơn.',
  'Mỗi ao đặt đủ 22 lá thì hết ván. Điểm cao nhất thắng.',
]
