import { Suspense, useEffect, useState } from 'react'
import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import About from './components/About.jsx'
import Skills from './components/Skills.jsx'
import Experience from './components/Experience.jsx'
import Education from './components/Education.jsx'
import Contact from './components/Contact.jsx'
import { profile } from './data.js'
import { tools } from './tools/tools.js'

const HOME_TITLE = document.title

// Routes use "#/..." so they never collide with the "#section" anchors and work on any static host.
const useHash = () => {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

export default function App() {
  const hash = useHash()
  const tool = tools.find((t) => hash.startsWith(t.href))

  useEffect(() => {
    if (tool) { window.scrollTo(0, 0); return }
    // Coming back from a tool page: jump to the requested section once it has rendered.
    const id = hash.slice(1)
    if (id && !id.startsWith('/')) document.getElementById(id)?.scrollIntoView()
  }, [tool]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.title = tool ? `${tool.label} | ${profile.name}` : HOME_TITLE
  }, [tool])

  return (
    <>
      <Navbar onTool={!!tool} />
      <main>
        {tool ? (
          <Suspense fallback={<div className="container" style={{ padding: '80px 24px', color: 'var(--muted)' }}>Loading tool…</div>}>
            <tool.Page />
          </Suspense>
        ) : (
          <>
            <Hero />
            <About />
            <Experience />
            <Skills />
            <Education />
            <Contact />
          </>
        )}
      </main>
      <footer className="footer">
        © {new Date().getFullYear()} {profile.name}
      </footer>
    </>
  )
}
