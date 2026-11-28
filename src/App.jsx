import React from 'react'
import Navbar from "./sections/Navbar.jsx"
import Story from './sections/Story.jsx'
import About from './sections/About.jsx'
import Projects from './sections/Projects.jsx'
import Clients from './sections/Clients.jsx'
import Contact from './sections/Contact.jsx'
import Footer from './sections/Footer.jsx'

const App = () => {
  return (
    <main className = "max-w-7xl mx-auto">
      <Navbar/>
      <Story />
      <About/>
      <Projects/>
      {/* <Clients/> */}
      
      <Contact/>
      <Footer/>
    </main>
  )
}

export default App