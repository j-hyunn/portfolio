import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader } from '@/components/layout/site-header'
import CareerDetail from '@/pages/CareerDetail'
import Home from '@/pages/Home'
import ProjectDetail from '@/pages/ProjectDetail'

/** 경로가 바뀌면 맨 위로, 해시가 있으면 해당 앵커로 스크롤한다. */
function ScrollManager() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      return
    }
    // 새 페이지가 그려진 다음 프레임에 찾는다.
    const id = decodeURIComponent(hash.slice(1))
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash])

  return null
}

function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollManager />
      <SiteHeader />
      <div className="flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/career" element={<Navigate to={{ pathname: '/', hash: '#career' }} replace />} />
          <Route path="/career/:slug" element={<CareerDetail />} />
          <Route path="/projects" element={<Navigate to={{ pathname: '/', hash: '#work' }} replace />} />
          <Route path="/projects/:slug" element={<ProjectDetail />} />
          <Route path="/projects/:slug/:docSlug" element={<ProjectDetail />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <SiteFooter />
    </div>
  )
}

export default App
