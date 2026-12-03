import { Outlet } from 'react-router-dom'

const MainLayout = () => {
  return (
    <div className="main-layout">
      <header>
        <h1>PayAzzure</h1>
      </header>
      <main>
        <Outlet />
      </main>
      <footer>
        <p>&copy; {new Date().getFullYear()} PayAzzure</p>
      </footer>
    </div>
  )
}

export default MainLayout
