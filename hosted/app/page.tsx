"use client"

import { useEffect } from "react"
import config from "./config.json"

export default function Home() {
  useEffect(() => {
    // Load the DOM editor after hydration. The build fingerprints the stylesheet
    // and this entire module graph so browsers cannot mix editor releases.
    void import("../editor/main.js")
  }, [])
  return <>
    <script id="config" type="application/json" dangerouslySetInnerHTML={{__html:JSON.stringify(config)}} />
    <header><div className="bar wrap">
      <a className="brand" href="#beans">Cafe 59 Beans</a>
      <nav/><div className="tools"/>
    </div></header>
    <div id="notice" className="wrap" role="status"/>
    <main className="wrap" id="main" aria-live="polite"><div className="loading"/></main>
    <dialog/>
    <div id="toast" role="status"/>
  </>
}
