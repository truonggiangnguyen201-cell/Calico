import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/800.css'
import { createRoot } from 'react-dom/client'
import { resumeRoom } from './online.ts'
import { useStore } from './store.ts'
import { FriendsScreen, MenuScreen, RoomScreen, SoloScreen } from './ui/Menus.tsx'
import { TableScreen } from './ui/Table.tsx'
import './styles.css'

function App() {
  const screen = useStore((s) => s.screen)
  const notice = useStore((s) => s.notice)
  const view = useStore((s) => s.view)
  return (
    <>
      {screen === 'menu' && <MenuScreen />}
      {screen === 'solo' && <SoloScreen />}
      {screen === 'friends' && <FriendsScreen />}
      {screen === 'room' && <RoomScreen />}
      {screen === 'game' && view && <TableScreen />}
      {screen === 'game' && notice && <p className="toast" role="alert">{notice}</p>}
    </>
  )
}

if (new URLSearchParams(location.search).get('room')) useStore.setState({ screen: 'friends' })
void resumeRoom()
createRoot(document.getElementById('root')!).render(<App />)
