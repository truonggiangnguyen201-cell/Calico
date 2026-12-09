import type { PlayerState, PublicState } from '@aosen/engine'
import { AnimatePresence, motion } from 'framer-motion'

function lesson(v: PublicState, me: PlayerState, picked: boolean): [number, string] | null {
  const mine = v.players[v.current]?.id === me.id
  if (me.placed >= 7) return null
  if (me.placed >= 5) return [5, 'Bạn đã nắm luật! Đặt đủ 22 lá thì hết ván. Bấm ☰ để xem lại luật bất cứ lúc nào.']
  if (me.board.lotuses.length > 0 && me.placed >= 3) return [4, 'Sen đã nở! Giờ hãy nhìn bảng bên trái: xếp lá cùng hoa văn để đón sinh vật. Rê lên đá cảnh để xem 6 ô nó chấm điểm.']
  if (!mine) return null
  if (v.phase === 'take') return [3, 'Vớt 1 lá từ dòng nước về tay. Lượt sau bạn lại có 2 lá để chọn.']
  if (me.placed >= 1) return [4, '3 lá cùng màu liền nhau thì sen nở, được 3 điểm. Lá bờ ao in sẵn cũng được tính. Rê lên ô để xem trước điểm.']
  if (picked) return [2, 'Ô sáng là chỗ đặt được. Rê chuột lên ô để xem trước điểm, rồi bấm để đặt.']
  return [1, 'Chào bạn! Mỗi lượt có 2 bước. Trước tiên, chọn 1 lá trên tay ở bên phải.']
}

export function Coach({ view, me, picked }: { view: PublicState; me: PlayerState; picked: boolean }) {
  const l = lesson(view, me, picked)
  return (
    <AnimatePresence>
      {l && (
        <motion.aside key={l[1]} className="coach paper" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <img src="art/stickers_happy.png" alt="" />
          <p><small>Hướng dẫn {l[0]}/5</small>{l[1]}</p>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
